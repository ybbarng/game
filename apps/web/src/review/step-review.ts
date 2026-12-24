import type { Commentary } from "@/game/kit";

import { boardExpert, stepSeed } from "./expert-move";
import type { AnyKit } from "./replay-table";

/** 다시 보기 한 걸음의 해설을 셈할 거리. 워커로 넘기므로 모두 복사할 수 있는 값이다 */
export interface StepReviewJob {
  /** 게임 키트 id */
  game: string;
  state: unknown;
  /** 이 걸음에 둔 수 */
  next: { seat: number; action: unknown };
  /** 그 수를 둔 뒤 상태(마지막 걸음이면 null) */
  after: unknown;
  index: number;
  /** 자리마다 부를 이름 */
  names: readonly string[];
  /** 상황판 「고수라면:」 줄에 보일 수도 고르는가 */
  board: boolean;
}

export interface StepReview {
  /** 셈하지 못했으면 null */
  commentary: Commentary | null;
  /** 「고수라면:」 줄의 글. 고를 수 없거나 고르지 않았으면 없다 */
  expert?: string;
}

/**
 * 한 걸음의 해설과 고수의 수. 워커(`step-review-worker.ts`)와 화면 스레드가 같은 함수를 쓰고 난수도 걸음 번호로
 * 정하므로, 어디서 몇 번을 셈해도 같은 답이다
 */
export function reviewStep(kit: AnyKit, job: StepReviewJob): StepReview {
  const { state, next, after, index, names } = job;
  let commentary: Commentary | null = null;
  try {
    commentary = kit.review.explain(
      state,
      next,
      after,
      stepSeed(index),
      (seat) => names[seat] ?? "",
    );
  } catch {
    commentary = null;
  }
  // 대국을 돌리는 기기가 넣은 행동(원카드 시간 끝·다시 섞기·외침 등)은 고수와 견주지 않는다
  if (!job.board || kit.hostAction?.(next.action)) return { commentary };
  try {
    const move = boardExpert(kit, state, next, commentary, index);
    if (move !== null)
      return { commentary, expert: kit.review.describe(move, state) };
  } catch {
    // 고수의 수를 고르지 못하면 그 줄만 뺀다
  }
  return { commentary };
}
