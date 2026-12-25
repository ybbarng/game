/*
 * 마이티 판 기록 장면(trick-record.ts의 마이티 쪽). 장면은 나눠 준 패와 낸 카드 차례만 적어 두고, 엔진으로 바닥 카드 묻기부터
 * 한 장씩 다시 두어 만든다. 규칙에 어긋난 수가 하나라도 있으면 만들 때 실패하므로 장면은 늘 실제로 나올 수 있는 판이다.
 * 화면과 문제는 엔진이 내 자리(0번)에 보여 주는 것(`viewOf`)만 쓴다.
 */
import {
  type Action,
  type Card,
  createScenario,
  type FriendDeclaration,
  type Kiruda,
  leadSuitOf,
  type MatchState,
  type PlayerView,
  presetRules,
  type RuleSet,
  type Suit,
  step,
  viewOf,
} from "@game/mighty-engine";

import { DEFAULT_BOT_NAMES } from "@/game/bot-names";
import { cardLabel, kirudaSymbol, sortHand } from "@/game/terms";
import type { RecordedTrick, TrickRecord } from "./trick-record";

export const RECORD_RULES = presetRules("standard5");
export const ME = 0;
export const SEAT_NAMES: readonly string[] = [
  "나",
  ...DEFAULT_BOT_NAMES.slice(0, 4),
];

export interface RecordGame {
  /** 자리마다 받은 10장(빈칸으로 나눔). 0번이 나 */
  hands: readonly string[];
  kitty: string;
  declarer: number;
  /** 공약. 예: 「H15」, 노기루다는 「NT15」 */
  goal: string;
  /** 주공이 묻은 3장 */
  buried: string;
  /** 프렌드 카드. 「none」은 노프렌드 */
  friend: string;
  /** 턴마다 낸 카드(선부터). 「JK>H」는 조커로 ♥를 부른 것, 「C3!」은 조커콜 */
  tricks: readonly string[];
}

const cards = (text: string) => text.split(" ") as Card[];

/** 「H14」, 「NT15」 */
export function goalOf(text: string) {
  const [, kiruda, score] = /^(NT|[SDHC])(\d+)$/.exec(text) ?? [];
  return { kiruda: kiruda as Kiruda, score: Number(score) };
}

export function playAction(text: string): Extract<Action, { type: "play" }> {
  const [card, suit] = text.replace("!", "").split(">");
  return {
    type: "play",
    card: card as Card,
    ...(suit ? { jokerSuit: suit as Suit } : {}),
    ...(text.endsWith("!") ? { jokerCall: true } : {}),
  };
}

/** 엔진이 적어 둔 수를 거절했다 */
export class RefusedAction extends Error {}

function act(state: MatchState, action: Action): MatchState {
  const seat = state.round.turn as number;
  const result = step(state, seat, action);
  if (!result.ok)
    throw new RefusedAction(
      `${seat} ${JSON.stringify(action)}: ${result.error}`,
    );
  return result.state;
}

/** 그 판에 이어서 턴마다 적은 카드를 낸다 */
export const playOn = (state: MatchState, tricks: readonly string[]) =>
  tricks
    .flatMap((trick) => trick.split(" "))
    .reduce((now, text) => act(now, playAction(text)), state);

/** 적어 둔 판을 엔진으로 처음부터 두어 지금 상태까지 간다. 그 규칙에서 둘 수 없는 판이면 RefusedAction을 던진다 */
export function replayGame(
  game: RecordGame,
  rules: RuleSet = RECORD_RULES,
): MatchState {
  const goal = goalOf(game.goal);
  const dealt = createScenario({
    rules,
    phase: "exchange",
    declarer: game.declarer,
    goal,
    hands: game.hands.map(cards),
    kitty: cards(game.kitty),
  });
  const friend: FriendDeclaration =
    game.friend === "none"
      ? { kind: "none" }
      : { kind: "card", card: game.friend as Card };
  const discard = cards(game.buried);
  const ready = act(dealt, { type: "exchange", goal, discard });
  return playOn(act(ready, { type: "friend", friend }), game.tricks);
}

/** 내 자리에서 본 판을 화면 형식으로 */
export function recordOf(view: PlayerView): TrickRecord {
  const kiruda = view.goal?.kiruda ?? "NT";
  const friend = view.friendDeclaration;
  const now = view.trick && view.trick.plays.length > 0 ? [view.trick] : [];
  const tricks = [...view.tricks, ...now].map(
    (t): RecordedTrick => ({
      leader: t.leader,
      plays: t.plays.map((p) => ({ ...p })),
      leadSuit: leadSuitOf({ ...t, cards: t.plays.map((p) => p.card) }),
      winner: "winner" in t ? (t.winner as number) : null,
      ...(t.jokerCalled ? { called: true } : {}),
    }),
  );
  const role = (seat: number) =>
    seat === view.declarer
      ? "주공"
      : view.friendRevealed && seat === view.friend
        ? "프렌드"
        : undefined;
  return {
    seats: SEAT_NAMES.map((name, seat) => {
      const r = role(seat);
      return { name, ...(r ? { role: r } : {}) };
    }),
    facts: [
      kiruda === "NT" ? "노기루다" : `기루다 ${kirudaSymbol(kiruda)}`,
      `공약 ${view.goal?.score}`,
      ...(friend?.kind === "none" ? ["노프렌드"] : []),
      ...(friend?.kind === "card" ? [`프렌드 ${cardLabel(friend.card)}`] : []),
    ],
    tricks,
    hand: sortHand(view.hand, view.rules, kiruda),
    ...(view.discarded
      ? { buried: sortHand(view.discarded, view.rules, kiruda) }
      : {}),
  };
}

export interface RecordScene {
  view: PlayerView;
  record: TrickRecord;
}

/** 표를 만든 판(시험이 표에서 판을 되찾아, 글이 표를 두고 한 말을 확인한다) */
export const RECORD_GAMES = new WeakMap<TrickRecord, RecordGame>();

export function sceneOf(game: RecordGame): RecordScene {
  const view = viewOf(replayGame(game), ME);
  const record = recordOf(view);
  RECORD_GAMES.set(record, game);
  return { view, record };
}
