/*
 * 하트 판 기록 장면(tutorial/trick-record.ts의 하트 쪽). 장면은 나눠 준 패, 넘긴 카드, 낸 카드 차례만 적어 두고, 엔진으로
 * 넘기기부터 한 장씩 다시 두어 만든다. 규칙에 어긋난 수가 하나라도 있으면 만들 때 실패하므로 장면은 늘 실제로 나올 수 있는 판이다.
 * 화면과 문제는 엔진이 내 자리(0번)에 보여 주는 것(`viewOf`)만 쓴다. 중급 1(남은 카드 세기)과 중급 2(없는 무늬)가 함께 쓴다.
 */
import {
  type Action,
  createHeartsScenario,
  heartsDeck,
  isPenaltyCard,
  leadSuit,
  type MatchState,
  type PassDirection,
  type PlayerView,
  passTarget,
  pendingSeats,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";

import { ro } from "@/lib/josa";
import type { RecordedTrick, TrickRecord } from "@/tutorial/trick-record";

import { directionLabel, sortHearts } from "./terms";
import { SEAT_NAMES } from "./tutorial-tricks";

export const ME = 0;

export interface HeartsGame {
  direction: PassDirection;
  /** 자리마다 받은 13장(빈칸으로 나눔, 넘기기 전). 0번이 나 */
  hands: readonly string[];
  /** 자리마다 넘긴 3장. 안 넘기는 판에는 없다 */
  passes?: readonly string[];
  /** 턴마다 낸 카드(선부터) */
  tricks: readonly string[];
}

export const cardsOf = (text: string) => text.split(" ") as Card[];

/** 적어 둔 판을 엔진으로 처음부터 두어 지금 상태까지 간다 */
export function replayGame(game: HeartsGame): MatchState {
  const hands = game.hands.map(cardsOf);
  const passing = game.direction !== "none";
  let state = createHeartsScenario({
    rules: WINDOWS_RULES,
    hands,
    phase: passing ? "passing" : "play",
    direction: game.direction,
  });
  const act = (seat: number, action: Action) => {
    const result = step(state, seat, action);
    if (!result.ok)
      throw new Error(`${seat} ${JSON.stringify(action)}: ${result.error}`);
    state = result.state;
  };
  if (passing)
    for (const [seat, cards] of (game.passes ?? []).entries())
      act(seat, { type: "pass", cards: cardsOf(cards) });
  for (const card of game.tricks.flatMap(cardsOf))
    act(pendingSeats(state)[0] as number, { type: "play", card });
  return state;
}

/** `turn`턴(1부터)에서 내가 낼 차례까지만 남긴 판 */
export function atMyTurn(game: HeartsGame, turn: number): HeartsGame {
  const { direction, hands, passes, tricks } = game;
  const from = hands.findIndex(
    (_, seat) => direction !== "none" && passTarget(seat, direction) === ME,
  );
  const given = cardsOf(passes?.[ME] ?? "");
  const mine = [
    ...cardsOf(hands[ME] ?? "").filter((c) => !given.includes(c)),
    ...cardsOf(passes?.[from] ?? ""),
  ];
  const now = cardsOf(tricks[turn - 1] ?? "");
  const before = now.slice(
    0,
    now.findIndex((c) => mine.includes(c)),
  );
  return {
    ...game,
    tricks: [
      ...tricks.slice(0, turn - 1),
      ...(before.length > 0 ? [before.join(" ")] : []),
    ],
  };
}

/** 표 위에 보이는 넘긴 방향 */
const passFact = (direction: PassDirection) =>
  direction === "none"
    ? directionLabel(direction)
    : `${ro(directionLabel(direction))} 넘김`;

/** 내 자리에서 본 판을 화면 형식으로 */
export function recordOf(view: PlayerView): TrickRecord {
  const now = view.trick && view.trick.plays.length > 0 ? [view.trick] : [];
  return {
    seats: SEAT_NAMES.map((name) => ({ name })),
    facts: [passFact(view.direction)],
    tricks: [...view.tricks, ...now].map(
      (t): RecordedTrick => ({
        leader: t.leader,
        plays: t.plays.map((p) => ({ ...p })),
        leadSuit: leadSuit(t),
        winner: "winner" in t ? (t.winner as number) : null,
      }),
    ),
    hand: sortHearts(view.hand),
    ...(view.myPass ? { passed: sortHearts(view.myPass) } : {}),
    penalties: heartsDeck().filter(isPenaltyCard),
    wonWord: "먹음",
  };
}

export interface HeartsScene {
  view: PlayerView;
  record: TrickRecord;
}

/** 표가 어느 판인지. 시험이 글이 한 말을 그 판으로 확인할 때 읽는다 */
export const RECORD_GAMES = new WeakMap<TrickRecord, HeartsGame>();

export function sceneOf(game: HeartsGame): HeartsScene {
  const view = viewOf(replayGame(game), ME);
  const record = recordOf(view);
  RECORD_GAMES.set(record, game);
  return { view, record };
}
