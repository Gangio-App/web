import { Accessor, Setter, createSignal } from "solid-js";

import {
  BaseKeyProvider,
  Participant,
  Room,
  RoomEvent,
  createKeyMaterialFromBuffer,
  isE2EESupported,
} from "livekit-client";

/**
 * End-to-end encryption for calls.
 *
 * Media is encrypted frame by frame in the browser, so the voice server only
 * ever forwards ciphertext. Everyone in the call shares one random room key:
 *
 * - Each participant makes an ECDH (P-256) key pair when the call starts and
 *   announces its public key over a LiveKit data message ("hello").
 * - The participant who joined first is the key holder. It makes the room key
 *   and sends it to each person, encrypted with AES-GCM under the ECDH secret
 *   it shares with them.
 * - When someone leaves, the key holder makes a new key, so people who left
 *   can't listen in. If the key holder leaves, the next oldest takes over and
 *   rotates the key too.
 * - Any of these messages can get lost. The voice server tells the others about
 *   a joiner whose mic isn't on yet up to 3 seconds late, and LiveKit drops data
 *   from people it doesn't know. So whoever has no key keeps asking for it.
 *
 * The public keys pass through the server unauthenticated, so this protects
 * against anyone reading media on the server or the network, but not against
 * a server that actively swaps keys during the exchange. The safety code lets
 * people compare keys out of band if they want to be sure.
 */

const TOPIC = "gangio.e2ee";
const KEYRING = 16;
/** First wait before asking for the key again; grows to the maximum */
const ASK_MS = 250;
const ASK_MAX_MS = 3000;

type Message =
  | { t: "hello"; pk: string; reply?: boolean }
  | { t: "key"; pk: string; idx: number; iv: string; ct: string };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Shared-key provider that lets us place keys at a chosen index of the keyring */
class RoomKeyProvider extends BaseKeyProvider {
  constructor() {
    super({ sharedKey: true, ratchetWindowSize: 0, failureTolerance: -1, keyringSize: KEYRING });
  }

  async setAt(raw: ArrayBuffer, index: number) {
    this.onSetEncryptionKey(await createKeyMaterialFromBuffer(raw), undefined, index);
  }
}

export const callEncryptionSupported = () => isE2EESupported();

export class CallEncryption {
  readonly keyProvider = new RoomKeyProvider();

  /** True once we hold a room key and media is encrypted */
  readonly secure: Accessor<boolean>;
  #setSecure: Setter<boolean>;

  /** Short code everyone in the call sees the same way when the keys line up */
  readonly safetyCode: Accessor<string | undefined>;
  #setSafetyCode: Setter<string | undefined>;

  #room?: Room;
  #pair?: CryptoKeyPair;
  #publicKey = "";
  /** identity -> public key (base64) */
  #peers = new Map<string, string>();
  /** public key -> AES key shared with that person */
  #shared = new Map<string, Promise<CryptoKey>>();
  #current?: { raw: ArrayBuffer; idx: number };
  #holder?: string;
  #destroyed = false;
  #started = false;
  /** Who gave us the key we use, us included */
  #keyFrom?: string;
  #askTimer?: ReturnType<typeof setTimeout>;
  #askedAt = 0;

  constructor() {
    const [secure, setSecure] = createSignal(false);
    this.secure = secure;
    this.#setSecure = setSecure;
    const [code, setCode] = createSignal<string>();
    this.safetyCode = code;
    this.#setSafetyCode = setCode;
  }

