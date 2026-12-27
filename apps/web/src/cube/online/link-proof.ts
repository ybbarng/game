import { sha256Hex } from "@game/baseball-engine";
import type { Clock } from "@game/fair-play";

import { MAX_HELD, MAX_HELD_CHARS } from "@/net/same-device";
import {
  type ConnectionFingerprints,
  connectionFingerprints,
  isPrint,
  randomId,
  type Transport,
} from "@/net/transport";
import { nextAskIn } from "./host-proof";

/**
 * 큐브 대결 방에서 다시 이어진 참가자를 그 사람의 토큰으로 확인한다(docs/47 9-11 「다시 이어진 참가자 확인」).
 *
 * 인증서 지문을 확정한 기기는 지문으로 견준다(`net/same-device.ts`). 그 밖의 참가자가 다시 이어지면 새 값을 보내고, 그
 * 참가자는 앞에서 준 토큰(`cube-seat`)으로 그 값과 두 연결 아이디, 두 기기의 지문을 묶어 답한다. 토큰은 보내지 않는다.
 * 맞는 답이 올 때까지 그 연결은 방에 없는 것으로 보인다: 이어졌다고 알리지 않고, 온 것은 맡아 두며, 보내지 않는다.
 */

const NONCE_LENGTH = 24;
const NONCE = new RegExp(`^[a-z0-9]{${NONCE_LENGTH}}$`);

/** 묻는 기기와 답하는 기기의 지문 */
type Prints = { asker: string; answerer: string } | null;

export interface LinkAsk {
  type: "cube-link-ask";
  nonce: string;
  /** 묻는 참가자. 답하는 쪽이 어느 토큰을 쓸지 고른다 */
  id: string;
}

export interface LinkAnswer {
  type: "cube-link-proof";
  nonce: string;
  dtls: Prints;
  proof: string;
}

/** 답. 연결 아이디에 어떤 글자가 들어도 칸이 섞이지 않게 JSON으로 묶는다 */
export function linkProof(
  token: string,
  fields: { nonce: string; asker: string; answerer: string; dtls: Prints },
): string {
  const { nonce, asker, answerer, dtls } = fields;
  return sha256Hex(
    JSON.stringify([
      "cube-link-v1",
      token,
      nonce,
      asker,
      answerer,
      ...(dtls ? [dtls.asker, dtls.answerer] : []),
    ]),
  );
}

interface Link {
  /** `open`은 이어진 것, `closed`는 맡아 둔 것이 넘쳐 닫는 중인 것 */
  state: "asking" | "open" | "closed";
  /** 그 참가자가 나에게 준 토큰 */
  token: string | undefined;
  nonce: string;
  tries: number;
  /** 다시 물을 예약을 거둔다 */
  stop?: () => void;
  held: unknown[];
  chars: number;
}

export interface LinkProofsInit {
  clock: Clock;
  /** 내 참가자 아이디 */
  me(): string;
  /** 이 연결 아이디의 참가자가 나에게 준 토큰 */
  tokenFrom(peer: string): string | undefined;
  /** 내가 이 참가자에게 준 토큰 */
  tokenFor(id: string): string | undefined;
  /** 다시 이어진 참가자를 확인했다 */
  onProved(): void;
}

export class LinkProofs {
  readonly transport: Transport;
  private readonly links = new Map<string, Link>();
  private readonly onMessage: ((message: unknown, from: string) => void)[] = [];
  private readonly onJoin: ((peer: string) => void)[] = [];
  private readonly onLeave: ((peer: string) => void)[] = [];
  private disposed = false;

  constructor(
    private readonly inner: Transport,
    private readonly init: LinkProofsInit,
  ) {
    inner.onPeerJoin((peer) => this.joined(peer));
    inner.onPeerLeave((peer) => this.left(peer));
    inner.onMessage((message, from) => this.receive(message, from));
    this.transport = {
      ...inner,
      send: (message, to, onLost) => this.send(message, to, onLost),
      onMessage: (h) => this.onMessage.push(h),
      onPeerJoin: (h) => this.onJoin.push(h),
      onPeerLeave: (h) => this.onLeave.push(h),
    };
  }

  /** 이 연결을 그 참가자의 기기로 보아도 되나 */
  trusts(peer: string): boolean {
    const link = this.links.get(peer);
    return link
      ? link.state === "open"
      : this.init.tokenFrom(peer) === undefined;
  }

  dispose(): void {
    this.disposed = true;
    for (const link of this.links.values()) link.stop?.();
    this.links.clear();
  }

  private joined(peer: string): void {
    const before = this.links.get(peer);
    before?.stop?.();
    const token = this.init.tokenFrom(peer);
    const link: Link = {
      state: token === undefined ? "open" : "asking",
      token,
      nonce: randomId(NONCE_LENGTH),
      tries: 0,
      held: [],
      chars: 0,
    };
    this.links.set(peer, link);
    if (link.state === "open") {
      for (const h of this.onJoin) h(peer);
      return;
    }
    // 끊긴 것을 모르는 사이 새 연결로 바뀌었다
    if (before?.state === "open") for (const h of this.onLeave) h(peer);
    this.ask(peer, link);
  }

