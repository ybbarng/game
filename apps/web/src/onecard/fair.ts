import type { OnecardTableSpec } from "@game/fair-play";
import {
  type Action,
  createFairMatch,
  faceOf,
  type GameEvent,
  isActive,
  movesOf,
  type OnecardCard,
  type OnecardRules,
  type OnecardState,
  type OnecardView,
  pendingSeats,
  sortOnecards,
  step,
  viewOf,
  withRefill,
} from "@game/onecard-engine";

import { CLAIM_RULES } from "@/net/claim";

/** 한 걸음에 벌칙과 보상으로 먹을 수 있는 가장 많은 장 수. `presses`는 그 걸음에 판정할 한 사람의 외침 수 */
const penalties = (rules: OnecardRules, presses: number): number =>
  rules.catchPenalty +
  (rules.shoutReward ? rules.players - 1 : 0) +
  rules.falseShoutPenalty * presses;

/**
 * 다음 한 걸음으로 게임이 끝날 수 있나: 판에 남은 사람이 하나 이하가 되거나, 한 사람이 다 내면 끝나는 규칙에서 다 낼 수
 * 있다. `out`은 이미 빠진 자리, `last`는 마지막 한 장을 낼 수 있는 자리, `most`는 그 걸음에 들 수 있는 가장 많은 장 수(파산)
 */
function mayEnd(
  rules: OnecardRules,
  seats: readonly { out: boolean; last: boolean; most: number }[],
): boolean {
  const active = seats.filter((s) => !s.out);
  if (rules.endOnFirst && active.some((s) => s.last)) return true;
  const staying = active.filter(
    (s) => !s.last && !(rules.bankruptAt > 0 && s.most >= rules.bankruptAt),
  );
  return staying.length <= 1;
}

/**
 * 원카드 멘탈 포커(암호화방, docs/42 16절). 엔진 멘탈 포커 판(`createFairMatch`)을 fair-play
 * `OnecardHostTable`·`OnecardGuestSeat`에 잇는 연결 코드.
 * - 한 게임이 한 판이다(판 번호 1, `withPreset`은 쓸 일이 없다)
 * - 다시 섞기는 방장이 알린 버린 더미(공개)를 새 섞기 사슬로 섞고, 엔진에는 그 조각의 자리 표를 넣는다(`withRefill`)
 * - 이 걸음에 더미에서 먹은 카드마다 먹은 자리(`drawsOf`). 모두에게 펼치는 뽑기는 판을 만들 때(처음 카드 다시 펴기)뿐이다
 */
export const onecardFair: OnecardTableSpec<
  OnecardRules,
  OnecardState,
  OnecardView,
  Action,
  GameEvent
> = {
  kind: "onecard",
  handSizes: (rules) =>
    Array.from({ length: rules.players }, () => rules.handSize),
  createMatch: (rules, _seed, preset) => createFairMatch(rules, preset),
  step,
  viewOf,
  pendingSeats,
  roundOf: () => 1,
  withPreset: (state) => state,
  withRefill,
  reshufflesOf: (state) => state.reshuffles ?? 0,
  reshufflePool: (state) => state.pile.slice(0, -1),
  drawsOf: (events) =>
    events.flatMap((e) =>
      e.type === "drew"
        ? Array.from({ length: e.count }, () => e.seat as number | null)
        : [],
    ),
  revealsOf: (action) => (action.type === "play" ? [action.card] : []),
  endsNext: {
    // 화면은 먹을 일이 얼마나 남았는지, 모으는 중인 누름이 몇인지 보이지 않아 넉넉히 잡는다.
    view: (view) => {
      if (view.phase === "reshuffle") return view.rules.bankruptAt > 0;
      return (
        view.phase === "play" &&
        mayEnd(
          view.rules,
          view.handCounts.map((cards, seat) => ({
            out: view.finished.includes(seat) || view.bankrupt.includes(seat),
            last: view.turn === seat && cards === 1,
            most:
              cards +
              (view.turn === seat ? Math.max(view.attack, 1) : 0) +
              penalties(view.rules, 2 * CLAIM_RULES.maxPerSeat),
          })),
        )
      );
    },
    state: (state) =>
      state.phase !== "over" &&
      mayEnd(
        state.rules,
        state.hands.map((hand, seat) => {
          const mine = state.phase === "play" && state.turn === seat;
          const pressed = (state.racePending ?? []).filter(
            (p) => p.seat === seat,
          ).length;
          const queued = state.queue
            .filter((task) => task.seat === seat)
            .reduce((sum, task) => sum + task.left, 0);
          return {
            out: !isActive(state, seat),
            last:
              mine &&
              hand.length === 1 &&
              movesOf(faceOf(state), hand).some((a) => a.type === "play"),
            most:
              hand.length +
              queued +
              (mine ? Math.max(state.attack, 1) : 0) +
              penalties(state.rules, pressed + CLAIM_RULES.maxPerSeat),
          };
        }),
      ),
  },
  gameOver: (state) => state.phase === "over",
  reshuffling: (state) => state.phase === "reshuffle",
  isReshuffle: (action) => action.type === "reshuffle",
  refreshView: (view) => {
    const hand = sortOnecards(view.hand);
    const top = view.pile.at(-1) as OnecardCard;
    const mine = view.phase === "play" && view.turn === view.mySeat;
    return {
      ...view,
      hand,
      // 엔진은 결과 손패를 자리 표로 줄 세웠다. 진짜 카드로 다시 계산한 결과와 같게 다시 줄 세운다
      ...(view.result
        ? {
            result: {
              ...view.result,
              hands: view.result.hands.map((h) => h && sortOnecards(h)),
            },
          }
        : {}),
      moves: mine
        ? movesOf(
            {
              rules: view.rules,
              top,
              suit: view.suit,
              attack: view.attack,
            },
            hand,
          )
        : [],
    };
  },
};
