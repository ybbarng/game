import { ManualClock } from "@game/fair-play";

import { roomTransport, type WireRoom } from "./room-transport";
import { MemoryNetwork, type Transport } from "./transport";

/** 이보다 크면 승낙을 받은 뒤 보낸다(trystero 0.26 `data-limits.mjs`의 한 틀 크기에서 머리말을 뺀 값) */
export const INLINE_LIMIT = 16_384 - 36;

type Frame =
  | { w: "inline"; data: string }
  | { w: "offer"; id: number }
  | { w: "accept"; id: number }
  | { w: "reject"; id: number }
  | { w: "bulk"; data: string };

/**
 * 시험 도우미: 진짜 연결처럼 보내는 메모리 망. 제품의 `roomTransport`를 그대로 쓰고, 그 아래 trystero 방만 흉내 낸다.
 * trystero처럼 작은 메시지는 바로 닿고, `INLINE_LIMIT`를 넘는 메시지는 상대가 승낙한 뒤(한 번 오간 뒤)에 닿는다.
 * `MemoryNetwork`만 쓰면 크기와 상관없이 보낸 차례대로 닿아, 큰 메시지를 뒤의 것이 앞지르는 문제가 보이지 않는다
 */
export class WireNetwork extends MemoryNetwork {
  private accepting = true;
  private readonly offered: { accept(): void; reject(): void }[] = [];
  private failing = 0;
  /** 실패시킨 메시지 수 */
  failed = 0;
  /** 살아 있는 연결을 닫은 횟수 */
  cuts = 0;
  /** 보내기 줄이 쓰는 시계 */
  readonly clock = new ManualClock();

  override join(selfId?: string): Transport {
    const wire = super.join(selfId);
    const room = wireRoom(
      wire,
      (accept, reject) => {
        if (this.failing > 0) {
          this.failing--;
          this.failed++;
          reject();
        } else if (this.accepting) accept();
        else this.offered.push({ accept, reject });
      },
      (peerId) => {
        // 한 쌍만 끊는 길은 없어, 참가자 쪽을 방에서 끊었다 잇는다
        const guest = wire.selfId === "host" ? peerId : wire.selfId;
        this.cuts++;
        this.disconnect(guest);
        queueMicrotask(() => queueMicrotask(() => this.reconnect(guest)));
      },
      (data, to) => {
        const lost = this.fails?.(JSON.parse(data) as never, to) === true;
        if (lost) this.failed++;
        return lost;
      },
      (data, to) => this.big?.(JSON.parse(data) as never, to) === true,
    );
    // 메모리 망에는 연결 인증서가 없다
    const { fingerprints: _, ...transport } = roomTransport(
      room,
      wire.selfId,
      this.clock,
    );
    return transport;
  }

  /** 앞으로 보내는 큰 메시지 `count`개가 닿지 못하고 실패한다(연결은 살아 있다) */
  failBig(count: number): void {
    this.failing = count;
  }

  private fails: ((message: never, to: string) => boolean) | null = null;

  /** `matches`가 고른 메시지는 크기와 상관없이 닿지 못하고 실패한다(연결은 살아 있다). null이면 그만 실패한다 */
  failWhen<M>(matches: ((message: M, to: string) => boolean) | null): void {
    this.fails = matches;
  }

  private big: ((message: never, to: string) => boolean) | null = null;

  /**
   * 큰 메시지의 승낙을 늦춘다(느린 연결). `also`가 고른 메시지는 작아도 큰 것으로 본다. `count`는 기다리는 큰 메시지
   * 수, `release`를 부르면 승낙하고 `fail`을 부르면 승낙하지 않아 실패한다. 둘 다 그 뒤로는 늦추지 않는다
   */
  holdBig<M>(also: ((message: M, to: string) => boolean) | null = null): {
    count(): number;
    release(): void;
    fail(): void;
  } {
    this.accepting = false;
    this.big = also;
    const finish = () => {
      this.accepting = true;
      this.big = null;
      return this.offered.splice(0);
    };
    return {
      count: () => this.offered.length,
      release: () => {
        for (const { accept } of finish()) accept();
      },
      fail: () => {
        for (const { reject } of finish()) {
          this.failed++;
          reject();
        }
      },
    };
  }
}

function wireRoom(
  wire: Transport,
  onOffer: (accept: () => void, reject: () => void) => void,
  onClose: (peerId: string) => void,
  loses: (data: string, to: string) => boolean,
  isBig: (data: string, to: string) => boolean,
): WireRoom {
  const present = new Set<string>();
  let nextId = 0;
  const offers = new Map<
    number,
    { target: string; accept: () => void; fail: (why: Error) => void }
  >();
  const action = {
    onMessage: null as
      | ((data: string, context: { peerId: string }) => void)
      | null,
    onReceive: null,
    onReceiveProgress: null,
    send: async (
      data: string,
      { target, signal }: { target?: unknown; signal?: AbortSignal } = {},
    ) => {
      const to = target as string;
      const post = (frame: Frame) => wire.send(frame, to);
      if (loses(data, to)) throw new Error("보내지 못함");
      const small = new TextEncoder().encode(data).length <= INLINE_LIMIT;
      if (small && !isBig(data, to)) return post({ w: "inline", data });
      const id = nextId++;
      try {
        await new Promise<void>((accept, fail) => {
          offers.set(id, { target: to, accept, fail });
          signal?.addEventListener("abort", () => fail(new Error("그만둠")));
          post({ w: "offer", id });
        });
      } finally {
        offers.delete(id);
      }
      post({ w: "bulk", data });
    },
  };
  const room = {
    makeAction: () => action,
    getPeers: () =>
      Object.fromEntries(
        [...present].map((id) => [
          id,
          { connectionState: "connected", close: () => onClose(id) },
        ]),
      ),
    leave: async () => wire.leave(),
    onPeerJoin: null,
    onPeerLeave: null,
  } as unknown as WireRoom;
  wire.onMessage((message, from) => {
    const frame = message as Frame;
    if (frame.w === "offer")
      onOffer(
        () => wire.send({ w: "accept", id: frame.id }, from),
        () => wire.send({ w: "reject", id: frame.id }, from),
      );
    else if (frame.w === "accept") offers.get(frame.id)?.accept();
    else if (frame.w === "reject")
      offers.get(frame.id)?.fail(new Error("보내지 못함"));
    else {
      const { data } = frame;
      // trystero는 받은 것을 한 박자 뒤에 넘긴다
      queueMicrotask(() => action.onMessage?.(data, { peerId: from }));
    }
  });
  wire.onPeerJoin((id) => {
    present.add(id);
    room.onPeerJoin?.(id);
  });
  wire.onPeerLeave((id) => {
    present.delete(id);
    for (const offer of offers.values())
      if (offer.target === id) offer.fail(new Error("상대가 떠남"));
    // 떠나기 직전에 보낸 것은 떠난 것을 알기 전에 넘어온다
    queueMicrotask(() => room.onPeerLeave?.(id));
  });
  return room;
}
