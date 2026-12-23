// @vitest-environment jsdom
// 다시 보기에서 걸음을 옮길 때 해설 셈이 밀리거나 앞 걸음의 답이 뜨지 않는지 가짜 워커로 본다
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AnyKit } from "./replay-table";
import type { StepReviewJob } from "./step-review";

/** 부르는 대로 받아 두고, 답은 시험이 정한 때에 보낸다 */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  jobs: (StepReviewJob & { id: number })[] = [];
  ended = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(job: StepReviewJob & { id: number }) {
    this.jobs.push(job);
  }
  terminate() {
    this.ended = true;
  }
}

const comment = (text: string) => ({
  situation: [text],
  verdict: null,
  reasons: [],
});

/** 화면 스레드에서 셈하면 「여기서 n」이라고 답하는 키트 */
const kit = {
  id: "시험",
  review: {
    explain: (state: { n: number }) => comment(`여기서 ${state.n}`),
  },
} as unknown as AnyKit;

const STEPS = [0, 1, 2, 3].map((n) => ({
  state: { n },
  next: { seat: 0, action: n },
  after: null,
  index: n,
}));

/** 모듈이 워커를 하나만 두므로 시험마다 새로 불러온다 */
async function open(first = 0) {
  vi.resetModules();
  const { useStepReview } = await import("./use-step-review");
  const hook = renderHook(
    ({ at }: { at: number }) =>
      // 이름 함수는 그릴 때마다 새로 온다
      useStepReview(kit, STEPS[at] as (typeof STEPS)[number], (s) => `${s}번`),
    { initialProps: { at: first } },
  );
  return {
    go: (at: number) => hook.rerender({ at }),
    shown: () => hook.result.current?.commentary?.situation[0] ?? null,
    close: hook.unmount,
  };
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(30));
const working = () => FakeWorker.all.filter((w) => !w.ended);
const answer = (worker: FakeWorker, at: number, text: string) =>
  act(async () => {
    worker.onmessage?.({
      data: { id: worker.jobs[at]?.id, commentary: comment(text) },
    });
  });

describe("다시 보기 해설 셈(useStepReview)", () => {
  beforeEach(() => {
    FakeWorker.all = [];
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("셈하는 동안은 비어 있고 워커의 답이 오면 보인다", async () => {
    const view = await open();
    await settle();
    expect(view.shown()).toBeNull();
    await answer(FakeWorker.all[0] as FakeWorker, 0, "첫 걸음");
    expect(view.shown()).toBe("첫 걸음");
  });

  it("같은 걸음을 다시 그려도 다시 셈하지 않는다", async () => {
    const view = await open();
    await settle();
    view.go(0);
    await settle();
    expect(FakeWorker.all.flatMap((w) => w.jobs)).toHaveLength(1);
  });

  it("셈하는 중에 걸음을 옮기면 앞 셈을 끝내고 새 걸음만 셈한다", async () => {
    const view = await open();
    await settle();
    view.go(1);
    await settle();
    expect(FakeWorker.all[0]?.ended).toBe(true);
    expect(working().flatMap((w) => w.jobs.map((j) => j.index))).toEqual([1]);
  });

  it("앞 걸음의 늦은 답은 새 걸음에 뜨지 않는다", async () => {
    const view = await open();
    await settle();
    view.go(1);
    await settle();
    await answer(FakeWorker.all[0] as FakeWorker, 0, "첫 걸음");
    expect(view.shown()).toBeNull();
    await answer(working()[0] as FakeWorker, 0, "둘째 걸음");
    expect(view.shown()).toBe("둘째 걸음");
  });

  it("해설이 뜬 뒤 걸음을 옮기면 앞 해설은 바로 사라진다", async () => {
    const view = await open();
    await settle();
    await answer(FakeWorker.all[0] as FakeWorker, 0, "첫 걸음");
    view.go(1);
    expect(view.shown()).toBeNull();
  });

  it("빨리 지나친 걸음은 셈하지 않는다", async () => {
    const view = await open();
    view.go(1);
    view.go(2);
    view.go(3);
    await settle();
    expect(FakeWorker.all.flatMap((w) => w.jobs.map((j) => j.index))).toEqual([
      3,
    ]);
  });

  it("화면을 닫으면 하던 셈을 끝낸다", async () => {
    const view = await open();
    await settle();
    view.close();
    expect(working()).toEqual([]);
  });

  it("워커가 오류로 답하면 화면 스레드에서 셈한다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const view = await open(2);
    await settle();
    const worker = FakeWorker.all[0] as FakeWorker;
    await act(async () => {
      worker.onmessage?.({ data: { id: worker.jobs[0]?.id, error: "404" } });
    });
    expect(view.shown()).toBe("여기서 2");
  });

  it("셈하는 중에 워커가 죽으면 화면 스레드에서 셈한다", async () => {
    const view = await open(2);
    await settle();
    await act(async () => {
      FakeWorker.all[0]?.onerror?.({ preventDefault: () => {} });
    });
    expect(view.shown()).toBe("여기서 2");
  });

  it("워커가 없는 기기에서는 화면 스레드에서 셈한다", async () => {
    vi.stubGlobal("Worker", undefined);
    const view = await open(2);
    await settle();
    expect(view.shown()).toBe("여기서 2");
  });
});
