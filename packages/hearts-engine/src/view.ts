import type { Card } from "@game/mighty-engine";

import { pointsOf } from "./cards";
import { decisionFor } from "./match";
import type { HeartsRules } from "./rules";
import type {
  CompletedTrick,
  Decision,
  MatchState,
  PassDirection,
  Phase,
  Trick,
} from "./state";

/** 한 자리에서 보이는 것. 남의 손패와 남이 고른 넘길 카드는 없다 */
export interface PlayerView {
  seat: number;
  rules: HeartsRules;
  players: number[];
  roundNumber: number;
  phase: Phase;
  direction: PassDirection;
  hand: Card[];
  handCounts: number[];
  /** 내가 고른 넘길 카드(아직 넘기기 전) */
  myPass: Card[] | null;
  /** 넘기기를 마친 자리 */
  passReady: boolean[];
  /** 이번 판에 받은 카드 */
  received: Card[];
  trickIndex: number;
  trick: Trick | null;
  tricks: CompletedTrick[];
  /** 자리마다 이번 판에 먹은 점수(먹은 카드는 모두 앞에서 나왔으니 다 아는 정보다) */
  takenPoints: number[];
  heartsBroken: boolean;
  turn: number | null;
  scores: number[];
  history: number[][];
  roundPoints: number[] | null;
  moonShooter: number | null;
  decision: Decision | null;
}

/**
 * 게임을 중간에 끝냈나(`retire`). 끝낼 점수에 닿은 사람이 없는데 게임이 끝났으면 그렇다.
 * 있는 값으로 알 수 있어 화면에 칸을 더하지 않는다. 늘 싣는 칸을 더하면 배포 직후 예전 탭과 새 탭이 한 방에서 만날 때
 * 판 끝 검증(받은 화면과 다시 계산한 화면이 글자까지 같은지)이 어긋난다
 */
export function quitMidway(view: PlayerView): boolean {
  return (
    view.phase === "gameOver" &&
    !view.scores.some((score) => score >= view.rules.endScore)
  );
}

export function viewOf(state: MatchState, seat: number): PlayerView {
  const { round, rules } = state;
  return {
    seat,
    rules,
    players: [...state.players],
    roundNumber: state.roundNumber,
    phase: round.phase,
    direction: round.direction,
    hand: [...(round.hands[seat] ?? [])],
    handCounts: round.hands.map((h) => h.length),
    myPass: round.passes[seat] ? [...(round.passes[seat] ?? [])] : null,
    passReady: round.passes.map((p) => p !== null),
    received: [...(round.received[seat] ?? [])],
    trickIndex: round.trickIndex,
    trick: round.trick
      ? { ...round.trick, plays: [...round.trick.plays] }
      : null,
    tricks: round.tricks.map((t) => ({ ...t, plays: [...t.plays] })),
    takenPoints: round.taken.map((cards) => pointsOf(cards, rules)),
    heartsBroken: round.heartsBroken,
    turn: round.turn,
    scores: [...state.scores],
    history: state.history.map((r) => [...r]),
    roundPoints: round.roundPoints ? [...round.roundPoints] : null,
    moonShooter: round.moonShooter,
    decision: decisionFor(state, seat),
  };
}