  /** Hook into a room before connecting */
  async attach(room: Room) {
    this.#room = room;
    this.#pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
    this.#publicKey = toB64(await crypto.subtle.exportKey("raw", this.#pair.publicKey));

    room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
      if (topic !== TOPIC || !participant) return;
      try {
        this.#onMessage(participant, JSON.parse(decoder.decode(payload)) as Message).catch((e) =>
          console.warn("[e2ee] message", e),
        );
      } catch {
        // ignore malformed messages
      }
    });

    // now we know them, so a hello they sent before this was dropped: greet them
    room.on(RoomEvent.ParticipantConnected, (p) => {
      if (!this.#started) return;
      void this.#send({ t: "hello", pk: this.#publicKey }, [p.identity]);
      this.#ask();
    });

    room.on(RoomEvent.ParticipantDisconnected, (p) => {
      this.#peers.delete(p.identity);
      void this.#onMembershipChange().then(() => this.#ask());
    });

    // the connection was rebuilt: the others saw us leave and changed the key
    room.on(RoomEvent.Reconnected, () => {
      this.#keyFrom = undefined;
      void this.start();
    });

    // media we can't read: we missed a key. This fires for every frame.
    room.on(RoomEvent.EncryptionError, () => {
      if (!this.#started || this.#askTimer || Date.now() - this.#askedAt < 1000) return;
      if (this.#keyHolder() === this.#me) return;
      this.#keyFrom = undefined;
      this.#ask();
    });
  }

  /** Call once the room is connected */
  async start() {
    this.#started = true;
    await this.#onMembershipChange();
    this.#ask();
    // with nobody to ask we still say hello, for the safety code
    if (!this.#askTimer) await this.#send({ t: "hello", pk: this.#publicKey });
  }

  /** Say hello, and again until the key holder has given us the key */
  #ask(delay = ASK_MS) {
    if (this.#askTimer || this.#destroyed || !this.#started) return;
    const holder = this.#keyHolder();
    if (!holder || holder === this.#me || holder === this.#keyFrom) return;
    this.#askedAt = Date.now();
    void this.#send({ t: "hello", pk: this.#publicKey });
    this.#askTimer = setTimeout(() => {
      this.#askTimer = undefined;
      this.#ask(Math.min(ASK_MAX_MS, delay * 1.6));
    }, delay);
  }

  destroy() {
    this.#destroyed = true;
    clearTimeout(this.#askTimer);
    this.#room = undefined;
    this.#peers.clear();
    this.#shared.clear();
    this.#setSecure(false);
    this.#setSafetyCode(undefined);
  }

  /** Oldest participant in the call holds the key */
  #keyHolder(): string | undefined {
    const room = this.#room;
    if (!room) return;
    const everyone: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
    everyone.sort(
      (a, b) =>
        (a.joinedAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.joinedAt?.getTime() ?? Number.MAX_SAFE_INTEGER) ||
        a.identity.localeCompare(b.identity),
    );
    return everyone[0]?.identity;
  }

  get #me() {
    return this.#room?.localParticipant.identity;
  }

  async #onMembershipChange() {
    if (this.#destroyed) return;
    const holder = this.#keyHolder();
    const wasHolder = this.#holder === this.#me;
    const changed = holder !== this.#holder;
    this.#holder = holder;

    if (holder !== this.#me) return;

    // We hold the key: make the first one, or rotate after someone left
    if (!this.#current || changed || wasHolder) {
      await this.#rotate();
    }
  }

  async #rotate() {
    const raw = crypto.getRandomValues(new Uint8Array(32)).buffer;
    const idx = this.#current ? (this.#current.idx + 1) % KEYRING : 0;
    const next = { raw, idx };
    const hadKey = !!this.#current;
    this.#current = next;
    this.#keyFrom = this.#me;

    await Promise.all([...this.#peers.keys()].map((id) => this.#sendKey(id)));

    // give everyone a moment to install the new key before we start using it
    if (hadKey) await new Promise((r) => setTimeout(r, 400));
    if (this.#current !== next || this.#destroyed) return;
    await this.#install(next);
  }

  async #install(key: { raw: ArrayBuffer; idx: number }) {
    await this.keyProvider.setAt(key.raw, key.idx);
    this.#setSecure(true);
    await this.#updateSafetyCode();
  }

  async #onMessage(from: Participant, msg: Message) {
    if (this.#destroyed) return;

    if (msg.t === "hello") {
      if (typeof msg.pk !== "string") return;
      this.#peers.set(from.identity, msg.pk);
      if (!msg.reply) await this.#send({ t: "hello", pk: this.#publicKey, reply: true }, [from.identity]);
      if (this.#keyHolder() === this.#me && this.#started) {
        // we may only just have become the holder
        if (this.#current && this.#keyFrom === this.#me) await this.#sendKey(from.identity);
        else await this.#onMembershipChange();
      }
      await this.#updateSafetyCode();
      return;
    }

    if (msg.t === "key") {
      // only accept keys from whoever holds the key right now
      if (from.identity !== this.#keyHolder()) return;
      this.#peers.set(from.identity, msg.pk);
      const aes = await this.#sharedKey(msg.pk);
      const raw = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromB64(msg.iv), additionalData: encoder.encode(`gangio-e2ee:${msg.idx}`) },
        aes,
        fromB64(msg.ct),
      );
      const key = { raw, idx: msg.idx % KEYRING };
      this.#current = key;
      this.#keyFrom = from.identity;
      await this.#install(key);
    }
  }

  async #sendKey(identity: string) {
    const pk = this.#peers.get(identity);
    const key = this.#current;
    if (!pk || !key) return;
    const aes = await this.#sharedKey(pk);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(`gangio-e2ee:${key.idx}`) },
      aes,
      key.raw,
    );
    await this.#send({ t: "key", pk: this.#publicKey, idx: key.idx, iv: toB64(iv), ct: toB64(ct) }, [identity]);
  }

  #sharedKey(pk: string) {
    let key = this.#shared.get(pk);
    if (!key) {
      key = crypto.subtle
        .importKey("raw", fromB64(pk), { name: "ECDH", namedCurve: "P-256" }, false, [])
        .then((pub) =>
          crypto.subtle.deriveKey(
            { name: "ECDH", public: pub },
            this.#pair!.privateKey,
            { name: "AES-GCM", length: 256 },
            false,
            ["encrypt", "decrypt"],
          ),
        );
      this.#shared.set(pk, key);
    }
    return key;
  }

  async #send(msg: Message, to?: string[]) {
    const room = this.#room;
    if (!room || this.#destroyed) return;
    try {
      await room.localParticipant.publishData(encoder.encode(JSON.stringify(msg)), {
        reliable: true,
        topic: TOPIC,
        destinationIdentities: to,
      });
    } catch (e) {
      console.warn("[e2ee] could not send", msg.t, e);
    }
  }

  /** Hash of everyone's public keys, shown as 3 groups of digits */
  async #updateSafetyCode() {
    const keys = [this.#publicKey, ...this.#peers.values()].sort().join(".");
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(keys)));
    const digits = [0, 3, 6]
      .map((o) => (((hash[o] << 16) | (hash[o + 1] << 8) | hash[o + 2]) % 10000).toString().padStart(4, "0"))
      .join(" ");
    this.#setSafetyCode(digits);
  }
}
