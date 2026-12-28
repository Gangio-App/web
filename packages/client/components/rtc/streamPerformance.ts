import { createSignal } from "solid-js";
import { Track, type Room } from "livekit-client";

// Local diagnostics only. No raw WebRTC reports or network addresses leave the device.
export const [streamHealth, setStreamHealth] = createSignal<string>();

export const [streamUnderLoad, setStreamUnderLoad] = createSignal(false);

export function monitorShare(room: Room) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let previous: (RTCOutboundRtpStreamStats & { lost?: number; framesDropped?: number }) | undefined;
  let pressure = 0;
  async function sample() {
    try {
      const track = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track;
      const report = await track?.getRTCStatsReport();
      if (stopped) return;
      if (!report) {
        previous = undefined;
        setStreamUnderLoad(false);
        setStreamHealth(undefined);
        return;
      }
      const layers: (RTCOutboundRtpStreamStats & {
        encoderImplementation?: string;
        powerEfficientEncoder?: boolean;
        qualityLimitationReason?: string;
      })[] = [];
      report.forEach(s => {
        if (s.type === "outbound-rtp" && s.kind === "video" && s.active !== false &&
            (s.id === previous?.id || s.framesPerSecond > 0 || s.framesEncoded > 0)) layers.push(s);
      });
      // Prefer a moving layer when the publisher switches simulcast layers.
      const main = layers.sort((a, b) => Number(!!b.framesPerSecond) - Number(!!a.framesPerSecond)
        || (b.frameHeight ?? 0) - (a.frameHeight ?? 0))[0];
      if (main) {
        const prev = previous?.id === main.id ? previous : undefined;
        const dt = prev ? main.timestamp - prev.timestamp : 0;
        const fps = prev && dt > 0 ? Math.round(((main.framesEncoded ?? 0) - (prev.framesEncoded ?? 0)) * 1000 / dt) : main.framesPerSecond;
        const codec = main.codecId && report.get(main.codecId)?.mimeType?.split("/")[1];
        const remote = main.remoteId && report.get(main.remoteId);
        const transport = main.transportId && report.get(main.transportId);
        const pair = transport?.selectedCandidatePairId && report.get(transport.selectedCandidatePairId);
        const capacity = pair?.availableOutgoingBitrate;
        const rtt = remote?.roundTripTime ?? pair?.currentRoundTripTime;
        const sent = (main.packetsSent ?? 0) - (prev?.packetsSent ?? 0);
        const frames = (main.framesEncoded ?? 0) - (prev?.framesEncoded ?? 0);
        const loss = prev?.lost != null && remote?.packetsLost != null && sent > 0
          ? Math.min(1, Math.max(0, remote.packetsLost - prev.lost) / sent) : remote?.fractionLost;
        const stressed = main.qualityLimitationReason === "bandwidth" || loss >= .03 || rtt >= .3 ||
          (capacity > 0 && main.targetBitrate != null && capacity < main.targetBitrate * .9);
        pressure = Math.min(3, Math.max(0, (prev ? pressure : 0) + (stressed ? 1 : -1)));
        setStreamUnderLoad(pressure >= 2 || main.qualityLimitationReason === "cpu");
        // Retain a single outbound sample, never the full peer-connection report.
        previous = { ...main, lost: remote?.packetsLost };
        setStreamHealth([
          codec, main.encoderImplementation, main.powerEfficientEncoder === true && "⚡",
          fps != null && fps + " FPS",
          prev && dt > 0 && (((main.bytesSent ?? 0) - (prev.bytesSent ?? 0)) * 0.008 / dt).toFixed(2) + " Mbps",
          rtt != null && Math.round(rtt * 1000) + " ms RTT",
          remote?.jitter != null && Math.round(remote.jitter * 1000) + " ms jitter",
          loss != null && (100 * loss).toFixed(1) + "% loss",
          capacity > 0 && (capacity / 1e6).toFixed(1) + " Mbps available",
          prev?.totalEncodeTime != null && main.totalEncodeTime != null && frames > 0 &&
            ((main.totalEncodeTime - prev.totalEncodeTime) * 1000 / frames).toFixed(1) + " ms/frame",
          prev && (main.nackCount ?? 0) > (prev.nackCount ?? 0) && ((main.nackCount ?? 0) - (prev.nackCount ?? 0)) + " NACK",
          prev?.framesDropped != null && previous.framesDropped != null && Math.max(0, previous.framesDropped - prev.framesDropped) + " dropped",
          pressure >= 2 && "⚠ congestion",
          main.qualityLimitationReason !== "none" && main.qualityLimitationReason,
        ].filter(Boolean).join(" · "));
      } else { previous = undefined; setStreamUnderLoad(false); setStreamHealth(undefined); }
    } catch {
      if (!stopped) { previous = undefined; setStreamUnderLoad(false); setStreamHealth(undefined); }
    } finally {
      if (!stopped) timer = setTimeout(sample, 2500);
    }
  }
  void sample();
  return () => {
    stopped = true;
    clearTimeout(timer);
    setStreamUnderLoad(false);
    setStreamHealth(undefined);
  };
}
