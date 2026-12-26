import { type HostIdentity, verifyHostProof } from "@/net/identity";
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

/** 방장: 손님이 보낸 값에 답할 증명. 값의 꼴이 다르거나 증명할 수 없으면 null */
export async function proveHost(
  transport: Transport,
  key: Pick<HostIdentity, "publicKey" | "sign">,
  guest: string,
  nonce: unknown,
  gone: () => boolean,
): Promise<HostProofMessage | null> {
  if (typeof nonce !== "string" || !NONCE.test(nonce)) return null;
  try {
    const text = await statementFor(transport, guest, nonce, "host", gone);
    if (text === null) return null;
    const sig = await key.sign(text);
    return { type: "cube-host-proof", nonce, key: key.publicKey, sig };
  } catch {
    return null;
  }
}

interface Link<State> {
  nonce: string;
  checking: boolean;
  proved: boolean;
  /** 확인하기 전에 온 것. 방 상태는 가장 새것 하나, 자리 거절은 따로 맡는다 */
  state?: State;
  refused?: boolean;
}

/** 손님: 지금 이어진 연결마다 방장 증명을 확인하고, 확인하기 전에 온 것을 맡아 둔다 */
export class HostProofs<State extends { v: number }> {
  private readonly links = new Map<string, Link<State>>();

  constructor(
    private readonly init: {
      transport: Transport;
      /** 초대 링크의 방 열쇠 지문 */
      fingerprint: string;
      onProved: (from: string) => void;
    },
  ) {}

  /** 새 연결이다. 앞 연결에서 확인한 것과 맡은 것은 버린다. 이 연결에 보낼 값을 준다 */
  open(peer: string): string {
    const nonce = randomId(NONCE_LENGTH);
    this.links.set(peer, { nonce, checking: false, proved: false });
    return nonce;
  }

  close(peer: string): void {
    this.links.delete(peer);
  }

  isProved(peer: string | undefined): boolean {
    return peer !== undefined && this.links.get(peer)?.proved === true;
  }

  holdState(from: string, state: State): void {
    const link = this.links.get(from);
    if (link && (!link.state || link.state.v < state.v)) link.state = state;
  }

  holdRefusal(from: string): void {
    const link = this.links.get(from);
    if (link) link.refused = true;
  }

  /** 맡아 둔 것을 꺼낸다 */
  take(from: string): { state?: State; refused?: boolean } {
    const link = this.links.get(from);
    if (!link) return {};
    const { state, refused } = link;
    delete link.state;
    delete link.refused;
    return { ...(state ? { state } : {}), ...(refused ? { refused } : {}) };
  }

  receive(
    msg: { nonce?: unknown; key?: unknown; sig?: unknown },
    from: string,
  ): void {
    const link = this.links.get(from);
    if (!link || link.proved || link.checking || msg.nonce !== link.nonce)
      return;
    const { key, sig } = msg;
    if (typeof key !== "string" || typeof sig !== "string") return;
    if (key.length > HOST_KEY_MAX || sig.length > HOST_KEY_MAX) return;
    link.checking = true;
    const replaced = () => this.links.get(from) !== link;
    void this.check({ key, sig }, from, link.nonce, replaced).then((ok) => {
      link.checking = false;
      if (!ok || replaced()) return;
      link.proved = true;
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
