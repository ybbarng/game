/*
 * 마이티 고급 1 「판 끝 읽기」 단원(docs/60-curriculum-mighty.md 고급 1). 두세 턴이 남고 다섯 사람의 손이 모두 보이는 판에서 첫 수를
 * 고른다. 판은 컴퓨터끼리 둔 판에서 골라 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts).
 *
 * 정답은 공약을 지키는(막는) 하나뿐인 수다. 보기마다 그 뒤 서로 가장 좋은 카드를 내는 수순(`lines`)을 적어 두고 엔진으로 다시 두어
 * 풀이 표를 만든다. 정답이 하나뿐인지, 수순이 정말 서로 가장 좋은지는 시험이 끝까지 읽어 확인한다(endgame-solver-suite.ts). 그
 * 도구는 시험에서만 부르므로 사용자가 받는 파일에는 들지 않는다.
 */
import { countPoints, type MatchState, viewOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL, sortHand } from "@/game/terms";
import { obj, topic } from "@/lib/josa";

import { lazyLesson, once } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  ME,
  playAction,
  playOn,
  type RecordGame,
  recordOf,
  replayGame,
} from "./mighty-record";
import { type AsksStandard, asStandard } from "./standard-rules";
import type { TrickRecord } from "./trick-record";

/** 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(endgame-ideas-suite.ts) */
export type EndConcept =
  | "top"
  | "mate"
  | "pass"
  | "last"
  | "dump"
  | "win"
  | "joker"
  | "call";

export interface EndScene extends AsksStandard {
  game: RecordGame;
  /** 내가 낼 수 있는 카드마다 그 카드부터 판 끝까지. 턴은 「/」로 나눈다. 조커로 무늬를 부르면 「JK>H」 */
  lines: Record<string, string>;
  /** 공약이 아니라 런(점수 카드 20장 모두)을 노리거나 막는 판. 지금까지 나온 점수 카드는 모두 여당이 얻었다 */
  run?: true;
}

