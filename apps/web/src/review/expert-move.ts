import type { Commentary } from "@/game/kit";

import type { AnyKit } from "./replay-table";

/**
 * 다시 보기 걸음 번호에서 그 걸음의 고수 계산 씨앗을 정한다. 해설(`review.explain`의 `seed`)과
 * 해설이 수를 말하지 않는 걸음의 상황판 고수(`boardExpert`)가 함께 쓴다
 */
export function stepSeed(index: number): number {
  return index;
}

/**
 * 상황판 「고수라면:」 줄에 보일 수(행동). 해설이 권한 수(`commentary.expert`)가 있으면 그것을 그대로 쓴다.
 * 같은 걸음에 고수 컴퓨터를 따로 돌리면 같은 씨앗이어도 해설과 다른 카드가 나올 수 있다. 해설은 수마다 평균을
 * 셈해 가장 좋은 수를 말하지만, 컴퓨터는 정석 수를 먼저 뽑느라 난수를 먼저 쓰고 비슷한 수 가운데서는 정석을
 * 따르거나 가끔 다른 수를 고른다. 해설이 권한 수가 없는 걸음(교환·프렌드, 원카드 등)만 실력 단계 2 컴퓨터를
 * 같은 씨앗으로 돌린다. 고를 수 없으면 null
 */
export function boardExpert(
  kit: AnyKit,
  state: unknown,
  next: { seat: number; action: unknown },
  commentary: Commentary | null,
  index: number,
): unknown {
  if (commentary?.expert !== undefined) return commentary.expert;
  const bot = kit.botFor?.(2);
  if (!bot) return null;
  const view = kit.viewOf(state, next.seat) as { decision: unknown };
  if (!view.decision) return null;
  return bot.decide(view, { seed: stepSeed(index) });
}
