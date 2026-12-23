// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { SEND_STALL_MS, SendQueue } from "./send-queue";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 보내기를 시험이 끝내거나 실패시키는 줄. `sent`는 보내기 시작한 차례 */
function setup() {
  const clock = new ManualClock();
  const sent: string[] = [];
  const sending = new Map<
    string,
    { done: () => void; fail: () => void; progress: () => void }
  >();
  const queue = new SendQueue({
    clock,
    deliver: (data, peerId, { onProgress }) => {
      const key = `${peerId}:${data}`;
      sent.push(key);
      return new Promise((resolve, reject) => {
        sending.set(key, {
          done: resolve,
          fail: () => reject(new Error("보내지 못함")),
          progress: onProgress,
        });
      });
    },
  });
  const at = (key: string) => {
    const found = sending.get(key);
    if (!found) throw new Error(`${key}를 보내지 않았다`);
    return found;
  };
  return { clock, sent, queue, at };
}

describe("상대마다 줄을 세운다", () => {
  it("앞 것을 다 보낸 뒤에 다음 것을 보낸다", async () => {
    const { queue, sent, at } = setup();
    queue.push("a", "room", "1");
    queue.push("a", "room", "2");
    await flush();
    expect(sent).toEqual(["a:1"]);
    at("a:1").done();
    await flush();
    expect(sent).toEqual(["a:1", "a:2"]);
  });

  it("줄이 비어 있으면 부른 그 자리에서 보낸다", () => {
    const { queue, sent } = setup();
    queue.push("a", "room", "1");
    expect(sent).toEqual(["a:1"]);
  });

  it("한 상대에게 보내는 것이 끝나지 않아도 다른 상대에게는 보낸다", async () => {
    const { queue, sent, at } = setup();
    queue.push("느림", "room", "1");
    queue.push("빠름", "room", "1");
    queue.push("빠름", "room", "2");
    at("빠름:1").done();
    await flush();
    expect(sent).toEqual(["느림:1", "빠름:1", "빠름:2"]);
  });
});

describe("줄이 막히지 않는다", () => {
  it("앞 것을 보내지 못하면 다음 것을 보낸다", async () => {
    const { queue, sent, at } = setup();
    queue.push("a", "room", "1");
    queue.push("a", "room", "2");
    at("a:1").fail();
    await flush();
    expect(sent).toEqual(["a:1", "a:2"]);
  });

  it("보내던 것이 오래 나아가지 않으면 포기하고 다음 것을 보낸다. 나아가고 있으면 기다린다", async () => {
    const { clock, queue, sent, at } = setup();
    queue.push("a", "room", "1");
    queue.push("a", "room", "2");
    clock.advance(SEND_STALL_MS - 1);
    at("a:1").progress();
    clock.advance(SEND_STALL_MS - 1);
    await flush();
    expect(sent).toEqual(["a:1"]);
    clock.advance(1);
    await flush();
    expect(sent).toEqual(["a:1", "a:2"]);
  });

  it("떠난 상대에게 남은 것은 버리고, 다시 온 상대에게는 앞의 보내기를 기다리지 않고 보낸다", async () => {
    const { queue, sent } = setup();
    queue.push("a", "room", "1");
    queue.push("a", "room", "2");
    queue.drop("a");
    queue.push("a", "room", "3");
    await flush();
    expect(sent).toEqual(["a:1", "a:3"]);
  });
});
