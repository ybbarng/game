import { realHeartsAction } from "@game/fair-play";
import {
  type Action,
  createMatch,
  decodeHeartsRules,
  encodeHeartsRules,
  type GameEvent,
  type HeartsRules,
  type MatchState,
  PLAYER_COUNT,
  type PlayerView,
  pendingSeats,
  pointsOf,
  replay,
  step,
  viewOf,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import type { GameKit } from "@/game/kit";
import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { minusOnly } from "@/lib/signed";

import { heartsBotFor } from "./bots";
import { explainHearts } from "./commentary";
import type { HeartsLevel } from "./settings";
import { heartsStats } from "./stats";

import { sortHearts } from "./terms";

export type HeartsKit = GameKit<
  HeartsRules,
  MatchState,
  PlayerView,
  Action,
  GameEvent,
  Card[][]
>;

/** 하트 엔진을 대국 진행·온라인 방에 잇는다 */
export const heartsKit: HeartsKit = {
  id: "hearts",
  // 정해진 패(멘탈 포커의 자리 표)로 시작할 수 있다.
  createMatch: (rules, seed, presetHands) =>
    createMatch({ rules, seed, ...(presetHands ? { presetHands } : {}) }),
  step,
  viewOf,
  replay: (rules, seed, log, presetHands) =>
    replay({ rules, seed, ...(presetHands ? { presetHands } : {}) }, log),
  pendingSeats,
  playerCount: () => PLAYER_COUNT,
  encodeRules: encodeHeartsRules,
  decodeRules: decodeHeartsRules,
  startEvents: (view) => [
    {
      type: "roundStarted",
      roundNumber: view.roundNumber,
      direction: view.direction,
    },
    { type: "dealt", handSize: 13 },
  ],
  isOver: (view) => view.phase === "gameOver",
  // 끝내기는 게임 전체를 끝내므로 참가자에게는 허락하지 않는다.
  guestMayAct: (action) => action.type !== "retire",
  // 멘탈 포커 판은 온라인 방을 열 때만 불러온다(혼자 하기 묶음에 싣지 않는다).
  loadFairTable: () => import("./fair-table").then((m) => m.heartsFairTable),
  retireAction: { type: "retire" },
  stats: heartsStats,
  // 멘탈 포커 판의 판 패: { hands: 자리마다 처음 패 }(fair-play HeartsRoundDeal과 같다).
  review: {
    firstExtra: (deals) =>
      (deals.get(1) as { hands: Card[][] } | undefined)?.hands,
    prepare: (state, deals) => {
      const next = structuredClone(state);
      const hands = (
        deals.get(next.roundNumber + 1) as { hands: Card[][] } | undefined
      )?.hands;
      if (hands) next.presetHands = hands;
      else delete next.presetHands;
      return next;
    },
    realAction: (action, deal) => {
      const cards = (deal as { cards?: [number, Card][] } | undefined)?.cards;
      return cards
        ? realHeartsAction(action as Action, new Map(cards))
        : action;
    },
    situation: (state) => {
      const round = state.round;
      const voids = state.players.map(() => new Set<string>());
      const tricks = [...round.tricks, ...(round.trick ? [round.trick] : [])];
      for (const trick of tricks) {
        const lead = trick.plays[0]?.card[0];
        for (const play of trick.plays.slice(1))
          if (lead && play.card[0] !== lead)
            voids[play.seat]?.add(
              SUIT_SYMBOL[lead as keyof typeof SUIT_SYMBOL],
            );
      }
      return {
        voids: voids.map((v) => [...v]),
        tally: state.players.map((seat) => ({
          seat,
          label: "이번 판",
          value: `${minusOnly(pointsOf(round.taken[seat] ?? [], state.rules), 0)}점`,
        })),
      };
    },
    sortHand: (_state, cards) => sortHearts(cards as Card[]),
    explain: explainHearts,
    describe: (action) => {
      const a = action as Action;
      switch (a.type) {
        case "pass":
          return `넘기기 ${a.cards.map((c) => cardLabel(c)).join(" ")}`;
        case "play":
          return cardLabel(a.card);
        case "continue":
          return "다음 판";
        case "retire":
          return "그만하기";
      }
    },
    cleanup: (state) => {
      delete state.presetHands;
      return state;
    },
  },
  botFor: (level) => heartsBotFor(level as HeartsLevel),
  /**
   * 컴퓨터 계획 판 번호(docs/07 「컴퓨터 계획 판 번호」). 같은 화면·같은 난수에서 고르는 수가 바뀌면 올리고
   * `bot-plan-fixture.ts` `PRINTS`에 새 지문을 더한다.
   * 1: 처음 · 2: 고수가 문 슛이 없는 규칙에서는 막지 않고, ◆J 옵션에서는 벌점 카드만 보고 막는다
   */
  botPlan: 2,
  annotateBotAction: (view, action) =>
    action.type === "play" && action.slot === undefined
      ? { ...action, slot: sortHearts(view.hand).indexOf(action.card) }
      : action,
};
