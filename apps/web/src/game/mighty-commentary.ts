import { analyzeElection, evaluatePlays, SEARCH_TUNING } from "@game/mighty-ai";
import {
  type Action,
  isPointCard,
  type MatchState,
  viewOf,
} from "@game/mighty-engine";

import { copula, ro, subj } from "@/lib/josa";
import { signed } from "@/lib/signed";
import { BEST_WORDS, verdictOf } from "@/review/commentary";
import { mean } from "@/review/mean";

import type { Commentary, Verdict } from "./kit";
import { shownMoney } from "./shown-money";
import { cardLabel, goalLabel, kirudaName } from "./terms";
import { MIGHTY_VERDICT_STEPS } from "./verdict-steps";

/** 해설에 쓰는 추측 판 수. 고수가 두는 것과 같다 */
const PLAY_WORLDS = 64;
const PLAN_WORLDS = 24;

function money(value: number): string {
  return `돈 ${signed(shownMoney(value), 0)}`;
}

function playLabel(action: Action): string {
  if (action.type !== "play") return "";
  return `${cardLabel(action.card)}${action.jokerCall ? " 조커콜" : ""}`;
}

function samePlay(a: Action, b: Action): boolean {
  return (
    a.type === "play" &&
    b.type === "play" &&
    a.card === b.card &&
    Boolean(a.jokerCall) === Boolean(b.jokerCall) &&
    (a.jokerSuit ?? null) === (b.jokerSuit ?? null)
  );
}

