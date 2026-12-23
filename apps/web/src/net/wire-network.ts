import { ManualClock } from "@game/fair-play";

import { roomTransport, type WireRoom } from "./room-transport";
import { MemoryNetwork, type Transport } from "./transport";

/** 이보다 크면 승낙을 받은 뒤 보낸다(trystero 0.26 `data-limits.mjs`의 한 틀 크기에서 머리말을 뺀 값) */
export const INLINE_LIMIT = 16_384 - 36;

type Frame =
  | { w: "inline"; data: string }
  | { w: "offer"; id: number }
  | { w: "accept"; id: number }
  | { w: "bulk"; data: string };

/**
 * 시험 도우미: 진짜 연결처럼 보내는 메모리 망. 제품의 `roomTransport`를 그대로 쓰고, 그 아래 trystero 방만 흉내 낸다.
 * trystero처럼 작은 메시지는 바로 닿고, `INLINE_LIMIT`를 넘는 메시지는 상대가 승낙한 뒤(한 번 오간 뒤)에 닿는다.
 * `MemoryNetwork`만 쓰면 크기와 상관없이 보낸 차례대로 닿아, 큰 메시지를 뒤의 것이 앞지르는 문제가 보이지 않는다
 */
export class WireNetwork extends MemoryNetwork {
  private accepting = true;
  private readonly offered: (() => void)[] = [];

  override join(selfId?: string): Transport {
    const wire = super.join(selfId);
    const room = wireRoom(wire, (accept) => {
      if (this.accepting) accept();
      else this.offered.push(accept);
    });
    // 메모리 망에는 연결 인증서가 없다
    const { fingerprints: _, ...transport } = roomTransport(
      room,
      wire.selfId,
      new ManualClock(),
    );
    return transport;
  }

  /** 큰 메시지의 승낙을 늦춘다(느린 연결). `count`는 기다리는 큰 메시지 수, `release`를 부르면 승낙한다 */
  holdBig(): { count(): number; release(): void } {
    this.accepting = false;
    return {
      count: () => this.offered.length,
      release: () => {
        this.accepting = true;
        for (const accept of this.offered.splice(0)) accept();
      },
    };
  }
}

function wireRoom(
  wire: Transport,
  onOffer: (accept: () => void) => void,
): WireRoom {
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
      if (new TextEncoder().encode(data).length <= INLINE_LIMIT)
        return post({ w: "inline", data });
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
    getPeers: () => ({}),
    leave: async () => wire.leave(),
    onPeerJoin: null,
    onPeerLeave: null,
  } as unknown as WireRoom;
  wire.onMessage((message, from) => {
    const frame = message as Frame;
    if (frame.w === "offer")
      onOffer(() => wire.send({ w: "accept", id: frame.id }, from));
    else if (frame.w === "accept") offers.get(frame.id)?.accept();
    else {
      const { data } = frame;
      // trystero는 받은 것을 한 박자 뒤에 넘긴다
      queueMicrotask(() => action.onMessage?.(data, { peerId: from }));
    }
  });
  wire.onPeerJoin((id) => room.onPeerJoin?.(id));
  wire.onPeerLeave((id) => {
    for (const offer of offers.values())
      if (offer.target === id) offer.fail(new Error("상대가 떠남"));
    room.onPeerLeave?.(id);
  });
  return room;
}
