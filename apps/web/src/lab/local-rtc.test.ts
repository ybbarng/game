import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { joinLocalRtc } from "./local-rtc";

type Wire = { kind: string; from: string; to?: string; sdp?: string };

/** 답을 적용할 때 실패할 횟수 */
let failing = 0;
let peers: FakePeer[] = [];
let sent: Wire[] = [];
let bus: { onmessage?: (event: { data: Wire }) => Promise<void> };

class FakePeer {
  iceGatheringState = "complete";
  connectionState = "new";
  closed = false;
  localDescription: { type: string; sdp: string } | null = null;
  constructor() {
    peers.push(this);
  }
  createDataChannel() {
    return { readyState: "connecting" };
  }
  addEventListener() {}
  async createOffer() {
    return { type: "offer", sdp: "내 제안" };
  }
  async createAnswer() {
    return { type: "answer", sdp: "내 답" };
  }
  async setRemoteDescription() {}
  async setLocalDescription(description: { type: string; sdp: string }) {
    if (description.type === "answer" && failing > 0) {
      failing--;
      throw new Error("답을 적용하지 못했다");
    }
    this.localDescription = description;
  }
  close() {
    this.closed = true;
  }
}

beforeEach(() => {
  failing = 0;
  peers = [];
  sent = [];
  vi.stubGlobal("RTCPeerConnection", FakePeer);
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      onmessage?: (event: { data: Wire }) => Promise<void>;
      constructor() {
        bus = this;
      }
      postMessage(wire: Wire) {
        if (wire.kind !== "hello") sent.push(wire);
      }
      close() {}
    },
  );
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
});
afterEach(() => vi.unstubAllGlobals());

const receive = (wire: Wire) => bus.onmessage?.({ data: wire });

it("답을 만들다 실패하면 그 연결을 버리고, 다시 온 제안에 새 연결로 답한다", async () => {
  const { selfId } = joinLocalRtc("room");
  const offer = { kind: "offer", from: "a", to: selfId, sdp: "제안" };
  failing = 1;
  await receive(offer);
  expect(sent).toEqual([{ kind: "again", from: selfId, to: "a" }]);
  expect(peers.map(({ closed }) => closed)).toEqual([true]);

  await receive(offer);
  expect(sent.at(-1)).toEqual({
    kind: "answer",
    from: selfId,
    to: "a",
    sdp: "내 답",
  });
  expect(peers.map(({ closed }) => closed)).toEqual([true, false]);
});

it("다시 열어 달라는 말을 들으면 앞 연결을 닫고 새로 제안한다", async () => {
  const { selfId } = joinLocalRtc("room");
  // 아이디가 작은 쪽이 연다
  const larger = `~${selfId}`;
  await receive({ kind: "hello", from: larger });
  await receive({ kind: "again", from: larger, to: selfId });
  expect(sent.map(({ kind, to }) => ({ kind, to }))).toEqual([
    { kind: "offer", to: larger },
    { kind: "offer", to: larger },
  ]);
  expect(peers.map(({ closed }) => closed)).toEqual([true, false]);
});

it("세 번 실패하면 더 부탁하지 않고 오류를 낸다", async () => {
  const { selfId } = joinLocalRtc("room");
  const offer = { kind: "offer", from: "a", to: selfId, sdp: "제안" };
  failing = 3;
  await receive(offer);
  await receive(offer);
  await expect(receive(offer)).rejects.toThrow("답을 적용하지 못했다");
  expect(sent.map(({ kind }) => kind)).toEqual(["again", "again"]);
});
