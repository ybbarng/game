import type { Clock } from "@game/fair-play";

import { type HostIdentity, verifyHostProof } from "@/net/identity";
import { MAX_HELD, MAX_HELD_CHARS } from "@/net/same-device";
import {
  connectionFingerprints,
  randomId,
  type Transport,
} from "@/net/transport";

/**
 * 큐브 대결 방의 방장 증명(docs/47 9-11 「연결마다 방장 확인」). 손님은 연결마다 새 값(nonce)을 보내고, 방장은 그 값과 두
 * 연결 아이디, 두 기기의 인증서 지문을 묶어 방 열쇠로 서명한다. 손님은 증명을 확인한 연결만 방장으로 믿는다.
 */

/** 초대 링크의 `p`: 이 방의 방장은 연결마다 증명한다 */
export const HOST_PROOF_VERSION = 2;

/** 공개 열쇠와 서명의 글자 수 상한(P-256 공개 열쇠 87글자, 서명 86글자, base64url) */
export const HOST_KEY_MAX = 200;

/**
 * 확인하지 못한 연결에는 처음 `PROOF_TRIES`번까지 이만큼 지날 때마다 다시 묻는다(ms). 세 번 모두 대결의 약속 단계(5초) 안에
 * 보내, 증명이 한 번 늦거나 빠져도 그 판에 들 수 있게 한다
 */
export const PROOF_RETRY_MS = 1_500;
export const PROOF_TRIES = 3;

/**
 * 그 뒤에는 이만큼 지날 때마다 계속 묻는다(ms). 연결은 끊지 않아 늦게 답하는 기기도 저절로 이어진다. 방장은 이 시간마다 한
 * 연결의 값에 `PROOF_TRIES`번까지 서명한다
 */
export const PROOF_SLOW_MS = 10_000;

/** `tries`번 물은 뒤 다시 묻기까지 기다리는 시간(ms) */
export const nextAskIn = (tries: number) =>
  tries < PROOF_TRIES ? PROOF_RETRY_MS : PROOF_SLOW_MS;

const NONCE_LENGTH = 24;
const NONCE = new RegExp(`^[a-z0-9]{${NONCE_LENGTH}}$`);

export interface HostProofMessage {
  type: "cube-host-proof";
  nonce: string;
  key: string;
  sig: string;
}

/** 방장이 서명하는 글. 연결 아이디에 어떤 글자가 들어도 칸이 섞이지 않게 JSON으로 적는다 */
export function hostProofStatement(fields: {
  host: string;
  guest: string;
  nonce: string;
  dtls: { host: string; guest: string } | null;
}): string {
  const { host, guest, nonce, dtls } = fields;
  return JSON.stringify([
    "cube-host-v2",
    host,
    guest,
    nonce,
    ...(dtls ? [dtls.host, dtls.guest] : []),
  ]);
}

/** 그 상대와의 연결을 묶은 글. 인증서 지문이 있는 연결인데 읽지 못하면 null이다(증명하지도 믿지도 않는다) */
async function statementFor(
  transport: Transport,
  peer: string,
  nonce: string,
  as: "host" | "guest",
  gone: () => boolean,
): Promise<string | null> {
  const found = await connectionFingerprints(transport, peer, gone);
  if (transport.fingerprints && !found) return null;
  const mine = transport.selfId;
  return as === "host"
    ? hostProofStatement({
        host: mine,
        guest: peer,
        nonce,
        dtls: found && { host: found.local, guest: found.remote },
      })
    : hostProofStatement({
        host: peer,
        guest: mine,
        nonce,
        dtls: found && { host: found.remote, guest: found.local },
      });
}

/** 방장: 연결마다 손님의 값에 증명으로 답한다. 한 연결에는 `PROOF_SLOW_MS` 동안 `PROOF_TRIES`번까지만 서명한다 */
export class HostAnswers {
  /** 연결 → 최근에 서명한 때 */
  private readonly answered = new Map<string, number[]>();

  constructor(
    private readonly clock: Clock,
    private readonly transport: Transport,
    private readonly key: Pick<HostIdentity, "publicKey" | "sign">,
  ) {}

  /** 새 연결이거나 끊겼다. 센 것을 지운다 */
  forget(guest: string): void {
    this.answered.delete(guest);
  }

  async answer(
    guest: string,
    nonce: unknown,
    gone: () => boolean,
  ): Promise<void> {
    if (typeof nonce !== "string" || !NONCE.test(nonce)) return;
    const now = this.clock.now();
    const recent = (this.answered.get(guest) ?? []).filter(
      (at) => now - at < PROOF_SLOW_MS,
    );
    if (recent.length >= PROOF_TRIES) return;
    this.answered.set(guest, [...recent, now]);
    const { transport, key } = this;
    try {
      const text = await statementFor(transport, guest, nonce, "host", gone);
      if (text === null) return;
      const sig = await key.sign(text);
      if (gone()) return;
      const proof: HostProofMessage = {
        type: "cube-host-proof",
        nonce,
        key: key.publicKey,
        sig,
      };
      transport.send(proof, guest);
    } catch {
      // 서명하지 못하면 답하지 않는다. 손님이 새 값을 다시 보낸다
    }
  }
}

