import { evaluateHeartsPlays } from "@game/hearts-ai";
import {
  type Action,
  type MatchState,
  pointsOf,
  viewOf,
} from "@game/hearts-engine";

import type { Commentary, Verdict } from "@/game/kit";
import { cardLabel } from "@/game/terms";
import { copula, ro, subj, topic } from "@/lib/josa";
import { BEST_WORDS, signed, verdictOf } from "@/review/commentary";

import { directionLabel } from "./terms";

/** 해설에 쓰는 추측 판 수. 고수가 두는 것과 같다 */
const PLAY_WORLDS = 30;
/** 점수 손해로 평가하는 경계(다른 사람 평균 − 내 점수): 좋은·괜찮은·아쉬운 수 */
const STEPS = [0.5, 1.5, 4] as const;

/** 하트 다시 보기 걸음 해설: 카드 내기는 카드마다 평균 점수 차이 */
export function explainHearts(
  state: MatchState,
  next: { seat: number; action: unknown },
  after: MatchState | null,
  seed: number,
  name: (seat: number) => string,
): Commentary {
  const view = viewOf(state, next.seat);
  const action = next.action as Action;
  const decision = view.decision;
  const situation: string[] = [];
  const reasons: string[] = [];
  let verdict: Verdict | null = null;
  let expert: Action | undefined;

  if (decision?.kind === "pass") {
    situation.push(
      `넘기기 단계 · ${ro(directionLabel(view.direction))} ${decision.count}장`,
    );
    reasons.push(
      "넘길 카드는 ♠Q·♠A·♠K와 높은 하트처럼 먹기 쉬운 카드가 먼저예요. 낮은 스페이드가 많으면 ♠Q를 쥐고 버틸 수도 있어요.",
    );
    return { situation, verdict, reasons };
  }

  if (decision?.kind === "play" && action.type === "play") {
    const trick = view.trick;
    situation.push(
      `${view.trickIndex + 1}/13턴 · 하트 ${view.heartsBroken ? "깨짐" : "안 깨짐"} · ${
        trick && trick.plays.length > 0
          ? `나온 카드 ${trick.plays.map((p) => `${cardLabel(p.card)}(${name(p.seat)})`).join(" ")}`
          : `${subj(name(next.seat))} 선`
      }`,
    );
    const values = evaluateHeartsPlays(view, { seed }, PLAY_WORLDS);
    if (values && values.length > 1) {
      const sorted = [...values].sort((x, y) => y.mean - x.mean);
      const best = sorted[0];
      const chosen = values.find((v) => v.card === action.card);
      if (best && chosen) {
        expert = { type: "play", card: best.card };
        verdict = verdictOf(Math.max(0, best.mean - chosen.mean), STEPS);
        reasons.push(
          `남의 패를 ${PLAY_WORLDS}가지로 추측해 끝까지 둬 보면 ${topic(cardLabel(action.card))} 평균 ${signed(chosen.mean)}점이에요(다른 사람 평균보다 덜 먹은 점수).`,
        );
        if (best.card === action.card) reasons.push(BEST_WORDS.played.card);
        else
          reasons.push(
            `${BEST_WORDS.other.card}${copula(cardLabel(best.card))}(평균 ${signed(best.mean)}점).`,
          );
        reasons.push(
          `다른 후보: ${sorted
            .slice(0, 4)
            .filter((v) => v.card !== action.card)
            .map((v) => `${cardLabel(v.card)} ${signed(v.mean)}`)
            .join(", ")}`,
        );
      }
    } else if (values?.length === 1) {
      reasons.push("낼 수 있는 카드가 하나뿐이에요.");
      const only = values[0];
      if (only) expert = { type: "play", card: only.card };
    }
    const done = after?.round.tricks[state.round.tricks.length];
    if (done) {
      const points = pointsOf(
        done.plays.map((p) => p.card),
        state.rules,
      );
      reasons.push(
        `이 턴은 ${subj(name(done.winner))} 먹었어요${points > 0 ? `(${points}점)` : ""}.`,
      );
    }
  }
  // 견준 카드가 있을 때만 둔다(없는 걸음은 상황판이 고수를 따로 돌린다)
  return expert === undefined
    ? { situation, verdict, reasons }
    : { situation, verdict, reasons, expert };
}