  private left(peer: string): void {
    const link = this.links.get(peer);
    link?.stop?.();
    this.links.delete(peer);
    if (!link || link.state === "open") for (const h of this.onLeave) h(peer);
  }

  /** 답이 늦으면 같은 값을 다시 보낸다 */
  private ask(peer: string, link: Link): void {
    // 방을 닫은 뒤에 이어졌거나, 끊겼다고 알리는 사이 방을 닫았다
    if (this.disposed) return;
    link.tries += 1;
    const ask: LinkAsk = {
      type: "cube-link-ask",
      nonce: link.nonce,
      id: this.init.me(),
    };
    this.inner.send(ask, peer);
    link.stop = this.init.clock.after(nextAskIn(link.tries), () =>
      this.ask(peer, link),
    );
  }

  private receive(message: unknown, from: string): void {
    const type = (message as { type?: unknown } | null)?.type;
    const link = this.links.get(from);
    if (type === "cube-link-ask")
      this.answer(message as Partial<LinkAsk>, from);
    else if (type === "cube-link-proof") {
      if (link?.state === "asking")
        this.check(message as Partial<LinkAnswer>, from, link);
    } else if (!link || link.state === "open")
      for (const h of this.onMessage) h(message, from);
    else if (link.state === "asking") this.hold(message, from, link);
  }

  /** 확인하기 전에 온 것을 맡는다. 넘치면 빠진 채 잇지 않고 연결을 닫는다 */
  private hold(message: unknown, from: string, link: Link): void {
    link.held.push(message);
    link.chars += JSON.stringify(message).length;
    if (link.held.length <= MAX_HELD && link.chars <= MAX_HELD_CHARS) return;
    link.state = "closed";
    link.stop?.();
    link.held.length = 0;
    this.inner.cut?.(from);
  }

  private answer(ask: Partial<LinkAsk>, from: string): void {
    const { nonce, id } = ask;
    if (typeof nonce !== "string" || !NONCE.test(nonce)) return;
    const token = typeof id === "string" ? this.init.tokenFor(id) : undefined;
    if (token === undefined) return;
    this.withPrints(from, (found) => {
      const dtls = found && { asker: found.remote, answerer: found.local };
      const answerer = this.inner.selfId;
      const answer: LinkAnswer = {
        type: "cube-link-proof",
        nonce,
        dtls,
        proof: linkProof(token, { nonce, asker: from, answerer, dtls }),
      };
      this.inner.send(answer, from);
    });
  }

  private check(answer: Partial<LinkAnswer>, from: string, link: Link): void {
    const { nonce, dtls = null, proof } = answer;
    if (link.token === undefined || nonce !== link.nonce) return;
    if (dtls && !(isPrint(dtls.asker) && isPrint(dtls.answerer))) return;
    const asker = this.inner.selfId;
    const right = linkProof(link.token, { nonce, asker, answerer: from, dtls });
    if (proof !== right) return;
    this.withPrints(from, (found) => {
      // 두 기기가 같은 연결을 봤는지 견준다. 지문이 없는 연결(같은 브라우저 탭)이면 둘 다 null이다
      const same =
        dtls?.asker === found?.local && dtls?.answerer === found?.remote;
      if (same && link.state === "asking") this.proved(from, link);
    });
  }

  private proved(peer: string, link: Link): void {
    link.state = "open";
    link.stop?.();
    for (const h of this.onJoin) h(peer);
    this.init.onProved();
    for (const message of link.held.splice(0))
      if (this.links.get(peer) === link)
        for (const h of this.onMessage) h(message, peer);
  }

  /** 이 연결의 지문을 읽어 넘긴다. 지문이 있는 연결인데 읽지 못했거나 그사이 연결이 바뀌었으면 부르지 않는다 */
  private withPrints(
    peer: string,
    use: (found: ConnectionFingerprints | null) => void,
  ): void {
    const { inner } = this;
    if (!inner.fingerprints) {
      use(null);
      return;
    }
    const link = this.links.get(peer);
    const gone = () => this.links.get(peer) !== link;
    void connectionFingerprints(inner, peer, gone)
      .catch(() => null)
      .then((found) => {
        if (found && !gone()) use(found);
      });
  }

  private send(
    message: unknown,
    to?: string,
    onLost?: (peer: string) => void,
  ): void {
    const isOpen = (peer: string) =>
      (this.links.get(peer)?.state ?? "open") === "open";
    if (to !== undefined) {
      if (isOpen(to)) this.inner.send(message, to, onLost);
      else if (onLost) queueMicrotask(() => onLost(to));
      return;
    }
    const peers = [...this.links.keys()];
    if (peers.every(isOpen)) this.inner.send(message, undefined, onLost);
    else
      for (const peer of peers.filter(isOpen))
        this.inner.send(message, peer, onLost);
  }
}
