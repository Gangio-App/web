import { createSignal } from "solid-js";
import { Track, type Room } from "livekit-client";

// Local diagnostics only. No raw WebRTC reports or network addresses leave the device.
export const [streamHealth, setStreamHealth] = createSignal<string>();

export function monitorShare(room: Room) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let previous: RTCStatsReport | undefined;
  async function sample() {
    try {
      const track = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track;
      const report = await track?.getRTCStatsReport();
      if (stopped) return;
      if (!report) {
        previous = undefined;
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
            s.framesEncoded > (previous?.get(s.id)?.framesEncoded ?? -1)) layers.push(s);
      });
      const main = layers.sort((a, b) => (b.frameHeight ?? 0) - (a.frameHeight ?? 0))[0];
      if (main) {
        const prev = previous?.get(main.id);
        const dt = prev && main.timestamp - prev.timestamp;
        const fps = dt > 0 ? Math.round(((main.framesEncoded ?? 0) - prev.framesEncoded) * 1000 / dt) : main.framesPerSecond;
        const codec = main.codecId && report.get(main.codecId)?.mimeType?.split("/")[1];
        const remote = main.remoteId && report.get(main.remoteId);
        setStreamHealth([
          codec, main.encoderImplementation, main.powerEfficientEncoder === true && "⚡",
          fps != null && fps + " FPS",
          dt > 0 && (((main.bytesSent ?? 0) - prev.bytesSent) * 0.008 / dt).toFixed(2) + " Mbps",
          remote?.roundTripTime != null && Math.round(remote.roundTripTime * 1000) + " ms",
          main.qualityLimitationReason !== "none" && main.qualityLimitationReason,
        ].filter(Boolean).join(" · "));
      } else setStreamHealth(undefined);
      previous = report;
    } catch {
      if (!stopped) setStreamHealth(undefined);
    } finally {
      if (!stopped) timer = setTimeout(sample, 2500);
    }
  }
  void sample();
  return () => {
    stopped = true;
    clearTimeout(timer);
    setStreamHealth(undefined);
  };
}