interface Link {
  /** 이 연결에 보냈고 아직 답을 확인하지 않은 값. 늦게 온 앞 값의 증명도 같은 연결의 것이라 받는다 */
  nonces: Set<string>;
  tries: number;
  proved: boolean;
  /** 다시 보낼 예약을 거둔다 */
  stop?: () => void;
  /** 확인하기 전에 온 방 상태, 자리 거절, 대결 메시지, 채팅을 전하는 일. 온 차례대로 둔다 */
  held: (() => void)[];
  chars: number;
}

/** 손님: 지금 이어진 연결마다 방장 증명을 확인하고, 확인하기 전에 온 것을 맡아 둔다 */
export class HostProofs {
  private readonly links = new Map<string, Link>();

  constructor(
    private readonly init: {
      transport: Transport;
      clock: Clock;
      /** 초대 링크의 방 열쇠 지문 */
      fingerprint: string;
      /** 지금 방장으로 아는 연결 */
      host: () => string | undefined;
      /** 아직 확인하지 못한 연결에 새 값을 다시 보낸다 */
      ask: (peer: string, nonce: string) => void;
      onProved: (from: string) => void;
    },
  ) {}

  /** 새 연결이다. 앞 연결에서 확인한 것과 맡은 것은 버린다. 이 연결에 보낼 값을 준다 */
  open(peer: string): string {
    this.close(peer);
    const link: Link = {
      nonces: new Set(),
      tries: 0,
      proved: false,
      held: [],
      chars: 0,
    };
    this.links.set(peer, link);
    return this.issue(peer, link);
  }

  close(peer: string): void {
    this.links.get(peer)?.stop?.();
    this.links.delete(peer);
  }

  dispose(): void {
    for (const peer of [...this.links.keys()]) this.close(peer);
  }

  /** 새 값을 정하고, 확인하지 못한 채 시간이 지나면 다시 보낼 예약을 한다 */
  private issue(peer: string, link: Link): string {
    const nonce = randomId(NONCE_LENGTH);
    link.nonces.add(nonce);
    link.tries += 1;
    this.askLater(peer, link);
    return nonce;
  }

  private askLater(peer: string, link: Link): void {
    link.stop = this.init.clock.after(nextAskIn(link.tries), () => {
      // 지금 방장을 이미 확인했으면 나머지는 다른 손님이다. 방장이 끊기거나 새 연결로 바뀌면 다시 묻는다
      const found = this.isProved(this.init.host());
      if (found && link.tries >= PROOF_TRIES) this.askLater(peer, link);
      else this.init.ask(peer, this.issue(peer, link));
    });
  }

  isProved(peer: string | undefined): boolean {
    return peer !== undefined && this.links.get(peer)?.proved === true;
  }

  /** 확인하기 전에 온 것을 맡는다. 넘치면 빠진 채 잇지 않고 연결을 닫는다 */
  hold(from: string, chars: number, give: () => void): void {
    const link = this.links.get(from);
    if (!link) return;
    link.held.push(give);
    link.chars += chars;
    if (link.held.length <= MAX_HELD && link.chars <= MAX_HELD_CHARS) return;
    this.close(from);
    this.init.transport.cut?.(from);
  }

  /** 맡아 둔 것을 온 차례대로 꺼낸다 */
  take(from: string): (() => void)[] {
    const link = this.links.get(from);
    if (!link) return [];
    link.chars = 0;
    return link.held.splice(0);
  }

  receive(
    msg: { nonce?: unknown; key?: unknown; sig?: unknown },
    from: string,
  ): void {
    const link = this.links.get(from);
    if (!link || link.proved) return;
    const { nonce, key, sig } = msg;
    if (typeof nonce !== "string") return;
    if (typeof key !== "string" || typeof sig !== "string") return;
    if (key.length > HOST_KEY_MAX || sig.length > HOST_KEY_MAX) return;
    // 값 하나에는 증명 하나만 확인한다
    if (!link.nonces.delete(nonce)) return;
    const replaced = () => this.links.get(from) !== link;
    void this.check({ key, sig }, from, nonce, replaced).then((ok) => {
      if (!ok || link.proved || replaced()) return;
      link.proved = true;
      link.stop?.();
      this.init.onProved(from);
    });
  }

  private async check(
    proof: { key: string; sig: string },
    from: string,
    nonce: string,
    replaced: () => boolean,
  ): Promise<boolean> {
    const { transport, fingerprint } = this.init;
    try {
      const text = await statementFor(
        transport,
        from,
        nonce,
        "guest",
        replaced,
      );
      return text !== null && (await verifyHostProof(fingerprint, proof, text));
    } catch {
      return false;
    }
  }
}
