import { moonHopeful, planHeartsPlay } from "@game/hearts-ai";
import {
  type Action,
  type MatchState,
  type PlayerView,
  pointsOf,
  viewOf,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";

import type { Commentary, Verdict } from "@/game/kit";
import { cardLabel } from "@/game/terms";
import { copula, ro, subj, topic } from "@/lib/josa";
import { BEST_WORDS, signed, verdictOf } from "@/review/commentary";

import { directionLabel } from "./terms";

/** 해설에 쓰는 추측 판 수. 고수가 두는 것과 같다 */
const PLAY_WORLDS = 30;
/**
 * 문 슛을 노려 볼 만한 패의 추측 판 수. 문 슛은 되고 안 되고의 점수 차가 커서 30가지로는 평균이 많이 흔들린다
 * (고수의 388수에서 480가지로 낸 평가와 두 단계 이상 어긋난 수: 60가지 5.7%, 120가지 4.1%)
 */
const MOON_WORLDS = 120;
/** 점수 손해로 평가하는 경계(다른 사람 평균 − 내 점수): 좋은·괜찮은·아쉬운 수 */
const STEPS = [0.5, 1.5, 4] as const;

interface CardValue {
  card: Card;
  /** 다른 사람 평균 점수 − 내 점수 */
  mean: number;
  /** 문 슛을 노릴 때의 평균인가(아니면 평소처럼 둘 때) */
  moon: boolean;
}

/**
 * 낼 수 있는 카드마다의 평균. 고수처럼 문 슛도 셈한다: 문 슛을 노리는 쪽이 확실히 나으면(고수가 노리는 기준
 * `moonCard`) 카드마다 문 슛을 노릴 때와 평소처럼 둘 때 가운데 나은 쪽을 쓰고, 아니면 평소처럼 둘 때만 쓴다.
 * 남이 노리는 것 같으면(`threat`) 그 사람이 문 슛을 노린다고 보고 둔다
 */
function cardValues(
  view: PlayerView,
  seed: number,
): {
  values: CardValue[];
  worlds: number;
  threat: number | null;
} | null {
  const worlds = moonHopeful(view) ? MOON_WORLDS : PLAY_WORLDS;
  const plan = planHeartsPlay(
    view,
    { seed },
    {
      budget: {
        worlds,
        minWorlds: worlds,
        timeLimitMs: Number.POSITIVE_INFINITY,
        now: () => 0,
      },
      moon: true,
      // 문 슛이 없는 규칙이면 막을 것도 없다
      block: view.rules.moon !== "off",
    },
  );
  if (!plan) return null;
  const aim = plan.moonCard === null ? null : plan.moon;
  const values = plan.values.map(({ card, mean }, i) => {
    const moon = aim?.[i]?.mean ?? Number.NEGATIVE_INFINITY;
    return { card, mean: Math.max(mean, moon), moon: moon > mean };
  });
  return { values, worlds, threat: plan.threat };
}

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
    const only = decision.cards.length === 1 ? decision.cards[0] : undefined;
    // 견줄 카드가 없으면 셈하지 않는다(첫 턴의 ♣2 등)
    const found = only ? null : cardValues(view, seed);
    if (only) {
      reasons.push("낼 수 있는 카드가 하나뿐이에요.");
      expert = { type: "play", card: only };
    } else if (found) {
      const { values } = found;
      const sorted = [...values].sort((x, y) => y.mean - x.mean);
      const best = sorted[0];
      const chosen = values.find((v) => v.card === action.card);
      if (best && chosen) {
        expert = { type: "play", card: best.card };
        verdict = verdictOf(Math.max(0, best.mean - chosen.mean), STEPS);
        const average = (v: CardValue) =>
          `${v.moon ? "문 슛을 노리면 " : ""}평균 ${signed(v.mean)}점`;
        if (values.some((v) => v.moon))
          reasons.push(
            "문 슛을 노려 볼 만한 패예요. 그래서 카드마다 문 슛을 노릴 때와 평소처럼 둘 때를 모두 셈해 나은 쪽을 썼어요.",
          );
        if (found.threat !== null) {
          // 지금 턴에 깔린 하트는 아직 아무도 먹지 않았다
          const rival = name(found.threat);
          reasons.push(
            `지금까지 하트나 ♠Q를 먹은 사람은 ${rival}뿐이에요. 그래서 ${subj(rival)} 문 슛을 노린다고 보고 셈했어요.`,
          );
        }
        // 문 슛을 하면 26점을 먹고도 0점을 받으므로 「먹은 점수」가 아니라 「받은 점수」다
        reasons.push(
          `남의 패를 ${found.worlds}가지로 추측해 끝까지 둬 보면 ${topic(cardLabel(action.card))} ${copula(average(chosen))}(다른 사람 평균보다 덜 받은 점수).`,
        );
        if (best.card === action.card) reasons.push(BEST_WORDS.played.card);
        else
          reasons.push(
            `${BEST_WORDS.other.card}${copula(cardLabel(best.card))}(${average(best)}).`,
          );
        reasons.push(
          `다른 후보: ${sorted
            .slice(0, 4)
            .filter((v) => v.card !== action.card)
            .map(
              (v) =>
                `${cardLabel(v.card)} ${signed(v.mean)}${v.moon ? "(문 슛을 노릴 때)" : ""}`,
            )
            .join(", ")}`,
        );
      }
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
