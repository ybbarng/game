// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeWorker } from "./fake-worker-fixture";
import {
  createJobWorker,
  type JobWorkerOptions,
  serveJobs,
} from "./job-worker";

interface Result {
  by: string;
}

/** 화면 스레드에서 셈하면 「화면」이라고 답하는 일 */
function open(options?: JobWorkerOptions) {
  const jobs = createJobWorker<{ n: number }, Result>(
    () => new FakeWorker() as unknown as Worker,
    options,
  );
  const ask = (signal?: AbortSignal) =>
    jobs.run({ n: 1 }, async () => ({ by: "화면" }), signal);
  return { ask, close: jobs.close };
}

const latest = () => FakeWorker.all.at(-1) as FakeWorker;

beforeEach(() => {
  FakeWorker.all = [];
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("워커에 일 맡기기(createJobWorker)", () => {
  it("버린 워커의 오류가 늦게 와도 지금 워커를 계속 쓴다", async () => {
    const { ask } = open();
    const stop = new AbortController();
    const dropped = ask(stop.signal);
    stop.abort();
    await expect(dropped).rejects.toThrow("계산을 버렸다");
    const answer = ask();
    FakeWorker.all[0]?.crash();
    latest().reply(0, { by: "워커" });
    expect(await answer).toEqual({ by: "워커" });
  });

  it("다시 써 보기를 정하지 않으면 한 번 죽은 워커는 다시 만들지 않는다", async () => {
    const { ask } = open();
    const first = ask();
    latest().crash();
    expect(await first).toEqual({ by: "화면" });
    vi.advanceTimersByTime(3_600_000);
    expect(await ask()).toEqual({ by: "화면" });
    expect(FakeWorker.all).toHaveLength(1);
  });

  it("다시 써 보기를 정하지 않으면 워커가 답한 오류를 그대로 준다", async () => {
    const { ask } = open();
    const answer = ask();
    latest().reply(0, { error: "모르는 게임" });
    await expect(answer).rejects.toThrow("모르는 게임");
  });

  it("다시 써 보기를 정하면 쉬는 동안은 화면에서 셈하고, 쉰 뒤 워커를 다시 쓴다", async () => {
    const { ask } = open({ retryMs: 1000 });
    const first = ask();
    latest().crash();
    await first;
    vi.advanceTimersByTime(999);
    expect(await ask()).toEqual({ by: "화면" });
    expect(FakeWorker.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    const answer = ask();
    latest().reply(0, { by: "워커" });
    expect(await answer).toEqual({ by: "워커" });
  });

  it("이어서 실패하면 두 배로 쉬고, 한 번 답하면 처음으로 돌아간다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ask } = open({ retryMs: 1000 });
    /** 새 워커가 뜰 때까지 쉰 시간을 재고, 뜬 워커는 `end`대로 끝낸다 */
    const rest = async (end: (worker: FakeWorker) => void) => {
      const count = FakeWorker.all.length;
      for (let ms = 0; ; ms += 500) {
        const answer = ask();
        if (FakeWorker.all.length > count) {
          end(latest());
          await answer;
          return ms;
        }
        await answer;
        vi.advanceTimersByTime(500);
      }
    };
    const fail = (worker: FakeWorker) => worker.reply(0, { error: "404" });
    expect(await rest(fail)).toBe(0);
    expect(await rest(fail)).toBe(1000);
    expect(await rest((worker) => worker.reply(0, { by: "워커" }))).toBe(2000);
    const again = ask();
    latest().reply(1, { error: "404" });
    await again;
    expect(await rest(fail)).toBe(1000);
  });

  it("close는 노는 워커만 끝낸다", async () => {
    const { ask, close } = open();
    const answer = ask();
    close();
    expect(latest().ended).toBe(false);
    latest().reply(0, { by: "워커" });
    await answer;
    close();
    expect(latest().ended).toBe(true);
  });
});

describe("워커 쪽(serveJobs)", () => {
  it("답을 보낼 수 없으면 오류로 답한다", async () => {
    const sent: unknown[] = [];
    const scope = {
      onmessage: async (_: { data: unknown }) => {},
      // 실제 postMessage처럼 복사할 수 없는 값이면 던진다
      postMessage: (reply: unknown) => sent.push(structuredClone(reply)),
    };
    vi.stubGlobal("self", scope);
    serveJobs(async () => ({ by: () => "함수는 복사할 수 없다" }));
    await scope.onmessage({ data: { id: 7, n: 1 } });
    expect(sent).toEqual([
      { id: 7, error: expect.stringContaining("DataCloneError") },
    ]);
  });
});