export interface EndProblem extends EndScene {
  concept: EndConcept;
  answer: string;
  /** 카드마다 그렇게 되는 까닭. 몇 장을 얻는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

/** 설명에 쓰는 판. `answer`는 설명이 권하는 카드 */
export interface EndExample extends EndScene {
  answer: string;
}
type ExampleKey =
  | "first"
  | "mate"
  | "pass"
  | "last"
  | "dump"
  | "points"
  | "win"
  | "joker"
  | "call";

/* ---------- 판 ---------- */

const rulingSeats = ({ round }: MatchState) =>
  round.hands.map((_, s) => s === round.declarer || s === round.friend);

/** 여당이 지금까지 얻은 점수 카드(주공이 묻은 것까지) */
export function rulingTaken(state: MatchState): number {
  const ruling = rulingSeats(state);
  const { round } = state;
  return round.tricks.reduce(
    (sum, t) =>
      sum + (ruling[t.winner] ? countPoints(t.plays.map((p) => p.card)) : 0),
    countPoints(round.discarded),
  );
}

/** 같은 판을 여러 번 묻는다(보기마다 셈과 표). 처음부터 두는 일은 판마다, 끝까지 두는 일은 수순마다 한 번만 한다 */
const PLAYED = new WeakMap<
  RecordGame,
  { start: MatchState; ends: Map<string, MatchState> }
>();
function playedOf(game: RecordGame) {
  const known = PLAYED.get(game);
  if (known) return known;
  const made = { start: replayGame(game), ends: new Map() };
  PLAYED.set(game, made);
  return made;
}

/** 묻는 자리까지 둔 판 */
const startOf = (game: RecordGame) => playedOf(game).start;

/** 그 수순까지 둔 판 */
export function playedOut(game: RecordGame, line: string): MatchState {
  const { start, ends } = playedOf(game);
  const end = ends.get(line) ?? playOn(start, line.split(" / "));
  ends.set(line, end);
  return end;
}

function baseRecord(state: MatchState, from: number): TrickRecord {
  const ruling = rulingSeats(state);
  const { buried: _, ...record } = recordOf(viewOf(state, ME));
  return {
    ...record,
    seats: record.seats.map((s, seat) => ({
      ...s,
      role: s.role ?? (ruling[seat] ? "프렌드" : "야당"),
    })),
    from: from + 1,
    tricks: record.tricks.slice(from),
  };
}

/** 묻는 판: 다섯 손과 지금 턴. `friendCard`면 주공이 부른 프렌드 카드도 적는다 */
export function openRecord(game: RecordGame, friendCard = false): TrickRecord {
  const state = startOf(game);
  const { round, rules } = state;
  const kiruda = round.goal?.kiruda ?? "NT";
  const record = baseRecord(state, round.trickIndex);
  return {
    ...record,
    facts: [
      ...record.facts.filter((f) => friendCard || !f.startsWith("프렌드")),
      `여당 ${rulingTaken(state)}장`,
    ],
    open: round.hands.map((h) => sortHand(h, rules, kiruda)),
  };
}

/** 풀이 표: 고른 카드부터 판 끝까지 */
export function lineRecord(game: RecordGame, line: string): TrickRecord {
  const from = startOf(game).round.trickIndex;
  const end = playedOut(game, line);
  const ruling = rulingSeats(end);
  return {
    ...baseRecord(end, from),
    facts: end.round.tricks.slice(from).map((t, i) => {
      const side = ruling[t.winner] ? "여당" : "야당";
      // 좁은 화면에서 「10턴 야당 / 3장」으로 갈리지 않게 줄바꿈 없는 빈칸으로 잇는다
      return `${from + i + 1}턴\u00a0${side}\u00a0${countPoints(t.plays.map((p) => p.card))}장`;
    }),
  };
}

/* ---------- 글 ---------- */

const TURNS = ["", "마지막 한", "두", "세"];

const isCall = (move: string) => move.includes(">");

export const moveLabel = (move: string): string => {
  const { card, jokerSuit, jokerCall } = playAction(move);
  if (jokerSuit) return `${SUIT_SYMBOL[jokerSuit]} 부르기`;
  return jokerCall ? `${cardLabel(card)} 내며 조커콜` : cardLabel(card);
};

export function questionOf(scene: EndScene): string {
  const { game, lines } = scene;
  const state = startOf(game);
  const { round } = state;
  const goal = round.goal?.score as number;
  const need = goal - rulingTaken(state);
  const mine = rulingSeats(state)[ME];
  const lead = round.trick?.plays.length ? "" : " 내가 선이에요.";
  const what = Object.keys(lines).every(isCall)
    ? "조커를 내면서 어느 무늬를 불러야"
    : "무엇을 내야";
  const left = `${TURNS[10 - round.trickIndex]} 턴이 남았어요.${lead}`;
  if (scene.run)
    return [
      asStandard(scene, left),
      `나는 ${mine ? "여당" : "야당"}이고, 지금까지 나온 점수 카드는 모두 여당이 얻었어요.`,
      `모두가 자기 편에 가장 좋은 카드를 낸다면, **${what} 런을 ${mine ? "할" : "막을"} 수 있을까요?**`,
    ].join(" ");
  return [
    asStandard(scene, left),
    mine
      ? `나는 여당이고, ${need}장을 더 얻어야 공약을 지켜요.`
      : `나는 야당이고, 여당은 ${need}장을 더 얻으면 공약을 지켜요.`,
    `모두가 자기 편에 가장 좋은 카드를 낸다면, **${what} ${mine ? "공약을 지킬" : "여당을 막을"} 수 있을까요?**`,
  ].join(" ");
}

/** 까닭 뒤에 붙이는 셈: 여당이 모두 몇 장이고 공약을 지키는지(`run`이면 런을 하는지) */
export function resultLine(
  game: RecordGame,
  line: string,
  run = false,
): string {
  const taken = rulingTaken(startOf(game));
  const end = playedOut(game, line);
  const total = rulingTaken(end);
  const goal = end.round.goal?.score as number;
  if (run)
    return total === 20
      ? "여당은 20장을 모두 얻어서 런이에요."
      : `여당은 모두 ${total}장이라, 공약 ${topic(String(goal))} 지키지만 런은 하지 못해요.`;
  if (total >= goal)
    return `여당은 ${total - taken}장을 더해 모두 ${total}장이고, 공약 ${obj(String(goal))} 지켜요.`;
  const more =
    total > taken ? `${total - taken}장을 더해도` : "점수를 더 얻지 못해";
  return `여당은 ${more} 모두 ${total}장이라, 공약 ${obj(String(goal))} 지키지 못해요.`;
}

/* ---------- 문제 ---------- */

/** 설명 쪽마다 뒤따르는 문제들. 이름은 그 쪽의 주제이고, 문제의 개념은 문제마다 적는다 */
export const ENDGAME_PROBLEMS: Record<
  Exclude<ExampleKey, "first"> | "top",
  readonly EndProblem[]
> = {
  top: [
    {
      concept: "top",
      answer: "H9",
      game: {
        hands: [
          "JK D2 D7 H9 SA DA H7 S7 CK S3",
          "CJ H2 C8 C2 S2 HJ D10 C10 SJ DK",
          "S6 D8 DJ H3 C9 H6 D5 S10 H8 SQ",
          "C6 S5 HK C7 HA S4 D4 H5 D3 SK",
          "C3 C5 S8 CA HQ CQ D9 S9 H10 D6",
        ],
        kitty: "DQ H4 C4",
        declarer: 0,
        goal: "S13",
        buried: "CK C4 D2",
        friend: "SK",
        tricks: [
          "H4 HJ H3 HK H10",
          "HA HQ JK H2 H6",
          "SA S2 S6 SK S8",
          "S7 SJ S10 S4 S9",
          "C2 C9 C6 C3 S3",
          "D7 D10 D5 D3 D6",
          "C8 D8 C7 C5 DA",
        ],
      },
      lines: {
        H9: "H9 C10 H8 H5 D9 / H7 CJ DJ D4 CQ / DQ DK SQ S5 CA",
        H7: "H7 C10 H8 H5 D9 / DJ D4 CQ DQ DK / CJ SQ S5 CA H9",
        DQ: "DQ DK DJ D4 D9 / C10 H8 S5 CQ H7 / H5 CA H9 CJ SQ",
      },
      why: {
        H9: "♥9보다 높은 ♥는 남아 있지 않고, ♥가 없는 사람에게는 기루다도 없어서 ♥9가 이겨요. 서연의 ♥8과 지호의 ♥5도 함께 나와서, 다음에는 ♥7이 가장 높은 ♥가 돼요. 서연이 기루다 ♠Q로 그 ♥7에 간을 치면 마지막 턴을 여당인 지호의 ♠5가 이겨서, 서연은 ♠Q를 마지막까지 남겨요. 마지막 턴은 그 ♠Q에 지지만, 앞의 두 턴으로 충분해요.",
        H7: "서연에게 더 높은 ♥8이 남아 있어서 져요. 선이 서연에게 넘어가고, 마지막에 남은 ♥9는 힘을 쓰지 못해요.",
        DQ: "◆Q는 높아 보이지만 민준에게 ◆K가 남아 있어서 져요. 점수가 많이 실린 턴을 야당에게 주고 선까지 넘겨요.",
      },
    },
  ],
  mate: [
    {
      concept: "mate",
      answer: "C10",
      game: {
        hands: [
          "S9 S7 H2 C2 CA C6 C4 C9 D7 C10",
          "D3 D6 H6 S6 CK D4 DQ SA SJ D10",
          "JK D9 SQ D2 D5 HQ S8 H3 SK H8",
          "DK S3 D8 S2 S4 C8 DA S5 HA CQ",
          "H7 DJ HK S10 H10 H9 H5 CJ C7 H4",
        ],
        kitty: "C5 HJ C3",
        declarer: 3,
        goal: "S13",
        buried: "C5 HJ D8",
        friend: "JK",
        tricks: [
          "HA H4 H2 H6 HQ",
          "S5 S10 S7 SJ SQ",
          "JK>S S2 H5 S9 S6",
          "SK S3 H7 C2 SA",
          "D3 D5 DK DJ D7",
          "C3 C7 C4 CK S8",
          "D2 DA H9 C6 D4",
          "C8 CJ",
        ],
      },
      lines: {
        CA: "CA D10 H3 / C9 D6 H8 CQ H10 / S4 HK C10 DQ D9",
        C9: "C9 D6 H3 / H10 C10 D10 H8 S4 / CQ HK CA DQ D9",
        C10: "C10 D10 H3 / H10 C9 DQ H8 S4 / CQ HK CA D6 D9",
      },
      why: {
        CA: "하린이 이기고 있던 턴을 내가 다시 이겨서 ♣A를 써 버렸어요. 뒤 두 턴은 지호가 ♣Q와 기루다 ♠4로 모두 가져가요.",
        C9: "♣10이 손에 남아요. 다음 턴에 지호가 간을 칠 때 그 ♣10까지 빼앗겨요.",
        C10: "하린이 ♣J로 이기고 있고, 하린은 나와 같은 야당이에요. 뒤에 낼 민준과 서연에게는 ♣도 기루다도 없어요. 그래서 ♣10을 하린에게 실어요. 다음 턴에 민준은 ◆Q를 아끼지 말고 내야 해요. 아끼면 지호가 ♠4를 남겼다가 마지막 턴에 세 장을 가져갈 수 있어요. 민준이 ◆Q를 내면 지호는 ♠4로 간을 쳐서 두 장을 가져가지만, 마지막 턴은 남긴 ♣A로 지호의 ♣Q를 이겨요.",
      },
    },
    {
      concept: "mate",
      answer: "SQ",
      game: {
        hands: [
          "S2 DA D9 D5 SA C2 H6 H2 H7 HQ",
          "CA H5 C5 HK S7 HA D3 C9 S10 D2",
          "H4 SK SJ S9 D8 D10 C4 S5 DJ C7",
          "HJ H3 H8 S3 CQ C3 H10 C6 S8 D4",
          "S4 JK C10 D6 H9 CJ DK C8 CK D7",
        ],
        kitty: "DQ S6 SQ",
        declarer: 0,
        goal: "H13",
        buried: "C2 S2 D5",
        friend: "JK",
        tricks: [
          "DA D2 D8 D4 DK",
          "HQ HK H4 H3 JK",
          "S4 S6 S7 S5 S3",
          "CA C4 CQ C8 H2",
          "H7 HA D10 H10 H9",
          "D3 DJ C3 D6 DQ",
          "D9 H5 SJ C6 D7",
          "C5 C7 S8 C10",
        ],
      },
      lines: {
        SA: "SA / H6 C9 S9 H8 CJ / HJ CK SQ S10 SK",
        H6: "H6 / SA S10 S9 H8 CJ / SQ C9 SK HJ CK",
        SQ: "SQ / CJ H6 C9 SK HJ / H8 CK SA S10 S9",
      },
      why: {
        SA: "이미 같은 여당인 하린이 이기고 있던 턴에 마이티를 써 버렸어요. 남은 ♥6과 ♠Q로는 뒤 두 턴을 모두 져요.",
        H6: "하린이 이기고 있던 턴을 기루다로 다시 이겨서 ♠Q를 싣지 못했어요. 다음 턴은 ♠A로 이겨도, 남은 ♠Q는 마지막 턴에 져요.",
        SQ: "하린이 ♣10으로 이기고 있고, 하린은 나와 같은 여당이에요. 이 턴은 하린에게 맡기고 ♠Q를 실어요. 다음 턴은 야당이 가져가지만, 남겨 둔 마이티 ♠A로 마지막 턴을 이겨요.",
      },
    },
  ],
  pass: [
    {
      concept: "pass",
      answer: "D8",
      game: {
        hands: [
          "S9 CJ C5 S5 D8 DK H2 S8 S4 HA",
          "C7 S3 D6 D10 C10 S7 H6 DA DJ SK",
          "H7 H4 H8 D5 H3 H9 S10 C2 SJ C4",
          "CA SA D9 HQ C8 DQ S2 HK H5 D2",
          "JK H10 D3 S6 CQ C3 C9 HJ C6 D4",
        ],
        kitty: "SQ D7 CK",
        declarer: 3,
        goal: "H13",
        buried: "S2 D2 D7",
        friend: "JK",
        tricks: [
          "CA CQ C5 C7 C2",
          "HK JK H2 H6 H3",
          "HJ HA D10 H4 SA",
          "HQ H10 S4 S3 H7",
          "C8 C3 CJ C10 C4",
          "S5 S7 S10 SQ S6",
          "D9 D3 DK D6 D5",
        ],
      },
      lines: {
        S9: "S9 SK SJ H5 D4 / DQ C6 D8 DJ H8 / H9 CK C9 S8 DA",
        D8: "D8 DJ H8 DQ D4 / H9 H5 C6 S8 SK / SJ CK C9 S9 DA",
        S8: "S8 SK SJ H5 D4 / DQ C6 D8 DJ H8 / H9 CK C9 S9 DA",
      },
      why: {
        S9: "민준과 서연은 ♠K와 ♠J를 따라 내야 하고, ♠가 없는 지호가 ♥5로 간을 쳐서 그 두 장을 가져가요.",
        D8: "◆가 없는 서연이 ♥8로 간을 쳐서 이겨요. 지호는 ◆Q를 따라 내야 해서 간을 치지 못해요. 서연은 나와 같은 야당이고, 이제 서연이 선이에요. 서연이 ♥9를 내면 지호의 하나 남은 기루다 ♥5가 나와요. 여당에게는 ♠도 없어서, 마지막 턴은 서연의 ♠J가 이겨요.",
        S8: "♠9를 낼 때와 같아요. 서연은 ♠J를 따라 내야 해서 간을 치지 못하고, 지호가 ♥5로 간을 쳐서 ♠K와 ♠J를 가져가요.",
      },
    },
    {
      concept: "pass",
      answer: "C5",
      game: {
        hands: [
          "CA SQ S8 H9 S4 C5 D5 S7 D6 DA",
          "H2 CQ H5 D8 D3 DK C3 SK C4 SA",
          "CK C9 C10 C8 C7 S2 HQ S3 HK JK",
          "D7 C6 DJ S9 D4 HA H8 CJ S5 H6",
          "S6 H4 SJ D10 H3 C2 DQ H7 S10 D2",
        ],
        kitty: "HJ H10 D9",
        declarer: 0,
        goal: "S13",
        buried: "H9 HJ H10",
        friend: "JK",
        tricks: [
          "CA C3 C10 C6 C2",
          "SQ SK JK S5 S6",
          "S3 S9 S10 S4 SA",
          "D3 S2 D4 D2 D5",
          "C7 CJ H3 DA C4",
          "S8 H2 HQ H6 SJ",
          "H4 S7 H5 HK H8",
        ],
      },
      lines: {
        C5: "C5 CQ CK D7 H7 / C8 DJ D10 D6 D8 / C9 HA DQ D9 DK",
        D6: "D6 D8 C8 D7 D10 / H7 C5 CQ C9 HA / DJ DQ D9 DK CK",
        D9: "D9 D8 C8 D7 D10 / H7 C5 CQ C9 HA / DJ DQ D6 DK CK",
      },
      why: {
        C5: "같은 여당인 서연이 ♣K로 이겨서 선이 돼요. 민준의 ♣Q도 함께 나와서, 남은 ♣는 서연의 ♣9와 ♣8뿐이에요. 간을 칠 기루다도 남지 않아서 서연이 뒤 두 턴까지 이겨요.",
        D6: "하린의 ◆10에 져서 선이 야당에게 넘어가요. 야당은 ♣가 아닌 무늬를 내면 되니, 서연의 ♣는 이길 기회가 없어요.",
        D9: "◆9도 하린의 ◆10보다 낮아서 져요. 선이 야당에게 넘어가고, 서연의 ♣는 이길 기회가 없어요.",
      },
    },
  ],
  last: [
    {
      concept: "last",
      answer: "HQ",
      game: {
        hands: [
          "S6 S7 SA S5 H2 C8 SK SJ S4 HQ",
          "S10 H7 C4 SQ S2 D3 D2 S8 D10 C9",
          "D9 CA CQ C2 H3 DA CJ D5 S3 DK",
          "D4 H5 C7 S9 CK DJ C10 JK H10 H9",
          "H6 C5 HA D8 H8 H4 HK D7 C6 HJ",
        ],
        kitty: "C3 DQ D6",
        declarer: 0,
        goal: "S14",
        buried: "DQ D6 H2",
        friend: "DA",
        tricks: [
          "C3! C4 CJ JK C5",
          "CA C7 C6 C8 C9",
          "C2 C10 H4 S4 S10",
          "D2 D5 DJ D7 SJ",
          "SA S2 S3 S9 H6",
          "SK S8 H3 D4 D8",
          "S7 SQ DA H5 H8",
          "D9 H9 HJ S5 D3",
        ],
      },
      lines: {
        S6: "S6 H7 CQ H10 HK / HQ D10 DK CK HA",
        HQ: "HQ H7 CQ H10 HK / HA S6 D10 DK CK",
      },
      why: {
        S6: "이번 턴은 이기지만 마지막 턴에 ♥Q가 남아요. ♥Q는 하린의 ♥A에 져서, 점수 카드 다섯 장이 모인 마지막 턴을 야당이 쓸어 가요.",
        HQ: "♥Q는 언제 내도 하린의 ♥A나 ♥K에 져요. 그래서 지금 내요. 이번 턴의 네 장은 내주지만, 하나 남은 기루다 ♠6으로 마지막 턴의 네 장을 얻어요.",
      },
    },
    {
      concept: "top",
      answer: "S10",
      game: {
        hands: [
          "S10 S2 D5 D2 C3 HA D6 S9 CJ S3",
          "S7 DK C9 SA SQ D8 SJ DA H5 C2",
          "CK SK D4 D3 S6 DQ JK D9 H8 H6",
          "H3 D10 CQ DJ C4 C8 C7 HQ S8 H2",
          "S5 C5 HJ C10 H9 D7 C6 HK H4 S4",
        ],
        kitty: "H7 H10 CA",
        declarer: 1,
        goal: "S13",
        buried: "H5 H7 H10",
        friend: "JK",
        tricks: [
          "CA CK C4 C5 C3",
          "SA S6 S8 S4 S2",
          "SQ JK H2 S5 S3",
          "D3 D10 D7 D2 DA",
          "SJ SK H3 H4 S9",
          "D4 DJ C10 D5 DK",
          "C2 DQ C7 C6 CJ",
        ],
      },
      lines: {
        S10: "S10 S7 H6 CQ HJ / D6 D8 D9 C8 H9 / H8 HQ HK HA C9",
        HA: "HA S7 H6 HQ H9 / D8 D9 C8 HJ D6 / H8 CQ HK S10 C9",
        D6: "D6 D8 D9 C8 H9 / H6 HQ HJ HA S7 / C9 H8 CQ HK S10",
      },
      why: {
        S10: "♠10은 남은 카드 가운데 가장 세요. 하나 남은 다른 기루다인 민준의 ♠7이 함께 나와서, 그 뒤로는 ♥A에 간을 칠 사람이 없어요. 다음에 낸 ◆6은 서연의 ◆9에 지지만, 그 턴에는 점수 카드가 한 장도 나오지 않아요. 마지막 턴은 ♥A로 이겨요.",
        HA: "♥가 없는 민준이 ♠7로 간을 쳐서 ♥A를 가져가요. 여당은 한 장만 얻어도 공약을 지키는 판이에요.",
        D6: "서연에게 선이 넘어가요. 서연이 ♥를 내면 민준이 ♠7로 간을 쳐서 ♥A를 가져가요.",
      },
    },
    {
      concept: "last",
      answer: "CK",
      game: {
        hands: [
          "DJ D9 D4 S2 CA D6 H5 CK C10 C6",
          "S4 D3 C2 DK C7 H3 H4 SK CQ S10",
          "HQ H10 H7 SA SQ C8 C4 C3 C9 SJ",
          "S3 D8 D7 H6 DQ JK DA H9 S6 S9",
          "HA S5 HJ S7 C5 D2 H2 S8 CJ HK",
        ],
        kitty: "D10 D5 H8",
        declarer: 3,
        goal: "D13",
        buried: "S3 S6 S9",
        friend: "SA",
        tricks: [
          "H6 HJ H5 H3 SA",
          "C3! JK C5 C6 C2",
          "CA CQ C4 D5 CJ",
          "DA D2 D4 D3 H10",
          "DQ H2 D6 DK H7",
          "S4 SJ H8 S5 S2",
          "C8 H9 S7 C10 C7",
        ],
      },
      lines: {
        DJ: "DJ S10 C9 D7 HK / D9 H4 HQ D10 S8 / D8 HA CK SK SQ",
        D9: "D9 H4 HQ D10 S8 / D7 HK DJ S10 C9 / CK SK SQ D8 HA",
        CK: "CK H4 C9 D10 S8 / D7 HK D9 S10 HQ / DJ SK SQ D8 HA",
      },
      why: {
        DJ: "이번 턴은 이기지만 나에게 ♣K와 ◆9가, 지호에게 ◆10과 ◆8이 남아요. 다음에 ♣K를 내도 ◆9를 내도 뒤 두 턴은 지호가 모두 이겨요.",
        D9: "지호의 ◆10에 져요. 다음 턴은 ◆J로 이겨도 ♣K가 마지막까지 남아서, 지호가 ◆8로 간을 쳐 가져가요.",
        CK: "♣K는 언제 내도 지호의 기루다에 져요. 지금 내서 지호가 기루다 한 장을 쓰게 해요. 지호에게 기루다 두 장이 남지만 선이 지호라서, 지호가 낸 카드를 보고 ◆J와 ◆9 가운데 이기는 것을 낼 수 있어요. 그래서 뒤 두 턴을 모두 이겨요.",
      },
    },
  ],
  dump: [
    {
      concept: "dump",
      answer: "S4",
      game: {
        hands: [
          "D2 H2 H7 S4 CA C2 JK CQ H3 C3",
          "D6 S3 S5 DJ D4 H4 SJ DQ S8 CK",
          "C7 D9 D3 SA HJ S7 HA HQ S9 H6",
          "H8 SK DK H9 D5 CJ HK D8 C4 H5",
          "H10 C8 D10 C9 C10 S10 C6 C5 S6 DA",
        ],
        kitty: "S2 D7 SQ",
        declarer: 0,
        goal: "C13",
        buried: "D2 D7 H2",
        friend: "SA",
        tricks: [
          "S2 S3 S7 SK S6",
          "D5 D10 C2 D4 D3",
          "JK>C CK C7 C4 C5",
          "CA H4 H6 CJ C6",
          "CQ S5 D9 H5 C8",
          "H3 D6 HJ HK H10",
          "H8 C10 H7 S8 SA",
          "HA H9 C9",
        ],
      },
      lines: {
        S4: "S4 DJ / S10 SQ SJ S9 D8 / C3 DQ HQ DK DA",
        C3: "C3 DJ / DA S4 DQ S9 DK / S10 SQ SJ HQ D8",
        SQ: "SQ DJ / S10 S4 SJ S9 DK / DQ HQ D8 DA C3",
      },
      why: {
        S4: "하린이 이미 ♣9로 간을 쳐서 나는 이길 수 없어요. 앞으로도 이길 일이 없는 ♠4를 버려요. ♠Q는 남은 ♠ 가운데 가장 높고 ♣3은 하나 남은 기루다라서, 뒤 두 턴을 모두 이겨요.",
        C3: "♣3은 숫자가 낮아도 하나 남은 기루다예요. 버리고 나면 하린이 ◆A를 낼 때 간을 칠 수 없어요.",
        SQ: "점수 카드를 야당에게 한 장 더 주고, ♠의 가장 높은 카드도 잃어요. 남은 ♠4는 민준의 ♠J에 져요.",
      },
    },
    {
      concept: "dump",
      answer: "C7",
      game: {
        hands: [
          "C7 D3 D8 S2 C4 SJ SK CK S4 H2",
          "H5 H7 C3 DK D9 JK S5 S10 H9 D10",
          "D4 HJ S8 C10 S3 C5 H8 DQ HA D6",
          "D5 CQ H3 C8 C2 H10 HQ C6 DJ C9",
          "SA CA DA H6 SQ D7 S7 D2 S9 CJ",
        ],
        kitty: "H4 S6 HK",
        declarer: 4,
        goal: "S13",
        buried: "H6 H4 HK",
        friend: "JK",
        tricks: [
          "CA C4 C3 C5 C2",
          "SA S2 S5 S3 H3",
          "SQ SK JK S8 D5",
          "H5 H8 H10 S6 H2",
          "S9 SJ S10 C10 DJ",
          "D3 D9 DQ CQ DA",
          "D2 D8 D10 D4 C6",
          "H7 HJ HQ S7",
        ],
      },
      lines: {
        C7: "C7 / D7 S4 DK D6 C8 / CK H9 HA C9 CJ",
        CK: "CK / CJ C7 DK D6 C8 / D7 S4 H9 HA C9",
        S4: "S4 / D7 C7 DK D6 C8 / H9 HA C9 CJ CK",
      },
      why: {
        C7: "하린이 ♠7로 이기고 있고, 내 ♠4는 그보다 낮아요. 지는 턴이니 쓸 데가 없는 ♣7을 버려요. ♠4는 하나 남은 기루다가 되고 ♣K는 남은 ♣ 가운데 가장 높아서, 뒤 두 턴을 모두 이겨요.",
        CK: "점수 카드를 여당에게 주고, ♣의 가장 높은 카드도 잃어요. 다음 턴에 하린의 ♣J가 이겨요.",
        S4: "♠4는 숫자가 낮아도 다음 턴부터 하나 남은 기루다예요. 버리고 나면 하린이 ◆7을 낼 때 간을 칠 수 없어서, 여당인 민준이 ◆K로 이겨요.",
      },
    },
  ],
  points: [
    {
      concept: "dump",
      answer: "S10",
      game: {
        hands: [
          "D8 C3 H3 C7 C4 CJ D2 S2 S10 S9",
          "HQ DJ H9 S5 JK H2 D10 H4 S7 H7",
          "D6 D7 C9 S3 S4 HA C8 HJ H6 CQ",
          "DQ CK S8 SA DA C10 C2 H10 C6 C5",
          "H5 D9 SQ HK D3 D4 D5 CA S6 DK",
        ],
        kitty: "H8 SJ SK",
        declarer: 3,
        goal: "C14",
        buried: "H8 H10 DQ",
        friend: "JK",
        tricks: [
          "DA D3 D2 D10 D6",
          "CK CA C3 JK C8",
          "H2 H6 C2 H5 H3",
          "C10 D4 CJ H4 C9",
          "S2 S5 S3 S8 SQ",
          "S6 S9 S7 S4 SJ",
          "C6 D5 C7 H7 CQ",
          "HA C5 HK",
        ],
      },
      lines: {
        D8: "D8 H9 / SK D9 S10 DJ D7 / SA DK C4 HQ HJ",
        C4: "C4 H9 / SK D9 S10 DJ D7 / SA DK D8 HQ HJ",
        S10: "S10 HQ / SK DK C4 H9 HJ / D8 DJ D7 SA D9",
      },
      why: {
        D8: "♠10이 손에 남아요. 다음 턴에 지호가 ♠K를 내면 ♠10을 따라 내야 해서 ♣4로 간을 칠 수 없어요. 마지막 턴은 지호가 마이티 ♠A로 이겨요.",
        C4: "하나 남은 기루다를 버려서 이길 카드가 없어요. 지호가 ♠K와 마이티 ♠A로 뒤 두 턴을 모두 이겨요.",
        S10: "지호가 ♣5로 간을 쳐서 이기고 있고, 내 ♣4는 그보다 낮아서 져요. ♠10을 버리면 나에게 ♠가 없어져요. 그러면 지호가 ♠K를 낼 때 ♣4로 간을 쳐서 이길 수 있어요. ♠10 한 장을 내주고 점수 카드 세 장이 나오는 턴을 얻어요. 마지막 턴은 지호가 마이티 ♠A로 두 장을 가져가요.",
      },
    },
    {
      concept: "dump",
      answer: "SK",
      game: {
        hands: [
          "H4 H8 S4 DQ JK H2 DK C8 H3 DA",
          "D6 H6 DJ C7 D10 HJ S5 H7 CA C6",
          "C10 D7 D4 HQ HA S2 CJ D3 D2 CQ",
          "SJ D5 S6 C5 D8 D9 CK S9 HK SA",
          "H5 C3 S8 H10 S10 C4 S7 H9 C9 SQ",
        ],
        kitty: "S3 C2 SK",
        declarer: 0,
        goal: "D13",
        buried: "C2 H2 C8",
        friend: "SA",
        tricks: [
          "H3 H6 HQ HK H5",
          "D9 C3 DQ D6 D2",
          "JK>D D10 D3 D5 C4",
          "DA DJ D4 D8 S7",
          "S3 S5 S2 S6 S8",
          "H9 H4 HJ HA SA",
          "C5 C9 DK C6 C10",
          "S4 C7 D7 S9 S10",
          "CJ CK H10",
        ],
      },
      lines: {
        H8: "H8 CA / H7 CQ SJ SQ SK",
        SK: "SK CA / H7 CQ SJ SQ H8",
      },
      why: {
        H8: "마지막 턴에 민준이 ♥7을 내면 ♠K로는 이길 수 없어요. 아껴 둔 ♠K까지 네 장을 내줘요.",
        SK: "뒤에 낼 민준은 ♣A를 따라 내야 해서 이 턴을 이겨요. 그러면 민준에게는 ♥7만 남아요. ♠K는 남은 ♠ 가운데 가장 높아도 ♥7을 이기지 못하지만, ♥8은 이겨요. 그래서 ♠K를 버리고 ♥8로 마지막 턴의 세 장을 얻어요.",
      },
    },
  ],
  win: [
    {
      concept: "win",
      answer: "SA",
      game: {
        hands: [
          "SA DJ H4 CJ S5 C8 JK D2 D9 C10",
          "D4 SQ D10 H6 S4 H9 C9 S6 HA DK",
          "C3 D7 HJ C4 C6 H2 CQ S8 H5 C7",
          "S2 CA DQ D5 H7 SJ H8 DA CK SK",
          "C5 S10 S7 H3 D3 S9 D6 HQ D8 H10",
        ],
        kitty: "HK C2 S3",
        declarer: 0,
        goal: "D13",
        buried: "H4 HK C2",
        friend: "DA",
        tricks: [
          "S3 S4 S8 SJ S7",
          "CA C5 C8 C9 C3",
          "DA D3 D2 D4 D7",
          "DQ D6 D9 DK HJ",
          "S6 CQ SK S9 S5",
          "S2 S10 JK SQ H2",
          "C10 D10 C4 CK H10",
          "HA H5 H7 HQ",
        ],
      },
      lines: {
        SA: "SA / DJ H6 C6 D5 D8 / CJ H9 C7 H8 H3",
        DJ: "DJ / CJ H6 C6 D5 D8 / H3 SA H9 C7 H8",
        CJ: "CJ / H6 C6 H8 H3 DJ / SA H9 C7 D5 D8",
      },
      why: {
        SA: "마이티로 이기고 기루다 ◆J를 남겨요. 다음 턴에 ◆J를 내면 지호의 ◆5와 하린의 ◆8이 나와서, 마지막에는 ♣J에 간을 칠 사람이 없어요.",
        DJ: "이번 턴에 얻는 점수는 ♠A로 이길 때와 같아요. 하지만 하린의 ◆8을 나오게 할 ◆J가 없어서, 다음에 낼 ♣J를 하린이 간을 쳐 가져가요.",
        CJ: "이길 수 있는 턴을 민준의 ♥A에 내줘서 점수 카드 세 장을 잃어요.",
      },
    },
    {
      concept: "win",
      answer: "C7",
      game: {
        hands: [
          "C4 CQ C3 DQ C7 D4 CA D5 SK CJ",
          "D10 C2 S3 CK S7 DA SQ H6 C10 H4",
          "H10 JK H7 D7 HA S8 C8 HQ H9 DK",
          "D6 HJ SJ SA H8 H2 S5 HK C6 S2",
          "D2 H3 C9 D3 S4 C5 D8 H5 S9 DJ",
        ],
        kitty: "D9 S6 S10",
        declarer: 0,
        goal: "C14",
        buried: "SK S6 S10",
        friend: "SA",
        tricks: [
          "D4 D10 DK SA D2",
          "H2 H3 C3 H4 JK",
          "HA H8 H5 C4 H6",
          "CA C2 C8 C6 C5",
          "CQ CK H10 S2 C9",
          "DA D7 D6 DJ D5",
          "S3 S8 SJ S4 DQ",
          "S5 S9",
        ],
      },
      lines: {
        C7: "C7 S7 H7 / CJ C10 H9 HJ D3 / D9 SQ HQ HK D8",
        CJ: "CJ S7 H7 / D9 C10 HQ HJ D3 / SQ H9 HK D8 C7",
        D9: "D9 S7 H7 / D3 C7 C10 HQ HJ / SQ H9 HK D8 CJ",
      },
      why: {
        C7: "뒤에 낼 민준은 ♠를 따라 내야 하고 서연에게는 기루다가 없어서, ♣7로도 이겨요. 다음 턴에 ♣J를 내면 민준의 ♣10이 나와서, 마지막에는 ◆9에 간을 칠 사람이 없어요.",
        CJ: "이번 턴은 이기지만 민준의 ♣10을 나오게 할 카드가 없어졌어요. 다음에 낼 ◆9에 민준이 ♣10으로 간을 쳐요.",
        D9: "이길 수 있는 턴을 하린의 ♠9에 내줘요. 다음 턴에 내가 ♣7로 간을 치면 민준이 ♣10으로 더 높게 간을 쳐요. ♣J로 간을 치면 그 턴은 이기지만, 마지막에 남은 ♣7이 ♣10에 져요.",
      },
    },
    {
      concept: "win",
      answer: "H6",
      game: {
        hands: [
          "H2 DK H6 D3 C9 D4 D10 DJ C8 D8",
          "C4 S6 C5 SQ H9 JK D2 C3 S3 S7",
          "D5 S5 S2 S4 H8 CQ SK D7 S8 H5",
          "HK D6 D9 H4 HQ DQ CA S9 C7 CK",
          "DA H10 HJ C6 S10 SJ C2 H7 SA C10",
        ],
        kitty: "HA H3 CJ",
        declarer: 0,
        goal: "D13",
        buried: "H2 D3 H3",
        friend: "SA",
        tricks: [
          "HA H9 H5 H4 H10",
          "DK D2 D5 D6 DA",
          "C2 C8 C3 CQ CK",
          "S9 S10 D4 S3 S2",
          "DJ C4 D7 DQ SA",
          "C6 C9 C5 S4 CA",
          "C7 C10 CJ JK SK",
          "S6 S5 D9 SJ",
        ],
      },
      lines: {
        H6: "H6 / HQ H7 D8 S7 H8 / D10 SQ S8 HK HJ",
        D10: "D10 / H6 SQ H8 HQ H7 / HK HJ D8 S7 S8",
        D8: "D8 / HQ H7 H6 SQ H8 / HK HJ D10 S7 S8",
      },
      why: {
        H6: "이 턴에 실린 점수는 ♠J 한 장뿐이라 이기지 않고 ♥6을 버려요. 이제 나에게는 ♥가 없어서, 지호가 ♥Q를 내면 ◆8로 간을 쳐요. 마지막 턴은 하나 남은 기루다 ◆10으로 이겨요.",
        D10: "◆10으로 이기면 선이 나에게 와서, ♥6이나 ◆8을 먼저 내야 해요. 어느 쪽을 내도 뒤 두 턴 가운데 하나는 야당이 가져가요.",
        D8: "◆8은 지호의 ◆9보다 낮아서 이기지도 못하고 기루다만 한 장 잃어요. 다음 턴에는 ♥6으로 ♥를 따라 내야 해서 지호의 ♥Q에 져요.",
      },
    },
  ],
  joker: [
    {
      concept: "win",
      answer: "SQ",
      game: {
        hands: [
          "D9 HA H4 CQ JK SQ H6 SJ D7 H9",
          "S7 SK D6 DK C10 S9 S3 C9 H5 H2",
          "C5 D3 C6 S5 H10 H3 C3 D10 CK D8",
          "C7 S6 HJ SA S10 D5 HQ H7 H8 CJ",
          "DQ S4 C2 DJ C8 D4 DA C4 S8 CA",
        ],
        kitty: "D2 S2 HK",
        declarer: 4,
        goal: "D13",
        buried: "S4 S8 S2",
        friend: "SA",
        tricks: [
          "CA CQ C9 C3 CJ",
          "DA D7 D6 D3 D5",
          "DQ D9 DK D8 SA",
          "S6 C2 SJ S3 S5",
          "HA H2 H10 H7 HK",
          "H4 H5 H3 H8 C4",
          "C7 C8 H6 C10 C5",
          "S7 C6 S10 D2",
        ],
      },
      lines: {
        JK: "JK / H9 S9 D10 HJ DJ / D4 SQ SK CK HQ",
        SQ: "SQ / D4 JK SK D10 HJ / H9 S9 CK HQ DJ",
      },
      why: {
        JK: "점수 카드 한 장짜리 턴에 조커를 써 버렸어요. 남은 ♥9와 ♠Q로는 이길 수 없어요. 다음 턴에 서연이 ◆10으로 간을 쳐도 하린이 ◆J로 더 높게 간을 쳐서, 두 턴을 하린이 모두 가져가요.",
        SQ: "♠를 따라 내야 해서 ♠Q와 조커만 낼 수 있어요. 지금은 ♠10 한 장만 실린 턴이라 ♠Q까지 두 장을 줘요. 다음 턴에 조커를 내면 점수 카드 세 장을 얻어요. 마지막 턴은 하린의 ◆J에 지지만, 조커를 지금 쓸 때보다 여당이 두 장을 덜 얻어요.",
      },
    },
    {
      concept: "joker",
      answer: "JK",
      game: {
        hands: [
          "D3 JK D8 H10 DK S3 SJ H6 S6 H8",
          "HQ DA CA HK C7 D4 S2 H5 HJ S10",
          "SK CQ S5 C9 HA H2 C2 C8 H9 D10",
          "H7 S9 D7 SA S4 C3 D2 S7 C6 H3",
          "S8 C10 H4 C5 D6 C4 CK DJ D5 SQ",
        ],
        kitty: "DQ CJ D9",
        declarer: 1,
        goal: "H13",
        buried: "S2 D4 S10",
        friend: "SA",
        tricks: [
          "DA D10 D2 D5 D3",
          "CA C2 C3 C4 H10",
          "S3 H5 S5 S4 S8",
          "HK HA SA H4 H6",
          "H7 C5 H8 HJ H2",
          "C7 C8 C6 C10 SJ",
          "D6 D8 D9 H9 D7",
          "C9 H3 CK",
        ],
      },
      lines: {
        JK: "JK CJ / DK DQ CQ S7 DJ / S6 HQ SK S9 SQ",
        DK: "DK CJ / S7 SQ JK HQ SK / S6 DQ CQ S9 DJ",
        S6: "S6 CJ / S7 SQ JK DQ SK / DK HQ CQ S9 DJ",
      },
      why: {
        JK: "조커를 쓴 뒤 남는 ◆K로 한 턴을 더 이길 수 있어서 지금 써요. 조커로 이기면 선이 나에게 와요. ◆K는 남은 ◆ 가운데 가장 높고, ◆가 있는 민준은 ◆Q를 따라 내야 해서 간을 치지 못해요. 두 턴을 이어서 이겨요.",
        DK: "여당인 지호가 간을 쳐서 이긴 턴에 ◆K까지 실어 줘요. 다음 턴은 조커로 이기지만, 마지막 턴은 다시 여당이 가져가요.",
        S6: "다음 턴은 조커로 이기지만 ◆K가 마지막까지 남아요. 그때는 민준에게 ◆가 없어서 ♥Q로 간을 쳐 가져가요.",
      },
    },
  ],
  call: [
    {
      concept: "call",
      standard: true,
      answer: "JK>D",
      game: {
        hands: [
          "SQ JK HJ CA DK D9 DA C9 S9 C7",
          "SK HQ DJ SJ H7 D10 S10 S8 H8 HK",
          "S3 S6 D6 C2 H9 C3 H5 D2 CJ D3",
          "H6 D7 C10 D8 S7 H4 DQ S4 S5 SA",
          "HA C6 H3 C5 CK C8 CQ S2 C4 D5",
        ],
        kitty: "H2 D4 H10",
        declarer: 4,
        goal: "C13",
        buried: "S2 D4 D5",
        friend: "SA",
        tricks: [
          "HA HJ H7 H5 H4",
          "CK CA S8 C2 SA",
          "S4 H2 S9 S10 S3",
          "H8 H9 H6 H10 C7",
          "DA D10 D2 D7 C4",
          "CQ C9 DJ C3 C10",
          "C8 D9 SJ CJ S5",
          "D3 D8 H3 DK HQ",
        ],
      },
      lines: {
        "JK>S": "JK>S SK S6 S7 C5 / SQ HK D6 DQ C6",
        "JK>D": "JK>D SK D6 DQ C5 / SQ HK S6 S7 C6",
        "JK>H": "JK>H HK S6 S7 C5 / SQ SK D6 DQ C6",
        "JK>C": "JK>C SK S6 S7 C5 / SQ HK D6 DQ C6",
      },
      why: {
        "JK>S":
          "민준의 ♠K는 얻지만 지호는 ♠7을 내고 ◆Q를 남겨요. 마지막 턴에 하린이 그 ◆Q까지 가져가요.",
        "JK>D":
          "하린은 기루다가 두 장이라 무엇을 불러도 마지막 턴은 하린이 이겨요. 그래서 지금 점수를 많이 얻어야 해요. ◆를 부르면 지호는 ◆Q를 낼 수밖에 없고, 민준도 남은 카드가 모두 점수 카드라 두 장을 얻어요.",
        "JK>H":
          "민준의 ♥K는 얻지만 지호는 ♠7을 내고 ◆Q를 남겨요. 마지막 턴에 하린이 그 ◆Q까지 가져가요.",
        "JK>C":
          "하린의 ♣가 한 장 나오지만 한 장이 더 남아서 마지막 턴은 그대로 하린이 이겨요. 지호는 ◆Q를 남겼다가 그때 내요.",
      },
    },
    {
      concept: "call",
      answer: "JK>H",
      game: {
        hands: [
          "D7 S3 HQ H7 JK S6 CQ SJ H6 H4",
          "S9 C3 H10 DQ D10 C10 C7 CJ C8 DK",
          "H3 CA SK HA DJ H5 HJ SQ D9 DA",
          "S7 D4 S2 D2 S10 C6 CK D5 H2 S4",
          "D3 D8 C5 H8 HK C2 S5 H9 C4 SA",
        ],
        kitty: "D6 S8 C9",
        declarer: 2,
        goal: "H13",
        buried: "SK SQ S8",
        friend: "SA",
        tricks: [
          "CA C6 C2 CQ C3",
          "DA D2 D3 D7 D10",
          "HA H2 H8 H4 H10",
          "HJ S2 H9 HQ C7",
          "S3 S9 H3 S4 S5",
          "D6 D4 D8 H6 DQ",
          "S6 C8 H5 S7 SA",
          "C4 H7 C10 C9 CK",
        ],
      },
      lines: {
        "JK>S": "JK>S CJ D9 S10 C5 / SJ DK DJ D5 HK",
        "JK>D": "JK>D DK D9 D5 C5 / SJ CJ DJ S10 HK",
        "JK>H": "JK>H CJ D9 D5 HK / SJ DK DJ S10 C5",
        "JK>C": "JK>C CJ D9 S10 C5 / SJ DK DJ D5 HK",
      },
      why: {
        "JK>S":
          "지호의 ♠10은 나오지만, 그 카드는 어차피 ♠J보다 낮아요. 하린이 ♥K를 남겼다가 마지막 턴에 ♠J를 간으로 잡아요.",
        "JK>D":
          "민준의 ◆K는 얻지만 하린이 ♥K를 남겨요. 마지막 턴에 하린이 간을 쳐서 가져가요.",
        "JK>H":
          "마지막에 낼 ♠J를 이길 수 있는 카드는 하린의 기루다 ♥K뿐이에요. ♥를 부르면 하린은 ♥K를 내야 해요. 그 뒤로는 ♠J가 가장 세서 마지막 턴도 이겨요.",
        "JK>C":
          "하린에게는 ♣5가 있어서 ♥K 대신 그것을 내요. 마지막 턴에 하린이 ♥K로 간을 쳐서 가져가요.",
      },
    },
  ],
};

export const ENDGAME_STEP_DATA = new Map<Step, EndProblem>();

/** 다섯 손을 보이고 낼 카드를 묻는 쪽(초급 4 lead-lessons.ts도 쓴다) */
export function openQuiz(
  problem: Omit<EndProblem, "concept">,
  friendCard = false,
): Step {
  const { game, lines, why, answer, run } = problem;
  const moves = Object.keys(lines);
  const at = moves.indexOf(answer);
  // 어느 단원이든 첫 퀴즈를 그릴 때 모든 단원의 보기와 정답을 읽는다(lazy-lesson.ts). 그때 판을 두지 않게, 판이 있어야 하는
  // 물음·표·풀이는 그 쪽을 그릴 때 만든다
  const question = once(() => questionOf(problem));
  const record = once(() => openRecord(game, friendCard));
  const outcomes = once(() =>
    moves.map((m) => ({
      text: `${why[m]} ${resultLine(game, lines[m] as string, run)}`,
      record: lineRecord(game, lines[m] as string),
    })),
  );
  return {
    kind: "quiz",
    options: moves.map(moveLabel),
    answer: at,
    get question() {
      return question();
    },
    get record() {
      return record();
    },
    get explain() {
      return outcomes()[at]?.text as string;
    },
    get outcomes() {
      return outcomes();
    },
  };
}

function quizStep(problem: EndProblem): Step {
  const step = openQuiz(problem);
  ENDGAME_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 설명 ---------- */

export const ENDGAME_EXAMPLES: Record<ExampleKey, EndExample> = {
  first: {
    answer: "S8",
    game: {
      hands: [
        "S6 D10 S10 SJ DA H5 CA H2 S8 H3",
        "SK H7 D2 HQ S3 S2 C2 C5 H8 C6",
        "D5 D9 DQ S5 CJ DJ H4 SA CQ C10",
        "S7 S4 D8 C8 H6 D6 D4 SQ HA C7",
        "D3 DK JK S9 CK D7 HJ C3 C9 H10",
      ],
      kitty: "HK C4 H9",
      declarer: 0,
      goal: "S13",
      buried: "C4 H2 H3",
      friend: "JK",
      tricks: [
        "CA C2 C10 C7 CK",
        "SJ SK SA S4 JK",
        "D3 D10 D2 DJ D4",
        "D5 D6 D7 DA C5",
        "S10 S2 S5 SQ S9",
        "HA H10 H5 HQ H4",
        "H6 HJ H9 H7 D9",
        "C3 S6 C6 CJ C8",
      ],
    },
    lines: {
      S8: "S8 S3 DQ S7 C9 / HK H8 CQ D8 DK",
      HK: "HK H8 DQ S7 C9 / D8 DK S8 S3 CQ",
    },
  },
  mate: {
    answer: "DQ",
    game: {
      hands: [
        "H5 DQ D9 DJ S8 C9 S2 CA SQ S3",
        "SJ C4 H2 DK S6 S5 S9 S10 DA JK",
        "C7 H9 S4 C3 H8 D10 D2 SA CJ D8",
        "H6 D3 HQ SK S7 C8 D7 H3 D5 D4",
        "H10 HK HA CQ CK C6 C5 HJ H7 H4",
      ],
      kitty: "D6 C10 C2",
      declarer: 1,
      goal: "S14",
      buried: "H2 C2 C4",
      friend: "SA",
      tricks: [
        "D6 D2 D7 H4 D9",
        "CA JK CJ C8 C5",
        "S5 S4 S7 C6 S8",
        "H5 S6 H8 H3 H7",
        "S9 SA SK H10 S2",
        "C3 D3 CQ C9 DA",
        "SJ D10 D4 HJ SQ",
        "DJ DK D8 D5 HK",
        "C10 C7 H6 CK",
      ],
    },
    lines: { DQ: "DQ / HA S3 S10 H9 HQ", S3: "S3 / DQ S10 H9 HQ HA" },
  },
  pass: {
    answer: "C7",
    game: {
      hands: [
        "CA C2 HQ S10 D3 C4 HK DJ DA JK",
        "D10 H2 CJ S3 H5 H7 SK C8 D9 CQ",
        "HJ H3 DK D8 H4 S2 D7 S6 HA S7",
        "S9 H9 CK C6 C10 S4 H10 D2 C9 SA",
        "SJ DQ C3 D5 S8 S5 SQ H8 H6 D4",
      ],
      kitty: "C5 D6 C7",
      declarer: 0,
      goal: "D13",
      buried: "C2 C4 S10",
      friend: "SA",
      tricks: [
        "CA C8 D7 C6 C3",
        "S2 S4 S5 D3 S3",
        "JK>D D9 D8 D2 D4",
        "DA D10 DK S9 D5",
        "DJ H2 H3 H9 DQ",
        "S8 D6 SK S6 SA",
        "C9 H6 C5 CJ HJ",
        "H5 H4 H10 H8 HQ",
      ],
    },
    lines: {
      HK: "HK H7 HA C10 SJ / S7 CK SQ C7 CQ",
      C7: "C7 CQ S7 CK SJ / C10 SQ HK H7 HA",
    },
  },
  last: {
    answer: "D7",
    game: {
      hands: [
        "C4 H3 S8 S9 D5 S5 DA HQ JK S4",
        "C2 CJ DJ HK C8 S6 H2 DQ SA H9",
        "H6 H10 S7 H4 C6 SJ C10 D3 HA S3",
        "SQ CQ D6 C9 S10 HJ CK H7 D9 D2",
        "SK D8 C5 DK C7 H8 S2 D10 D4 H5",
      ],
      kitty: "D7 CA C3",
      declarer: 0,
      goal: "S13",
      buried: "H3 HQ C3",
      friend: "SA",
      tricks: [
        "CA CJ C6 C9 C5",
        "JK>S SA S3 S10 S2",
        "S9 S6 SJ SQ SK",
        "D4 D5 DJ D3 D2",
        "C2 C10 CQ C7 DA",
        "S8 DQ S7 D6 H5",
        "C4 C8 H4 CK D10",
        "H7 H8 S4 HK H6",
      ],
    },
    lines: {
      S5: "S5 H2 H10 D9 D8 / D7 H9 HA HJ DK",
      D7: "D7 H2 H10 D9 DK / D8 S5 H9 HA HJ",
    },
  },
  dump: {
    answer: "H8",
    game: {
      hands: [
        "D6 S4 H8 S5 CJ S9 H4 JK DK SK",
        "HK C4 SJ D2 D5 C2 HQ SA D7 DQ",
        "D8 H10 H6 C9 DA D10 DJ CQ C6 SQ",
        "C10 H7 S7 C8 HJ C5 D4 H5 S6 H2",
        "H9 CK D3 S10 C3 D9 S8 S3 CA HA",
      ],
      kitty: "H3 C7 S2",
      declarer: 0,
      goal: "S13",
      buried: "CJ C7 D6",
      friend: "DA",
      tricks: [
        "H3 HQ H6 H2 HA",
        "C3! JK C4 C6 C8",
        "D4 D9 DK D2 D10",
        "SK SA DA S6 S3",
        "D8 S7 D3 S9 D5",
        "S5 SJ SQ C5 S8",
        "C9 C10 CK S2 C2",
        "H4 HK H10 HJ H9",
        "D7 DJ H5 S10",
      ],
    },
    lines: { S4: "S4 / CA H8 DQ CQ H7", H8: "H8 / CA S4 DQ CQ H7" },
  },
  // 고른 판에서 끝까지 손에 남던 ♠K와 ♠Q를 서로 바꿨다. 뒤 문제의 정답 ♠K를 그대로 베낄 수 없게 하려는 것이다
  points: {
    answer: "SQ",
    game: {
      hands: [
        "H6 C2 C9 DA H8 HQ SQ S9 S6 C4",
        "D7 C10 S10 SK D3 JK S2 C7 C5 D4",
        "H7 CA S7 HK H2 H4 SA C8 C3 S8",
        "S3 H5 HJ CJ DK C6 DJ HA SJ D8",
        "DQ H9 H3 D10 D2 D5 S5 CQ CK S4",
      ],
      kitty: "D9 H10 D6",
      declarer: 2,
      goal: "H13",
      buried: "D6 D9 S7",
      friend: "JK",
      tricks: [
        "CA C6 CQ C2 C10",
        "HK HA H3 H6 JK",
        "S2 S8 SJ S4 S6",
        "S3 S5 S9 S10 SA",
        "H10 HJ H9 H8 D3",
        "D8 D2 DA D4 H2",
        "H7 H5 D5 HQ C5",
        "C4 C7 C3 CJ CK",
        "D10",
      ],
    },
    lines: {
      C9: "C9 D7 H4 DJ / C8 DK DQ SQ SK",
      SQ: "SQ D7 H4 DJ / C8 DK DQ C9 SK",
    },
  },
  win: {
    answer: "H7",
    game: {
      hands: [
        "HK S8 H2 C6 SJ H7 S4 JK D3 CK",
        "S5 D7 D6 C8 HA DQ D4 CA H5 D9",
        "C2 DK H6 DJ SQ C4 C5 CJ S3 H3",
        "D10 SK C3 C9 S6 CQ D2 HJ C10 D5",
        "S7 S10 C7 S2 SA S9 D8 H9 H8 HQ",
      ],
      kitty: "H10 H4 DA",
      declarer: 1,
      goal: "D13",
      buried: "S5 C8 H4",
      friend: "SA",
      tricks: [
        "HA H3 HJ H8 H2",
        "CA C2 C3 C7 JK",
        "S4 D4 S3 S6 S10",
        "DA DJ D2 D8 D3",
        "DQ DK D5 SA C6",
        "S2 S8 D6 SQ SK",
        "D9 C4 D10 S7 SJ",
        "C9 S9 CK D7 C5",
        "H5 H6 C10 H9",
      ],
    },
    lines: { HK: "HK / H7 H10 CJ CQ HQ", H7: "H7 / HQ HK H10 CJ CQ" },
  },
  joker: {
    answer: "JK",
    game: {
      hands: [
        "C8 H6 S4 JK C3 S7 H3 D9 H9 HJ",
        "S10 C7 H8 C4 S3 S9 D5 H10 H4 DA",
        "CA D6 HA SQ C9 SJ CQ DK CK DQ",
        "DJ D4 S8 C6 C5 S5 CJ C2 D8 HQ",
        "S2 D3 H2 HK SK D7 S6 H7 H5 SA",
      ],
      kitty: "D10 C10 D2",
      declarer: 2,
      goal: "C13",
      buried: "SQ SJ D2",
      friend: "SA",
      tricks: [
        "HA HQ H2 H3 H4",
        "CA C2 S2 C3 C4",
        "CK C5 D3 C8 C7",
        "CQ C6 H5 S4 S3",
        "C10 CJ SA H6 D5",
        "S6 S7 S9 C9 S5",
        "D6 D8 D7 D9 DA",
        "H8 D10 DJ HK",
      ],
    },
    lines: {
      JK: "JK / HJ H10 DQ D4 H7 / H9 S10 DK S8 SK",
      H9: "H9 / H7 JK H10 DQ D4 / HJ S10 DK S8 SK",
      HJ: "HJ / H7 JK H10 DQ D4 / H9 S10 DK S8 SK",
    },
  },
  call: {
    answer: "JK>S",
    game: {
      hands: [
        "C3 CA S7 JK D8 D10 H9 C8 C4 S9",
        "S2 C7 HQ C5 CQ D5 H8 C9 DJ H10",
        "CJ HK S4 S6 SQ DA S5 HJ D7 H4",
        "H2 DQ S10 H5 D6 H7 H3 C10 C6 D9",
        "C2 S8 D4 H6 D2 SJ SA DK SK S3",
      ],
      kitty: "CK HA D3",
      declarer: 4,
      goal: "S13",
      buried: "C2 CK H6",
      friend: "DA",
      tricks: [
        "HA H9 H8 H4 H2",
        "SA S7 S2 S4 S10",
        "SK S9 C5 S5 H3",
        "SJ C3 D5 S6 H5",
        "S8 C4 C7 SQ C10",
        "D7 D9 DK D8 DJ",
        "D2 D10 C9 DA D6",
        "CJ C6 D3 CA CQ",
      ],
    },
    lines: {
      "JK>S": "JK>S H10 HJ H7 S3 / C8 HQ HK DQ D4",
      "JK>D": "JK>D H10 HJ DQ D4 / C8 HQ HK H7 S3",
      "JK>H": "JK>H H10 HJ H7 D4 / C8 HQ HK DQ S3",
      "JK>C": "JK>C H10 HJ DQ D4 / C8 HQ HK H7 S3",
    },
  },
};

/** 설명 쪽의 표: 다섯 손과, 설명이 권하는 카드부터 판 끝까지를 함께 보인다 */
export function exampleRecord(
  { game, lines, answer }: EndExample,
  friendCard = false,
): TrickRecord {
  const played = lineRecord(game, lines[answer] as string);
  return { ...openRecord(game, friendCard), tricks: played.tricks };
}
const shownRecord = (key: ExampleKey) => exampleRecord(ENDGAME_EXAMPLES[key]);

const endOf = (key: ExampleKey, move: string) => {
  const { game, lines } = ENDGAME_EXAMPLES[key];
  return resultLine(game, lines[move] as string);
};

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "다섯 손이 모두 보일 때",
      body: [
        "두세 턴만 남으면 남은 카드가 몇 장 되지 않아서, 판 끝까지 따져 볼 수 있어요. 누가 무엇을 들었는지까지는 다 알 수 없을 때가 많으니, 먼저 다섯 사람의 손을 모두 보고 따지는 연습을 해요.",
        "표 맨 위 「손」 줄이 다섯 사람에게 남은 카드예요. 이름 아래에는 주공·프렌드·야당이 적혀 있어요. 주공과 프렌드가 한편인 여당이에요.",
        "표 위의 「여당 9장」은 여당이 지금까지 얻은 점수 카드예요. 주공이 묻은 점수 카드도 들어 있어요.",
        "카드는 선부터 표의 오른쪽으로 차례로 내고, 하린 다음은 나예요. 이번 턴에 이미 나온 카드는 「손」 줄 아래에 따로 보여 줄게요. 그 줄의 빈칸은 아직 내지 않은 사람이에요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
      ],
      record: openRecord(ENDGAME_EXAMPLES.first.game),
    },
    {
      kind: "explain",
      title: "끝까지 읽는 차례",
      body: [
        "**먼저 여당에게 몇 장이 더 필요한지 세요.** 앞에서 본 판은 공약 13에 9장이라 4장이 더 필요해요. 나는 주공이고 내가 선이에요.",
        "**그다음 내가 낼 수 있는 카드마다, 누가 이기고 누가 다음 선이 되는지 판 끝까지 따라가요.** 다른 사람도 모두 자기 편에 가장 좋은 카드를 낸다고 봐요.",
        `기루다 ♠8부터 내면 아래 표처럼 흘러요. 왼쪽 숫자는 몇 번째 턴인지, 노란 테두리는 그 턴을 이긴 카드예요. 9턴에 1장, 10턴에 3장을 얻어요. ${endOf("first", "S8")}`,
        `♥K부터 내면 ♥가 없는 지호가 ♠7로 간을 쳐서 이겨요. 나는 마지막 턴만 이겨요. ${endOf("first", "HK")}`,
        "**여당이면 공약을 지키는 카드를, 야당이면 공약을 지키지 못하게 하는 카드를 골라요.**",
      ],
      record: shownRecord("first"),
    },
    {
      kind: "explain",
      title: "남은 카드 가운데 가장 센 카드",
      body: [
        "카드가 센지는 숫자가 아니라 **누구 손에 무엇이 남았는지**로 정해져요. 더 높은 카드가 모두 나갔으면 9나 8도 이겨요. 같은 무늬에 더 높은 카드가 남았으면 Q나 K도 져요. 한 무늬에 남은 카드 가운데 가장 센 카드가 앞에서 배운 **탑**이에요.",
        "기루다도 봐야 해요. 그 무늬가 없는 사람에게 기루다가 남았으면, 그 사람이 간을 쳐서 이길 수 있어요.",
        "앞에서 본 판에서 ♠8은 남은 기루다 가운데 가장 높아요. ♠8을 내면 민준의 ♠3과 지호의 ♠7도 함께 나와서, 다음에 낼 ♥K에 간을 칠 사람이 없어져요.",
        "이렇게 가장 센 카드로 이기면서, 다음에 낼 카드를 이길 수 있는 카드까지 나오게 할 수 있어요. 그래서 **이번 턴에 이기는지와 함께, 다음에 낼 카드가 이기게 되는지**를 봐요.",
        "문제에서 카드를 고르면 이어지는 판을 표로 보여 줄게요. 그 표의 맨 위에는 턴마다 이긴 편과, 그 편이 얻은 점수 카드 수를 적어요.",
      ],
      record: shownRecord("first"),
    },
    ...ENDGAME_PROBLEMS.top.map(quizStep),
    {
      kind: "explain",
      title: "같은 편에게 맡기기",
      body: [
        "턴은 이긴 사람의 편이 가져가요. **같은 편이 이기고 있고 뒤에 뒤집을 사람이 없으면 내가 이길 필요가 없어요.**",
        "그때는 이길 수 있는 카드를 남기고 점수 카드를 실어요. 실은 점수 카드는 바로 우리 편 것이 되고, 이길 수 있는 카드는 다음 턴에도 쓸 수 있어요.",
        `이 판에서 나는 야당이고, 같은 야당인 하린이 ♣K로 이기고 있어요. 나는 마지막 차례이고, 표의 「손」 줄은 내가 카드를 내기 전의 모습이에요. ◆Q를 실으면 아래 표처럼 흘러요. 마지막 턴에 ♠3은 민준의 ♠10에 지지만, ◆Q는 이미 야당이 얻었어요. ${endOf("mate", "DQ")}`,
        `기루다 ♠3으로 내가 이기면 ◆Q가 손에 남아요. 마지막 턴에 민준이 그 ◆Q까지 네 장을 가져가요. ${endOf("mate", "S3")}`,
      ],
      record: shownRecord("mate"),
    },
    ...ENDGAME_PROBLEMS.mate.map(quizStep),
    {
      kind: "explain",
      title: "같은 편에게 선 넘기기",
      body: [
        "턴을 이긴 사람이 다음 선이 돼요. **같은 편이 이기면 그 사람이 다음 선이에요.** 그래서 내가 선일 때 낮은 카드를 내고 같은 편이 이기게 하면, 선을 같은 편에게 넘길 수 있어요.",
        "**내 카드로는 이기기 어렵고 같은 편에게 이어서 이길 카드가 있을 때** 넘겨요. 같은 편이 상대편보다 높은 카드를 가진 무늬나, 같은 편만 간을 칠 수 있는 무늬를 내요.",
        `이 판에서 나는 여당이고 내가 선이에요. ♣7을 내면 같은 여당인 지호가 ♣K로 이겨서 선이 돼요. 남은 ♣는 지호의 ♣10뿐이고 남은 기루다도 없어서, 지호가 마지막 턴까지 이겨요. ${endOf("pass", "C7")}`,
        `♥K를 내면 서연의 ♥A에 져요. 선이 야당에게 넘어가서 지호의 ♣K와 ♣10은 이길 기회가 없어요. ${endOf("pass", "HK")}`,
      ],
      record: shownRecord("pass"),
    },
    ...ENDGAME_PROBLEMS.pass.map(quizStep),
    {
      kind: "explain",
      title: "막판에 남는 물패",
      body: [
        "사람들은 점수 카드를 아껴 두는 때가 많아서, **마지막 턴에는 점수가 많이 모이기 쉬워요.** 이기는 카드부터 다 쓰고 물패를 마지막에 내면 상대편이 그 점수를 한꺼번에 쓸어 가요.",
        `이 판의 기루다는 ♠이고 내 ♠5가 하나 남은 기루다예요. ◆7부터 내면 하린이 이겨서 두 장을 가져가고, 마지막 턴은 ♠5로 내가 이겨요. ${endOf("last", "D7")}`,
        `♠5부터 내면 한 장만 얻고, 마지막 턴에 ◆7이 져서 세 장을 내줘요. ${endOf("last", "S5")}`,
        "**어차피 질 카드라면 먼저 내고, 이기는 카드를 마지막 턴에 남겨요.** 남은 턴 가운데 한 번만 이길 수 있으면 점수가 많은 턴을 이겨야 해요.",
        "♠8부터 낸 앞의 판처럼, 센 카드를 먼저 내야 남은 카드까지 이기는 판도 있어요. 그래서 어느 쪽인지 끝까지 읽고 정해요.",
      ],
      record: shownRecord("last"),
    },
    ...ENDGAME_PROBLEMS.last.map(quizStep),
    {
      kind: "explain",
      title: "지는 턴에 버릴 카드",
      body: [
        "이길 수 없는 턴에는 카드를 한 장 버려요. **남은 턴에 쓸 카드를 먼저 정하고, 쓸 데가 없는 카드를 버려요.**",
        "숫자가 낮은 카드가 늘 쓸모없는 것은 아니에요. **기루다는 낮아도 간을 칠 수 있어요.** 점수 카드도 같은 무늬에 더 높은 카드가 없으면 이길 수 있어요.",
        `이 판의 기루다는 ♠이고, 하린이 ♠10으로 이기고 있어요. 내 ♠4는 그보다 낮아서 져요. ♥8을 버리면 ♠4가 하나 남은 기루다가 되어 마지막 턴을 이겨요. ${endOf("dump", "H8")}`,
        `♠4를 버리면 마지막에 남은 ♥8로는 이길 수 없어요. ${endOf("dump", "S4")}`,
      ],
      record: shownRecord("dump"),
    },
    ...ENDGAME_PROBLEMS.dump.map(quizStep),
    {
      kind: "explain",
      title: "점수 카드를 버릴 때",
      body: [
        "쓸 데가 없는 카드가 점수 카드일 때도 있어요. 그때는 **점수 카드를 버리고 낮은 카드를 남겨요.** 한 장을 내주는 대신 뒤 턴의 점수를 얻어요.",
        `이 판의 기루다는 ♥이고 나는 야당이에요. 뒤에 낼 서연이 ♥4로 간을 쳐서 이 턴은 여당이 이겨요. 그러면 서연에게는 ♣8만 남아요. ♠Q를 버리고 ♣9를 남기면 마지막 턴에 그 ♣8을 이겨요. ${endOf("points", "SQ")}`,
        `♣9를 버리면 ♠Q로는 ♣8을 이길 수 없어요. ♠Q까지 네 장을 여당에게 내줘요. ${endOf("points", "C9")}`,
        "**점수 카드를 버려서 그 무늬를 손에서 없앨 수도 있어요.** 다음에 그 무늬가 나와도 따라 낼 카드가 없으니, 낮은 기루다로 간을 칠 수 있어요.",
      ],
      record: shownRecord("points"),
    },
    ...ENDGAME_PROBLEMS.points.map(quizStep),
    {
      kind: "explain",
      title: "이길 카드와 남길 카드",
      body: [
        "이 턴을 이길 카드가 여럿이면 가장 낮은 카드로 이기는 것이 정석이에요. 하지만 판 끝에서는 **무엇을 남기면 뒤 턴까지 이기는지**를 보고 골라요.",
        "낮은 카드로 이기고 높은 카드를 남길 때도 있고, 높은 카드로 이기고 낮은 기루다를 남길 때도 있어요. **남긴 카드를 다음에 내서, 내 마지막 카드를 이길 수 있는 카드를 나오게 할 수 있는지** 보세요.",
        "이길 카드가 있어도 이기지 않는 것이 좋을 때도 있어요. 이번 턴에 실린 점수가 적고, 그 카드를 남기면 점수가 많은 뒤 턴을 이길 때예요.",
        `이 판은 이기지 않는 것이 좋은 판이에요. ♥K로 이기면 두 장을 얻지만 ♥7이 남아서 마지막 턴에 네 장을 내줘요. ${endOf("win", "HK")}`,
        `♥7을 내면 하린의 ♥9에 한 장을 주고, 마지막 턴에 ♥K로 다섯 장을 얻어요. ${endOf("win", "H7")}`,
      ],
      record: shownRecord("win"),
    },
    ...ENDGAME_PROBLEMS.win.map(quizStep),
    {
      kind: "explain",
      title: "조커를 쓸 턴",
      body: [
        "표준 규칙에서는 조커를 마지막 턴에 낼 수 없어요. 그래서 **9턴까지 조커를 들고 있으면 9턴에는 반드시 조커를 내야 해요.** 세 턴이 남았으면 이번 턴과 다음 턴 가운데 하나를 골라 써요.",
        "두 가지를 봐요. **어느 턴에 점수가 더 많이 모이는지**, 그리고 **지금 조커를 쓰면 남는 두 장으로 더 이길 수 있는지**예요.",
        `이 판에서 지금 조커를 내면 하린의 ♥K를 이기고 선이 나에게 와요. 여당에게 남은 ♥는 하린의 ♥7뿐이고 기루다도 남지 않아서, ♥J와 ♥9로 뒤 두 턴까지 이겨요. ${endOf("joker", "JK")}`,
        `♥9를 내고 조커를 아끼면 이번 턴의 세 장을 여당이 가져가요. ${endOf("joker", "H9")}`,
        "반대로 이번 턴에 실린 점수가 적고 남는 두 장도 질 카드라면, 다음 턴까지 기다리는 것이 좋아요.",
      ],
      record: shownRecord("joker"),
    },
    ...ENDGAME_PROBLEMS.joker.map(quizStep),
    {
      kind: "explain",
      title: "조커로 부를 무늬",
      body: [
        "9턴에 내가 선이고 조커가 있으면 조커를 내면서 무늬를 하나 불러요. 부른 무늬는 표의 「선」 옆에 적어요. 마이티가 이미 나왔으면 이번 턴은 무엇을 불러도 이겨요. **부르는 무늬는 다른 사람이 무엇을 내고 무엇을 남기는지를 바꿔요.** 그 무늬가 있는 사람은 그 무늬를 내야 하니까요.",
        "**마지막에 낼 내 카드를 이길 수 있는 카드가 있으면, 그 카드의 무늬를 불러서 나오게 해요.**",
        `이 판에서 마지막에 낼 내 카드는 ♣8이고, 이것을 이길 수 있는 카드는 하린의 기루다 ♠3뿐이에요. ♠를 부르면 하린은 ♠3을 내야 해요. 그래서 마지막 턴도 내가 이겨요. ${endOf("call", "JK>S")}`,
        "무엇을 불러도 마지막 턴을 이길 수 없으면, **이번 턴에 점수 카드가 가장 많이 나오는 무늬**를 불러요. 그 무늬가 점수 카드뿐인 사람은 점수 카드를 내야 하지만, 낮은 카드도 있는 사람은 낮은 카드를 내고 점수 카드를 남겨요.",
      ],
      record: shownRecord("call"),
    },
    ...ENDGAME_PROBLEMS.call.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**더 필요한 점수부터 세요.** 그다음 내 카드마다 누가 이기고 누가 다음 선이 되는지 판 끝까지 따라가요.",
        "**내가 선이면** 남은 카드 가운데 가장 센 카드를 먼저 내서 다음 카드까지 이기게 할지, 질 카드를 먼저 내고 이기는 카드를 마지막에 남길지 비교해요. 내 카드로는 이기기 어렵고 같은 편에게 이어서 이길 카드가 있으면 선을 넘겨요.",
        "**같은 편이 이기고 있고 뒤에 뒤집을 사람이 없으면** 점수를 싣고 이기는 카드를 남겨요. **이길 수 없으면** 남은 턴에 쓸 데가 없는 카드를 버려요. 점수 카드라도 쓸 데가 없으면 버려요.",
        "**이길 카드가 있으면** 무엇을 남겨야 뒤 턴까지 이기는지 봐요. 실린 점수가 적고 뒤 턴에 점수가 많으면, 이기지 않고 그 카드를 남겨요.",
        "**표준 규칙에서는 조커를 늦어도 9턴에 써요.** 점수가 많이 모이는 턴인지, 쓴 뒤 남는 카드로 더 이길 수 있는지 봐요. 무늬를 부를 때는 내 마지막 카드를 이길 수 있는 카드를 나오게 하고, 그래도 마지막 턴을 이길 수 없으면 점수 카드가 가장 많이 나오는 무늬를 불러요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(answer-slots.ts) */
export const endgameLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: "endgame-open",
      title: "판 끝 읽기",
      summary:
        "다섯 손이 모두 보이는 마지막 두세 턴을 끝까지 따져 첫 카드 고르기",
    },
    buildSteps,
  );
