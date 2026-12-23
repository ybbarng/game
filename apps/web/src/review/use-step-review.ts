"use client";

import { useEffect, useRef, useState } from "react";

import type { GameKit } from "@/game/kit";
import { createJobWorker } from "@/lib/job-worker";

import type { AnyKit } from "./replay-table";
import { reviewStep, type StepReview, type StepReviewJob } from "./step-review";

/** 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
const reviews = createJobWorker<StepReviewJob, StepReview>(
  () => new Worker(new URL("./step-review-worker", import.meta.url)),
  { retryMs: 30_000 },
);

/** 걸음을 옮기고 이만큼 머물면 셈한다 */
const SETTLE_MS = 30;
/**
 * 앞 걸음에서 이 시간 안에 또 옮겼으면 지나치는 중으로 보고, 이만큼 머문 뒤에 셈한다. 화살표 키를 누르고 있으면 걸음이
 * 30~90ms마다 바뀐다. 그때마다 셈을 맡겼다 버리면 워커를 새로 띄우고 게임 코드를 다시 불러온다
 */
const PASSING_MS = 200;
/** 자리가 가장 많은 게임(마이티 7마) */
const MAX_SEATS = 7;

/**
 * 다시 보기에서 지금 걸음의 해설(모든 게임이 함께 쓴다). 고수의 셈이 무거워 워커에 맡기고, 셈하는 동안은 null이다.
 * 걸음을 옮기면 하던 셈을 버리므로 밀리지 않고, 앞 걸음의 답이 새 걸음에 뜨지 않는다.
 * 워커를 못 쓰거나 워커가 실패하면(새 배포 뒤 열어 둔 탭이 옛 파일을 못 받는 등) 화면 스레드에서 같은 셈을 하고,
 * 얼마 뒤 워커를 다시 써 본다.
 * `next`가 null이면 셈하지 않는다. `board`면 상황판에 보일 고수의 수도 고른다
 */
export function useStepReview<Rules, State, View, ActionT, Event, Extra>(
  gameKit: GameKit<Rules, State, View, ActionT, Event, Extra>,
  step: {
    state: State;
    next: { seat: number; action: unknown } | null;
    after: State | null;
    index: number;
  },
  name: (seat: number) => string,
  board = false,
): StepReview | null {
  const { state, next, after, index } = step;
  // 키트의 형은 게임마다 다르고 여기서는 넘기기만 한다
  const kit = gameKit as unknown as AnyKit;
  // 이름을 짓는 함수는 그릴 때마다 새로 만들어지므로 이름이 바뀌었는지로 본다
  const names = JSON.stringify(
    Array.from({ length: MAX_SEATS }, (_, seat) => name(seat)),
  );
  // 어느 걸음의 답인지 함께 둔다. 걸음을 옮긴 직후 한 번 그릴 동안 앞 걸음의 답이 새 걸음에 보이지 않게
  const [done, setDone] = useState<{
    state: State;
    next: unknown;
    review: StepReview;
  } | null>(null);
  // 다시 보기(상황판)를 닫으면 쓰던 워커를 끝낸다
  useEffect(() => () => reviews.close(), []);
  const movedAt = useRef(Number.NEGATIVE_INFINITY);
  useEffect(() => {
    const now = performance.now();
    const passing = now - movedAt.current < PASSING_MS;
    movedAt.current = now;
    if (!next) return;
    const job: StepReviewJob = {
      game: kit.id,
      state,
      next,
      after,
      index,
      names: JSON.parse(names) as string[],
      board,
    };
    const abort = new AbortController();
    const start = () =>
      reviews
        .run(job, async () => reviewStep(kit, job), abort.signal)
        .then(
          (review) => {
            if (!abort.signal.aborted) setDone({ state, next, review });
          },
          () => {
            // 걸음을 옮겨 버린 셈이다
          },
        );
    const timer = setTimeout(start, passing ? PASSING_MS : SETTLE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [kit, state, next, after, index, names, board]);
  return done && done.state === state && done.next === next
    ? done.review
    : null;
}
