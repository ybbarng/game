// @vitest-environment jsdom
// 다시 보기에서 걸음을 옮길 때 해설 셈이 밀리거나 앞 걸음의 답이 뜨지 않는지 가짜 워커로 본다
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeWorker } from "@/lib/fake-worker-fixture";

import type { AnyKit } from "./replay-table";
import type { StepReviewJob } from "./step-review";

const comment = (text: string) => ({
  situation: [text],
  verdict: null,
  reasons: [],
});

const kitWith = (explain: (state: { n: number }) => unknown) =>
  ({
    id: "시험",
    review: { explain, describe: (action: unknown) => `수 ${action}` },
  }) as unknown as AnyKit;

/** 화면 스레드에서 셈하면 「여기서 n」이라고 답하는 키트 */
const KIT = kitWith(({ n }) => ({ ...comment(`여기서 ${n}`), expert: n * 10 }));

const STEPS = [0, 1, 2, 3, 4, 5].map((n) => ({
  state: { n },
  next: { seat: 0, action: n },
  after: null,
  index: n,
}));

/** 모듈이 워커를 하나만 두므로 시험마다 새로 불러온다 */
async function open(first = 0, kit = KIT, board = false) {
  vi.resetModules();
  const { useStepReview } = await import("./use-step-review");
  const hook = renderHook(
    ({ at }: { at: number }) =>
      useStepReview(
        kit,
        STEPS[at] as (typeof STEPS)[number],
        // 이름 함수는 그릴 때마다 새로 온다
        (s) => `${s}번`,
        board,
      ),
    { initialProps: { at: first } },
  );
  return {
    go: (at: number) => hook.rerender({ at }),
    review: () => hook.result.current,
    shown: () => hook.result.current?.commentary?.situation[0] ?? null,
    close: hook.unmount,
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** 어떤 걸음이든 셈을 맡길 만큼 머문다 */
const settle = () => wait(200);
const working = () => FakeWorker.all.filter((w) => !w.ended);
/** 워커마다 맡은 걸음 */
const asked = (workers = FakeWorker.all) =>
  workers.map((w) => w.jobs.map((j) => (j as unknown as StepReviewJob).index));
const answer = (worker: FakeWorker | undefined, at: number, text: string) =>
  act(async () => worker?.reply(at, { commentary: comment(text) }));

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
    await answer(FakeWorker.all[0], 0, "첫 걸음");
    expect(view.shown()).toBe("첫 걸음");
  });

  it("같은 걸음을 다시 그려도 다시 셈하지 않는다", async () => {
    const view = await open();
    await settle();
    view.go(0);
    await settle();
    expect(asked()).toEqual([[0]]);
  });

  it("셈하는 중에 걸음을 옮기면 앞 셈을 끝내고 새 걸음만 셈한다", async () => {
    const view = await open();
    await settle();
    view.go(1);
    await settle();
    expect(FakeWorker.all[0]?.ended).toBe(true);
    expect(asked(working())).toEqual([[1]]);
  });

  it("앞 걸음의 늦은 답은 새 걸음에 뜨지 않는다", async () => {
    const view = await open();
    await settle();
    view.go(1);
    await settle();
    await answer(FakeWorker.all[0], 0, "첫 걸음");
    expect(view.shown()).toBeNull();
    await answer(working()[0], 0, "둘째 걸음");
    expect(view.shown()).toBe("둘째 걸음");
  });

  it("해설이 뜬 뒤 걸음을 옮기면 앞 해설은 바로 사라진다", async () => {
    const view = await open();
    await settle();
    await answer(FakeWorker.all[0], 0, "첫 걸음");
    view.go(1);
    expect(view.shown()).toBeNull();
  });

  it("한 걸음만 옮기면 30ms 뒤에 셈한다", async () => {
    const view = await open();
    await settle();
    await answer(FakeWorker.all[0], 0, "첫 걸음");
    view.go(1);
    await wait(30);
    expect(asked()).toEqual([[0, 1]]);
  });

  for (const gap of [40, 90])
    it(`키를 누르고 있어 ${gap}ms마다 지나치는 걸음은 셈하지 않고, 멈춘 걸음만 셈한다`, async () => {
      const view = await open();
      for (const at of [1, 2, 3, 4, 5]) {
        await wait(gap);
        view.go(at);
      }
      await settle();
      // 처음 걸음은 옮기기 전에 이미 맡겼다
      expect(asked()).toEqual([[0], [5]]);
    });

  it("화면을 닫으면 하던 셈과 워커를 끝낸다", async () => {
    const view = await open();
    await settle();
    view.close();
    expect(working()).toEqual([]);
  });

  it("셈을 마친 뒤 화면을 닫아도 워커를 끝낸다", async () => {
    const view = await open();
    await settle();
    await answer(FakeWorker.all[0], 0, "첫 걸음");
    view.close();
    expect(working()).toEqual([]);
  });

  it("워커가 오류로 답하면 화면 스레드에서 셈한다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const view = await open(2);
    await settle();
    await act(async () => FakeWorker.all[0]?.reply(0, { error: "404" }));
    expect(view.shown()).toBe("여기서 2");
  });

  it("셈하는 중에 워커가 죽으면 화면 스레드에서 셈한다", async () => {
    const view = await open(2);
    await settle();
    await act(async () => FakeWorker.all[0]?.crash());
    expect(view.shown()).toBe("여기서 2");
  });

  it("워커가 실패한 뒤에는 걸음마다 다시 부르지 않고, 30초 뒤에 다시 써 본다", async () => {
    const view = await open();
    await settle();
    await act(async () => FakeWorker.all[0]?.crash());
    view.go(1);
    await settle();
    expect(view.shown()).toBe("여기서 1");
    expect(asked()).toEqual([[0]]);
    await wait(30_000);
    view.go(2);
    await settle();
    expect(asked()).toEqual([[0], [2]]);
  });

  describe("워커가 없는 기기", () => {
    beforeEach(() => {
      vi.stubGlobal("Worker", undefined);
    });

    it("화면 스레드에서 셈한다", async () => {
      const view = await open(2);
      await settle();
      expect(view.review()).toEqual({
        commentary: { ...comment("여기서 2"), expert: 20 },
      });
    });

    it("상황판에는 고수의 수도 함께 준다", async () => {
      const view = await open(2, KIT, true);
      await settle();
      expect(view.review()?.expert).toBe("수 20");
    });

    it("해설을 셈하지 못하면 셈하는 중으로 두지 않고 해설이 없다고 알린다", async () => {
      const broken = kitWith(() => {
        throw new Error("해설 오류");
      });
      const view = await open(0, broken);
      await settle();
      expect(view.review()).toEqual({ commentary: null });
    });
  });
});