/** 마이티 다시 보기 걸음 해설: 공약은 출마·포기 비교, 카드 내기는 수마다 평균 돈 */
export function explainMighty(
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
  // 둘이 하면 점수 카드가 아니라 이긴 턴을 센다
  const { playerCount } = view.rules;
  const two = playerCount === 2;

  if (decision?.kind === "election") {
    const { goal, bidder } = view.election;
    situation.push(
      goal && bidder !== null
        ? `공약 단계 · 지금 최고 ${goalLabel(goal, playerCount)} (${name(bidder)})`
        : "공약 단계 · 아직 출마한 사람 없음",
    );
    // 둘이 하는 판에서는 출마·포기의 평균 돈을 말하지 않는다. 추측한 판으로 셈한 값이 실제 패로 끝까지 둔 것보다 크게 높다
    // (상대가 부른 뒤 출마는 엔진 돈으로 1.5쯤, 포기는 0.3쯤, docs/10 12절). 고수의 공약도 이 셈으로 정한다
    if (two) return { situation, verdict, reasons, expert: null };
    if (decision.canDealMiss || decision.bids.length === 0)
      return { situation, verdict, reasons };
    const a = analyzeElection(view, decision, PLAN_WORLDS, { seed });
    situation.push(
      `패 어림: ${ro(kirudaName(a.estimate.kiruda))} 약 ${a.estimate.estimate.toFixed(1)}장 · 지금 부를 수 있는 가장 낮은 공약 ${a.floor}장`,
    );
    const bid = action.type === "bid";
    if (a.hopeless) {
      reasons.push(
        `어림값이 가장 낮은 공약보다 ${SEARCH_TUNING.hopelessGap}장 넘게 모자라요. 마이티·조커·높은 기루다가 모자라 출마할 패가 아니에요.`,
      );
      verdict = bid ? "bad" : "good";
      expert = { type: "pass" };
    } else if (a.bid && !decision.canPass) {
      // 처음 부르는 사람이 포기할 수 없는 규칙: 견줄 포기가 없다
      reasons.push(
        `처음 부르는 사람이라 포기할 수 없어요. 남의 패를 ${a.bid.samples.length}가지로 추측해 둬 보면 출마(${goalLabel(a.bid.goal, playerCount)})는 평균 ${copula(money(mean(a.bid.samples)))}.`,
      );
      expert = { type: "bid", goal: a.bid.goal };
    } else if (a.bid) {
      const bidMean = mean(a.bid.samples);
      const stayMean = mean(a.stay);
      reasons.push(
        `남의 패를 ${a.stay.length}가지로 추측해 둬 보면 출마(${goalLabel(a.bid.goal, playerCount)})는 평균 ${money(bidMean)}, 포기는 평균 ${subj(money(stayMean))} 나와요.`,
      );
      const chosen = bid ? bidMean : stayMean;
      const other = bid ? stayMean : bidMean;
      reasons.push(
        chosen >= other
          ? `${bid ? "출마" : "포기"} 쪽이 나아요.`
          : `${bid ? "포기" : "출마"} 쪽이 평균 돈 ${shownMoney(other - chosen).toFixed(0)}만큼 나아요.`,
      );
      verdict = verdictOf(Math.max(0, other - chosen), MIGHTY_VERDICT_STEPS);
      // 낫다고 말한 쪽(같으면 고른 쪽)
      const bidBetter = bid ? chosen >= other : other > chosen;
      expert = bidBetter ? { type: "bid", goal: a.bid.goal } : { type: "pass" };
    }
    return { situation, verdict, reasons, ...withExpert(expert) };
  }

  if (decision?.kind === "play" && view.goal) {
    const trick = view.trick;
    situation.push(
      `${view.trickIndex + 1}턴 · 기루다 ${kirudaName(view.goal.kiruda)} · ${
        trick && trick.plays.length > 0
          ? `나온 카드 ${trick.plays.map((p) => `${cardLabel(p.card)}(${name(p.seat)})`).join(" ")}`
          : `${subj(name(next.seat))} 선`
      }`,
    );
    const values = evaluatePlays(view, { seed }, PLAY_WORLDS);
    if (values && values.length > 1) {
      const sorted = [...values].sort((x, y) => y.mean - x.mean);
      const best = sorted[0];
      const chosen = values.find((v) => samePlay(v.action, action));
      if (best && chosen) {
        expert = best.action;
        const loss = Math.max(0, best.mean - chosen.mean);
        verdict = verdictOf(loss, MIGHTY_VERDICT_STEPS);
        reasons.push(
          `남의 패를 ${PLAY_WORLDS}가지로 추측해 끝까지 둬 보면 이 수(${playLabel(action)})는 평균 ${copula(money(chosen.mean))}.`,
        );
        if (samePlay(best.action, action)) reasons.push(BEST_WORDS.played.move);
        else
          reasons.push(
            `${BEST_WORDS.other.move}${copula(playLabel(best.action))}(평균 ${money(best.mean)}).`,
          );
        reasons.push(
          `다른 후보: ${sorted
            .slice(0, 4)
            .filter((v) => !samePlay(v.action, action))
            .map((v) => `${playLabel(v.action)} ${money(v.mean)}`)
            .join(", ")}`,
        );
      }
    } else if (values?.length === 1) {
      reasons.push("낼 수 있는 카드가 하나뿐이에요.");
      expert = values[0]?.action;
    }
    const done = after?.round.tricks[state.round.tricks.length];
    if (done) {
      const points = done.plays.filter((p) => isPointCard(p.card)).length;
      const ruling =
        done.winner === after.round.declarer ||
        done.winner === after.round.friend;
      reasons.push(
        `이 턴은 ${subj(name(done.winner))} 먹었어요.${points > 0 && !two ? ` 점수 카드 ${points}장이 ${ruling ? "여당" : "야당"}으로 갔어요.` : ""}`,
      );
    }
    return { situation, verdict, reasons, ...withExpert(expert) };
  }

  return { situation, verdict, reasons };
}

/** 견준 수가 있을 때만 `expert`를 둔다(없는 걸음은 상황판이 고수를 따로 돌린다) */
function withExpert(expert: Action | undefined): { expert?: Action } {
  return expert === undefined ? {} : { expert };
}
