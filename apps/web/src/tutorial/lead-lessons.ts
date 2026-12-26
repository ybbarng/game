/*
 * 마이티 초급 4 「주공의 첫 턴과 기루다 빼기」 단원(docs/60-curriculum-mighty.md 초급 4). 첫 턴에 낼 카드(조커 프렌드) → 다섯 손을
 * 보고 끝까지 따지는 법 → 야당의 기루다 먼저 빼기 → 높은 기루다부터 → 다 빠졌으면 멈추기 → 기루다 A 프렌드 → 조커 프렌드와 마이티 →
 * 어느 방법을 쓸지 알리지 않는 섞인 문제 → 정리 차례다.
 *
 * 첫 턴 문제는 누가 무엇을 들었어도 규칙만으로 답이 정해지는 것만 묻는다. 나머지 문제는 세 턴이 남고 다섯 손이 보이는 판에서 공약을
 * 지키는 하나뿐인 카드를 고른다. 판과 풀이 표의 꼴은 고급 1(endgame-lessons.ts)과 같다. 판은 컴퓨터끼리 둔 판에서 골랐고, 정답이
 * 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import type { Card, Suit } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";

import {
  type EndExample,
  type EndScene,
  exampleRecord,
  lineRecord,
  openQuiz,
  openRecord,
  resultLine,
} from "./endgame-lessons";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import { type AsksStandard, asStandard } from "./standard-rules";

export const LEAD_LESSON_ID = "lead-trumps";

/** 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(lead-ideas-suite.ts) */
export type LeadConcept = "draw" | "high" | "stop" | "ace" | "back";

export interface LeadProblem extends EndScene {
  concept: LeadConcept;
  answer: string;
  why: Record<string, string>;
  /** 개념을 가르친 쪽 뒤가 아니라 섞인 문제(`MIXED_ORDER`)로 낸다 */
  mixed?: true;
}

/* ---------- 첫 턴 문제 ---------- */

/** 첫 턴 문제의 개념: 반드시 이기는 카드, 조커콜을 외칠 수 있는 사람, 내가 쥔 조커콜 카드 */
export type FirstConcept = "sure" | "caller" | "held";

export type FirstProblem = { kiruda: Suit; explain: string } & AsksStandard &
  (
    | { concept: "sure"; hand: readonly Card[]; choices: readonly Card[] }
    /** `decoy`는 기루다가 ♣일 때의 조커콜 카드 ♠3을 가진 사람 */
    | { concept: "caller"; joker: number; callCard: number; decoy: number }
    | { concept: "held"; choices: readonly Card[] }
  );

export const FIRST_PROBLEMS: readonly FirstProblem[] = [
  {
    concept: "sure",
    standard: true,
    kiruda: "S",
    hand: ["SA", "SK", "SJ", "S8", "S6", "DA", "D5", "HQ", "H9", "CK"],
    choices: ["DA", "SA", "CK"],
    explain:
      "기루다가 ♠이면 마이티는 ◆A예요. 마이티는 어떤 카드에도 지지 않아요. ♠A는 기루다라서 첫 턴의 선이 낼 수 없어요. ♣K는 ♣A에도 지고 간에도 져요. 반드시 이기는 카드가 늘 가장 좋은 첫 카드는 아니에요.",
  },
  {
    concept: "caller",
    kiruda: "H",
    joker: 4,
    callCard: 2,
    decoy: 3,
    explain:
      "기루다가 ♥이면 조커콜 카드는 ♣3이에요. 조커콜은 선만 외칠 수 있고, 둘째 턴의 선은 첫 턴을 이긴 사람이에요. ♣3을 가진 서연이 이겨야 외칠 수 있어요. ♠3은 이 판의 조커콜 카드가 아니에요. 그래서 민준이나 지호가 이기면 둘째 턴에는 외칠 사람이 없어요.",
  },
  {
    concept: "held",
    standard: true,
    kiruda: "C",
    choices: ["S3", "C3", "H3"],
    explain:
      "기루다가 ♣이면 조커콜 카드는 ♠3이에요. 그 카드가 내 손에 있으면 야당은 조커콜을 외칠 수 없어요. ♣3은 기루다가 ♣이 아닐 때의 조커콜 카드예요.",
  },
];

/* ---------- 다섯 손을 보이는 문제 ---------- */

export const LEAD_PROBLEMS: Record<LeadConcept, readonly LeadProblem[]> = {
  draw: [
    {
      concept: "draw",
      answer: "DJ",
      game: {
        hands: [
          "C10 D8 H3 JK C4 DQ C5 CQ DJ DA",
          "C8 CA S6 D10 S10 SQ SK H2 D5 C6",
          "S9 HJ S3 S7 D6 H5 D7 D4 CK CJ",
          "DK SJ S8 H8 D9 C2 D3 S2 H9 C7",
          "HK D2 HA S5 C9 H7 HQ H10 H6 SA",
        ],
        kitty: "S4 C3 H4",
        declarer: 0,
        goal: "D17",
        buried: "H3 S4 H4",
        friend: "SA",
        tricks: [
          "C3 C6 CJ C2 SA",
          "HA C4 H2 H5 H8",
          "S5 C5 S6 S3 S2",
          "CA CK C7 C9 JK",
          "DA D5 D4 D3 D2",
          "DQ D10 D6 DK H6",
          "S8 H7 D8 S10 S7",
        ],
      },
      lines: {
        C10: "C10 C8 D7 H9 H10 / S9 SJ HQ DJ SQ / CQ SK HJ D9 HK",
        CQ: "CQ C8 D7 H9 H10 / S9 SJ HQ C10 SQ / SK HJ D9 HK DJ",
        DJ: "DJ C8 D7 D9 H10 / C10 SQ S9 H9 HQ / CQ SK HJ SJ HK",
      },
      why: {
        C10: "♣가 없는 서연이 ◆7로 간을 쳐서 가져가요. 다음 턴은 ◆J로 이겨도, 마지막에 낸 ♣Q에 지호가 ◆9로 간을 쳐요.",
        CQ: "♣가 없는 서연이 ◆7로 간을 쳐서 가져가요. 지호의 ◆9도 남아서, 뒤 두 턴 가운데 한 턴은 또 져요.",
        DJ: "서연의 ◆7과 지호의 ◆9가 함께 나와서 야당에게 기루다가 없어요. 이제 간을 칠 사람이 없어서 ♣10과 ♣Q가 모두 이겨요.",
      },
    },
    {
      concept: "draw",
      mixed: true,
      answer: "S7",
      game: {
        hands: [
          "DK SK S7 H6 HK CA S4 SA DJ H4",
          "C4 HJ H5 D5 DA S5 DQ H10 H3 H2",
          "H8 C2 CJ S8 S9 D7 C3 C5 D6 SJ",
          "HQ D4 C8 S3 C7 H7 CQ S10 H9 C6",
          "D9 C10 D10 C9 SQ S2 D3 JK CK S6",
        ],
        kitty: "D2 HA D8",
        declarer: 0,
        goal: "S15",
        buried: "D2 H4 H6",
        friend: "DA",
        tricks: [
          "CA C4 C2 C6 C9",
          "HA H2 H8 H7 S2",
          "D3 D8 D5 D6 D4",
          "SA S5 S8 S3 JK",
          "D9 DJ DQ D7 S10",
          "C7 C10 S4 H3 C3",
          "SK H5 S9 C8 S6",
        ],
      },
      lines: {
        DK: "DK DA C5 H9 D10 / H10 CJ HQ SQ HK / CK S7 HJ SJ CQ",
        S7: "S7 DA SJ H9 SQ / H10 C5 HQ D10 HK / DK HJ CJ CQ CK",
        HK: "HK H10 CJ HQ SQ / D10 DK DA C5 H9 / HJ SJ CQ CK S7",
      },
      why: {
        DK: "하린이 ◆10을 따라 내고 ♠Q를 남겨요. 다음 턴에 그 ♠Q로 간을 쳐서 ♥K까지 가져가요.",
        S7: "♠7은 낮지만, ♠가 있는 서연과 하린은 하나뿐인 ♠J와 ♠Q를 내야 해요. 이 턴은 민준이 마이티 ◆A로 이겨요. 이제 간을 칠 사람이 없어서 ♥K와 ◆K가 모두 이겨요.",
        HK: "♥가 없는 하린이 ♠Q로 간을 쳐서 바로 가져가요.",
      },
    },
    {
      concept: "draw",
      answer: "HQ",
      game: {
        hands: [
          "D4 CJ DK S3 HA S6 HK S5 HQ JK",
          "DJ SA SQ C8 D3 H5 D10 D6 D8 C4",
          "D2 C6 S7 H6 CK H10 C2 S4 C9 H4",
          "D5 S10 SK D9 DQ H9 C7 S8 CQ C3",
          "S9 H3 CA HJ C5 C10 H2 SJ H7 S2",
        ],
        kitty: "DA H8 D7",
        declarer: 0,
        goal: "H16",
        buried: "CJ S3 D4",
        friend: "SA",
        tricks: [
          "DA D3 D2 D5 HJ",
          "S2 S5 SQ S4 SK",
          "C3! C5 JK C8 C9",
          "S7 S8 S9 S6 SA",
          "C4 C6 C7 C10 H8",
          "HA H5 H4 H9 H2",
          "HK D10 H6 D9 H3",
        ],
      },
      lines: {
        DK: "DK D6 H10 DQ SJ / C2 CQ CA D7 D8 / H7 HQ DJ CK S10",
        HQ: "HQ D6 H10 S10 H7 / DK D8 C2 DQ SJ / D7 DJ CK CQ CA",
        D7: "D7 D6 H10 DQ SJ / C2 CQ CA HQ DJ / DK D8 CK S10 H7",
      },
      why: {
        DK: "◆가 없는 서연이 ♥10으로 간을 쳐서 가져가요. 다음 턴도 하린의 ♣A가 이겨요.",
        HQ: "서연의 ♥10과 하린의 ♥7이 함께 나와서 야당에게 기루다가 없어요. 이제 ◆K가 이기고, 마지막 ◆7은 같은 여당인 민준이 ◆J로 이겨 줘요.",
        D7: "◆가 없는 서연이 ♥10으로 간을 쳐요. 하린의 ♥7도 남아서 마지막에 낸 ◆K까지 가져가요.",
      },
    },
  ],
  high: [
    {
      concept: "high",
      answer: "SQ",
      game: {
        hands: [
          "S8 SQ C5 H9 SK D4 S9 D6 CA S3",
          "C2 SA CK SJ H3 S5 D7 HJ CQ H5",
          "C4 HQ HK H6 S10 H8 C8 H7 H10 D5",
          "CJ DQ D8 S7 D3 HA C6 DK DA JK",
          "S6 S2 H2 DJ C10 S4 D2 C9 C7 H4",
        ],
        kitty: "D10 C3 D9",
        declarer: 0,
        goal: "S15",
        buried: "H9 D4 C5",
        friend: "DA",
        tricks: [
          "C3! CQ C4 JK C7",
          "D7 D5 D8 DJ D6",
          "D2 D9 S5 S10 DA",
          "HA H2 S3 H3 H6",
          "CA C2 C8 CJ C9",
          "SK SA H10 S7 S2",
          "H5 H7 D3 H4 S8",
        ],
      },
      lines: {
        SQ: "SQ SJ H8 C6 S4 / S9 HJ HQ DQ S6 / D10 CK HK DK C10",
        S9: "S9 SJ HQ C6 S4 / HJ H8 DQ C10 D10 / CK HK DK S6 SQ",
        D10: "D10 CK HQ DQ S4 / C10 S9 SJ HK C6 / HJ H8 DK S6 SQ",
      },
      why: {
        SQ: "민준의 ♠J가 져서 나오고 하린의 ♠4도 나와요. 이어서 ♠9로 하린의 마지막 ♠6까지 빼면, ◆10을 내도 간을 칠 사람이 없어요. 마지막 턴은 같은 여당인 지호가 ◆K로 이겨요.",
        S9: "민준이 더 높은 ♠J로 이겨서 선까지 가져가요.",
        D10: "◆가 없는 하린이 ♠4로 간을 쳐서 가져가요. 민준의 ♠J도 남아서 다음 턴까지 져요.",
      },
    },
    {
      concept: "high",
      mixed: true,
      answer: "CQ",
      game: {
        hands: [
          "C3 H10 CQ HA C9 H6 CA S7 CK SA",
          "S10 D2 H8 S3 SK D8 S2 SQ D3 D7",
          "D9 C5 HJ C2 H2 CJ S4 H3 C10 D5",
          "D10 DJ S5 JK DK C8 C4 H4 S6 DQ",
          "D4 H7 S9 S8 D6 C6 HQ H9 HK SJ",
        ],
        kitty: "DA H5 C7",
        declarer: 0,
        goal: "C14",
        buried: "C3 H5 H6",
        friend: "JK",
        tricks: [
          "HA H8 H2 H4 H7",
          "DA D2 D5 JK D4",
          "C8 C6 C7 S2 C10",
          "S4 S5 S8 S7 S3",
          "S9 SA S10 H3 S6",
          "CA D3 C2 C4 D6",
          "CK D7 C5 D10 H9",
        ],
      },
      lines: {
        H10: "H10 SQ HJ DJ HQ / HK C9 SK CJ DQ / D9 DK SJ CQ D8",
        CQ: "CQ D8 CJ DJ SJ / C9 SQ D9 DQ HQ / H10 SK HJ DK HK",
        C9: "C9 SQ CJ DJ SJ / HJ DQ HQ H10 SK / HK CQ D8 D9 DK",
      },
      why: {
        H10: "하린이 ♥Q로 이겨요. 남은 ♣Q와 ♣9 가운데 ♣9는 언제 내도 서연의 ♣J에 져요.",
        CQ: "하나 남은 야당의 기루다 ♣J가 져서 나와요. 그러면 ♣9도 이겨요. 앞의 두 턴으로 충분해서 마지막 턴은 내줘도 돼요.",
        C9: "서연이 ♣J로 이기고 선까지 가져가요. 다음 턴도 하린의 ♥Q가 이겨요.",
      },
    },
  ],
  stop: [
    {
      concept: "stop",
      answer: "CJ",
      game: {
        hands: [
          "HA HK H6 H4 D4 C5 C4 D5 SK H5",
          "CA S7 D3 DA H3 DQ H2 HQ SA S10",
          "C3 H9 S6 C8 S2 SJ DK S8 HJ C7",
          "D10 SQ D9 S9 S3 D2 C9 S5 CK D6",
          "CQ H8 H10 D7 C6 JK C2 H7 D8 DJ",
        ],
        kitty: "S4 CJ C10",
        declarer: 0,
        goal: "H15",
        buried: "H4 D4 C4",
        friend: "SA",
        tricks: [
          "S4 S7 S8 S9 H10",
          "C2 C5 CA C3 C9",
          "DA DK D2 JK D5",
          "C6 C10 D3 C7 CK",
          "S3 H7 SK SA S2",
          "HQ H9 S5 H8 H5",
          "H3 HJ D10 DJ HK",
        ],
      },
      lines: {
        HA: "HA H2 C8 D6 D7 / H6 S10 S6 D9 D8 / CJ DQ SJ SQ CQ",
        H6: "H6 H2 C8 D6 D7 / CJ S10 SJ SQ CQ / D8 HA DQ S6 D9",
        CJ: "CJ H2 C8 D6 CQ / S10 S6 SQ D7 H6 / HA DQ SJ D9 D8",
      },
      why: {
        HA: "야당에게는 뺄 기루다가 없는데 같은 여당인 민준의 ♥2만 나왔어요. 마지막에 낸 ♣J는 하린의 ♣Q에 져요.",
        H6: "같은 여당인 민준의 ♥2만 나왔어요. 다음에 낸 ♣J는 하린의 ♣Q에 지고 점수도 많이 내줘요.",
        CJ: "♣가 없는 민준이 남겨 둔 ♥2로 간을 쳐서 ♣Q까지 가져와요. 다음 턴은 내가 ♥6으로 간을 치고, 마지막 턴은 ♥A로 이겨요.",
      },
    },
    {
      concept: "stop",
      mixed: true,
      answer: "HJ",
      game: {
        hands: [
          "S6 C3 CJ C8 CK C7 H8 H3 HJ JK",
          "D4 CA H7 S4 D2 S3 S10 D8 H9 C9",
          "D3 HK C10 C6 HQ H6 DJ S8 DA S7",
          "H2 D5 HA CQ SQ H5 D10 S9 H10 D6",
          "DQ C4 H4 C5 SK SJ C2 DK S5 SA",
        ],
        kitty: "D9 D7 S2",
        declarer: 0,
        goal: "C16",
        buried: "S2 S6 D7",
        friend: "SA",
        tricks: [
          "H3 H7 HQ HA SA",
          "C5 C3 C9 C6 CQ",
          "H2 H4 H8 H9 H6",
          "S3! S7 S9 SJ JK",
          "C4 C7 CA C10 D10",
          "D2 D3 D5 DQ D9",
          "S5 C8 S4 S8 SQ",
        ],
      },
      lines: {
        CJ: "CJ D4 DJ H5 C2 / HJ S10 HK H10 SK / DA D6 DK CK D8",
        CK: "CK D4 DJ H5 C2 / CJ D8 DA D6 SK / HJ S10 HK H10 DK",
        HJ: "HJ D4 HK H5 C2 / SK CJ S10 DJ D6 / CK D8 DA H10 DK",
      },
      why: {
        CJ: "같은 여당인 하린의 ♣2가 나와 버려서, 다음에 낸 ♥J를 지킬 기루다가 없어요. 서연의 ♥K가 이겨서 다섯 장을 가져가요.",
        CK: "같은 여당인 하린의 ♣2가 나와 버렸어요. 마지막에 낸 ♥J는 서연의 ♥K에 져요.",
        HJ: "♥가 없는 하린이 남겨 둔 ♣2로 간을 쳐서 ♥K까지 가져와요. 남은 ♣J와 ♣K로 뒤 두 턴도 이겨요.",
      },
    },
    {
      concept: "stop",
      answer: "SA",
      game: {
        hands: [
          "C5 C8 HK H7 SK JK S10 CK SA H5",
          "S2 D10 CJ C3 D6 CA DA H2 H10 C9",
          "CQ D8 C2 D7 DQ S8 S5 SJ S4 S6",
          "C10 HA HJ H3 S9 HQ DJ D4 C4 C6",
          "D2 S3 D9 H6 DK SQ H8 D5 H9 C7",
        ],
        kitty: "H4 S7 D3",
        declarer: 0,
        goal: "H19",
        buried: "D3 C5 S7",
        friend: "HA",
        tricks: [
          "C8 C9 CQ C4 C7",
          "S4 S9 SQ SK S2",
          "JK>H H2 C2 HJ H6",
          "H4 H10 SJ HQ H8",
          "HA H9 H5 C3 S5",
          "D4 D5 H7 D6 D7",
          "S10 D10 S6 C6 S3",
        ],
      },
      lines: {
        HK: "HK CJ D8 H3 D2 / CK CA DQ C10 DK / DA S8 DJ D9 SA",
        CK: "CK CA DQ C10 DK / CJ D8 H3 D2 HK / SA DA S8 DJ D9",
        SA: "SA CJ S8 C10 D2 / CK CA D8 H3 D9 / DJ DK HK DA DQ",
      },
      why: {
        HK: "같은 여당인 지호의 ♥3이 나와 버렸어요. 그래서 다음에 낸 ♣K를 민준의 ♣A에게서 지킬 수 없어요.",
        CK: "지호에게 ♣10이 있어서 간을 칠 수 없어요. 민준의 ♣A가 이겨서 점수가 많은 턴을 가져가요.",
        SA: "마이티로 이기는 동안 지호가 ♣10을 버려요. 다음에 ♣K를 내면 지호가 남겨 둔 ♥3으로 간을 쳐서 ♣A까지 가져오고, 마지막 턴은 내가 ♥K로 간을 쳐요.",
      },
    },
  ],
  ace: [
    {
      concept: "ace",
      answer: "H8",
      game: {
        hands: [
          "DQ CA H8 D9 HK HQ S10 SA S2 D8",
          "C4 H6 SQ DJ S6 H5 C6 CQ H3 S8",
          "D6 CJ SJ S5 DK HJ H2 C10 S7 C3",
          "H9 S9 CK C8 S3 C5 D10 H7 C2 H4",
          "D2 JK DA D3 D5 SK HA C7 D7 S4",
        ],
        kitty: "C9 D4 H10",
        declarer: 0,
        goal: "H17",
        buried: "S2 C9 D4",
        friend: "JK",
        tricks: [
          "CA C4 C3 C2 C7",
          "HK H3 H2 H4 JK",
          "DA D8 DJ D6 D10",
          "D2 D9 H5 DK CK",
          "S6 S5 S3 SK S10",
          "D3 DQ H6 S7 C5",
          "S8 SJ S9 S4 SA",
        ],
      },
      lines: {
        H8: "H8 C6 HJ H7 HA / D5 H10 SQ C10 C8 / HQ CQ CJ H9 D7",
        HQ: "HQ C6 HJ H7 HA / D5 H8 SQ C10 H9 / C8 D7 H10 CQ CJ",
        H10: "H10 C6 HJ H7 HA / D5 H8 SQ C10 H9 / C8 D7 HQ CQ CJ",
      },
      why: {
        H8: "하린의 ♥A가 이기고 서연의 ♥J도 나와요. 내 손에는 ♥Q와 ♥10이 남아서, 다음 턴에 ♥10으로 간을 치고 마지막 턴에 ♥Q로 이겨요.",
        HQ: "♥A가 어차피 이길 턴에 ♥Q를 써 버렸어요. 남은 ♥10과 ♥8 가운데 ♥8은 언제 내도 지호의 ♥9에 져요.",
        H10: "♥A가 어차피 이길 턴에 ♥10을 써 버렸어요. 남은 ♥Q와 ♥8 가운데 ♥8은 언제 내도 지호의 ♥9에 져요.",
      },
    },
    {
      concept: "ace",
      mixed: true,
      answer: "D8",
      game: {
        hands: [
          "H9 D8 H7 D7 CJ SA DJ H10 HQ DQ",
          "S2 S3 SQ C10 C3 D6 S9 S5 H2 S7",
          "SJ S6 D5 HA CA D9 C7 SK H5 C5",
          "C9 D3 S10 HJ CQ JK HK S8 DA CK",
          "S4 H4 D10 H6 DK D4 H3 C4 C6 D2",
        ],
        kitty: "H8 C8 C2",
        declarer: 0,
        goal: "D15",
        buried: "CJ C8 C2",
        friend: "JK",
        tricks: [
          "H7 H2 HA HJ H3",
          "S6 S8 S4 SA S2",
          "DQ D6 D5 D3 DK",
          "H4 H8 S3 H5 JK",
          "C9 C4 H9 C10 C5",
          "C3 C7 CQ C6 H10",
          "S10 D2 D7 S5 SJ",
        ],
      },
      lines: {
        D8: "D8 S7 D9 DA D4 / HK H6 HQ S9 SK / CK D10 DJ SQ CA",
        DJ: "DJ S7 D9 DA D4 / HK H6 HQ S9 SK / CK D10 D8 SQ CA",
        HQ: "HQ SQ D9 HK H6 / SK CK D4 D8 S7 / DJ S9 CA DA D10",
      },
      why: {
        D8: "지호의 ◆A가 이기고 서연의 ◆9와 하린의 ◆4도 나와요. 지호의 ♣K는 서연의 ♣A에 지는 카드라, 지호는 ♥K를 먼저 내요. 하린은 ♥6을 따라 내야 해서 간을 치지 못하고, ♥K가 내 ♥Q까지 가져와요. 마지막 턴에 하린이 ◆10으로 간을 치면, 남겨 둔 ◆J로 다시 이겨요.",
        DJ: "◆A가 이길 턴에 ◆J를 써 버렸어요. 마지막 턴에 하린이 ◆10으로 간을 치면 남은 ◆8로는 이길 수 없어요.",
        HQ: "♥가 없는 서연이 ◆9로 간을 쳐서 가져가요. 하린의 기루다도 남아요.",
      },
    },
  ],
  back: [
    {
      concept: "back",
      answer: "H6",
      game: {
        hands: [
          "H7 H2 HQ H6 C3 S2 HA CQ SQ SA",
          "DJ C6 CJ S8 C4 D8 C2 CK C5 DQ",
          "D9 D6 JK C9 S4 C7 S9 C8 S7 SK",
          "C10 S3 S6 D5 S5 D10 HK D2 H5 DK",
          "H8 H3 CA D3 HJ S10 H9 DA H10 D4",
        ],
        kitty: "D7 SJ H4",
        declarer: 0,
        goal: "H16",
        buried: "S2 D7 CQ",
        friend: "JK",
        tricks: [
          "C3 C4 C7 C10 CA",
          "DA H2 D8 D6 D2",
          "HA C2 S4 H5 H3",
          "HQ C5 S7 HK H8",
          "S3 S10 SJ S8 S9",
          "H7 C6 C8 D5 H9",
          "D3 H4 DJ D9 D10",
        ],
      },
      lines: {
        H6: "H6 CJ JK S5 H10 / SK S6 D4 SQ DQ / C9 DK HJ SA CK",
        SQ: "SQ CJ JK S5 D4 / C9 DK H10 H6 CK / HJ SA DQ SK S6",
        SA: "SA CJ SK S5 D4 / SQ DQ JK S6 H10 / C9 DK HJ H6 CK",
      },
      why: {
        H6: "서연이 조커로 이기고 하린의 ♥10이 나와요. 서연이 이어서 ♠K로 이기고, 마지막 턴에 하린이 ♥J로 간을 쳐도 남겨 둔 마이티로 이겨요. 하린이 ♠K에 먼저 ♥J로 간을 치면 그때 마이티로 이겨요. 그러면 마지막 턴은 ♠Q가 이겨요.",
        SQ: "서연이 조커로 이기지만 하린의 기루다 두 장이 그대로 남아요. 다음 턴에 하린이 ♥10으로 간을 치면 마이티로 막을 수 있어요. 하지만 그러면 마지막 턴에 남은 ♥6이 하린의 ♥J에 져요.",
        SA: "마이티를 먼저 써서 마지막 턴을 이길 카드가 없어요. 하린이 ♥J로 간을 쳐서 가져가요.",
      },
    },
    {
      concept: "back",
      answer: "C4",
      game: {
        hands: [
          "D2 CJ S9 C4 C3 SA H4 HQ H7 CA",
          "CQ DA H6 H3 H2 C7 C9 S5 HA JK",
          "HJ C8 D4 S2 CK C2 D10 C10 S8 H5",
          "D7 H10 DK C6 SQ SJ D8 D9 SK S7",
          "S3 D3 D6 S6 H8 D5 DQ C5 DJ H9",
        ],
        kitty: "HK S4 S10",
        declarer: 0,
        goal: "C16",
        buried: "D2 H4 S4",
        friend: "JK",
        tricks: [
          "H7 H2 HJ H10 H8",
          "S2 S7 S3 S9 S5",
          "CA C7 C2 C6 C5",
          "CJ C9 CK D7 D3",
          "S8 SJ S6 S10 CQ",
          "DA D4 D8 D5 C3",
          "HQ H3 H5 D9 H9",
        ],
      },
      lines: {
        C4: "C4 JK C8 SQ D6 / H6 D10 DK DJ HK / SA HA C10 SK DQ",
        SA: "SA HA D10 SQ D6 / HK JK C8 DK DJ / H6 C10 SK DQ C4",
        HK: "HK JK D10 SQ D6 / H6 C10 DK DJ C4 / C8 SK DQ SA HA",
      },
      why: {
        C4: "민준이 조커로 이기고 서연의 ♣8이 나와요. 민준이 ♥6을 내면 ♥K로 선을 되찾고, 마지막 턴에는 서연의 ♣10까지 마이티로 이겨요.",
        SA: "마이티를 먼저 썼는데 서연의 기루다 두 장이 그대로 남았어요. 마지막 턴에 서연이 ♣10으로 간을 쳐서 가져가요.",
        HK: "민준이 조커로 이기지만 서연의 기루다 두 장이 그대로 남아요. 다음 턴에 서연이 ♣10으로 간을 치면 마이티로 막을 수 있어요. 하지만 그러면 마지막 턴에 남은 ♣4가 서연의 ♣8에 져요.",
      },
    },
  ],
};

/* ---------- 설명에 쓰는 판 ---------- */

export const LEAD_EXAMPLES: Record<LeadConcept, EndExample> = {
  draw: {
    answer: "SQ",
    game: {
      hands: [
        "CA SQ D6 SK C9 DA HQ C7 HJ HA",
        "D8 C2 C10 D4 C8 C3 DQ C6 S4 DK",
        "H2 JK H7 HK S8 C5 D3 D9 H8 D2",
        "H6 S6 D10 DJ H10 S7 H5 SJ S9 H9",
        "S3 S5 H3 CJ C4 S10 D5 H4 S2 D7",
      ],
      kitty: "SA CQ CK",
      declarer: 0,
      goal: "S16",
      buried: "D6 C7 C9",
      friend: "JK",
      tricks: [
        "CA C2 C5 S6 C4",
        "H5 H3 HJ S4 JK",
        "H2 H6 H4 HQ C3",
        "HA D4 HK H9 S10",
        "D5 DA D8 D2 D10",
        "SA C6 S8 S7 S2",
        "SK C8 D3 S9 S3",
      ],
    },
    lines: {
      SQ: "SQ C10 H7 SJ S5 / CQ DQ H8 H10 CJ / CK DK D9 DJ D7",
      CQ: "CQ C10 H7 SJ CJ / H10 D7 SQ DQ H8 / CK DK D9 DJ S5",
      CK: "CK C10 H7 SJ CJ / H10 D7 SQ DQ H8 / CQ DK D9 DJ S5",
    },
  },
  high: {
    answer: "SK",
    game: {
      hands: [
        "H6 C3 C8 S2 CA S8 H3 SK SA SJ",
        "CJ H8 C9 DQ JK DJ C7 H7 C6 D8",
        "S7 S3 H10 HA HJ D6 D4 S6 SQ D7",
        "DA CQ HQ CK D10 D3 DK S10 H4 C5",
        "S5 H9 C10 H2 S4 HK S9 C4 H5 C2",
      ],
      kitty: "D9 D2 D5",
      declarer: 0,
      goal: "S18",
      buried: "H3 H6 D2",
      friend: "DA",
      tricks: [
        "C3! JK S3 C5 C2",
        "D4 D10 S4 D5 D8",
        "H2 S2 H7 H10 HQ",
        "CA C6 S6 DA C4",
        "D3 S5 D9 DJ D6",
        "H5 S8 H8 HJ H4",
        "SA C7 S7 S10 S9",
      ],
    },
    lines: {
      C8: "C8 C9 D7 CQ C10 / CK H9 SJ CJ SQ / HA DK HK SK DQ",
      SK: "SK C9 SQ CQ H9 / C8 CJ D7 CK C10 / DK HK SJ DQ HA",
      SJ: "SJ CJ SQ CQ C10 / D7 DK H9 C8 DQ / CK HK SK C9 HA",
    },
  },
  stop: {
    answer: "D10",
    game: {
      hands: [
        "S5 D10 S10 C3 S3 S8 DA D2 H7 SQ",
        "D9 D4 S7 D5 H4 DQ SJ D3 H2 S6",
        "H9 H3 HJ C10 C6 H5 HK C9 CK C8",
        "HQ D7 SA H8 C2 C7 D6 DJ S2 C4",
        "H10 SK CQ CA JK DK S4 HA CJ D8",
      ],
      kitty: "H6 C5 S9",
      declarer: 0,
      goal: "S19",
      buried: "H7 H6 C5",
      friend: "JK",
      tricks: [
        "D2 D3 H3 D6 D8",
        "CA C3 S6 C6 C2",
        "D4 C10 D7 DK DA",
        "SQ S7 H5 SA JK",
        "HA S3 H2 H9 H8",
        "S10 SJ HJ S2 SK",
        "H10 S5 H4 HK HQ",
      ],
    },
    lines: {
      D10: "D10 D5 C8 DJ S4 / CJ S8 D9 C9 C4 / S9 DQ CK C7 CQ",
      S8: "S8 D5 C8 C4 S4 / S9 D9 C9 C7 CJ / D10 DQ CK DJ CQ",
      S9: "S9 D5 C8 C4 S4 / S8 D9 C9 C7 CJ / D10 DQ CK DJ CQ",
    },
  },
  ace: {
    answer: "D5",
    game: {
      hands: [
        "CQ H8 H5 D5 JK HQ DJ DK C7 SA",
        "C8 H3 H9 S6 D2 SJ H10 D9 D6 D7",
        "S4 C2 C9 D8 C4 C6 C10 H7 S3 H6",
        "H2 S2 S9 HJ SK C3 DA HA SQ DQ",
        "S5 S7 D3 D10 C5 HK H4 CJ CA CK",
      ],
      kitty: "S10 D4 S8",
      declarer: 0,
      goal: "D18",
      buried: "C7 H5 CQ",
      friend: "DA",
      tricks: [
        "H8 H9 H6 HJ HK",
        "S5 S8 SJ S3 SQ",
        "C3! C5 JK C8 C9",
        "S4 S9 S7 S10 S6",
        "D4 D6 D8 DQ D3",
        "HA H4 HQ H3 H7",
        "H2 D10 SA H10 C2",
      ],
    },
    lines: {
      D5: "D5 D2 C4 DA CJ / S2 CK DJ D7 C6 / DK D9 C10 SK CA",
      DJ: "DJ D2 C4 DA CJ / S2 CK D5 D7 C10 / D9 C6 SK CA DK",
      DK: "DK D2 C4 DA CJ / S2 CK D5 D7 C10 / D9 C6 SK CA DJ",
    },
  },
  back: {
    answer: "H8",
    game: {
      hands: [
        "C3 DQ H8 H6 D6 SA S4 SK HK HA",
        "H10 D9 DK SQ D8 C10 C4 CA C7 CK",
        "H7 CQ C5 H4 S9 DJ S3 JK C9 D5",
        "C6 H3 HJ DA CJ S7 SJ S5 HQ D10",
        "D3 S8 H2 S10 C8 C2 H9 D4 S2 H5",
      ],
      kitty: "S6 D7 D2",
      declarer: 0,
      goal: "H16",
      buried: "D2 S4 D6",
      friend: "JK",
      tricks: [
        "C3 C4 C5 C6 C8",
        "S2 S6 SQ S3 SJ",
        "CA C9 CJ C2 H6",
        "HA H10 H4 H3 H2",
        "HK C7 H7 HJ H5",
        "D7 D8 DJ DA D3",
        "S5 S8 SK D9 S9",
      ],
    },
    lines: {
      DQ: "DQ DK JK D10 D4 / D5 HQ S10 SA C10 / H8 CK CQ S7 H9",
      H8: "H8 C10 JK HQ H9 / D5 D10 D4 SA DK / DQ CK CQ S7 S10",
      SA: "SA C10 CQ S7 S10 / DQ DK JK D10 D4 / D5 HQ H9 H8 CK",
    },
  },
};

/* ---------- 쪽 ---------- */

export const LEAD_STEP_DATA = new Map<Step, LeadProblem>();
export const FIRST_STEP_DATA = new Map<Step, FirstProblem>();

const PLAYERS = ["나", "민준", "서연", "지호", "하린"];

function firstQuiz(problem: FirstProblem): Step {
  const { kiruda, explain, concept } = problem;
  const setting = asStandard(
    problem,
    `기루다는 ${SUIT_SYMBOL[kiruda]}, 프렌드 카드는 조커예요. 나는 주공이고 첫 턴의 선이에요.`,
  );
  const step = ((): Step => {
    if (concept === "sure")
      return {
        kind: "quiz",
        question: `${setting} 다른 사람이 무엇을 들었는지는 몰라요. **그래도 첫 턴을 반드시 이기는 카드**는 무엇일까요?`,
        cards: [...problem.hand],
        options: problem.choices.map(cardLabel),
        answer: 0,
        explain,
      };
    if (concept === "caller")
      return {
        kind: "quiz",
        question: `${setting} 조커는 ${PLAYERS[problem.joker]}에게, ♣3은 ${PLAYERS[problem.callCard]}에게, ♠3은 ${PLAYERS[problem.decoy]}에게 있어요. **첫 턴을 누가 이기면** 둘째 턴에 조커콜이 나올 수 있을까요?`,
        options: [1, 2, 3].map((seat) => PLAYERS[seat] as string),
        answer: problem.callCard - 1,
        explain,
      };
    return {
      kind: "quiz",
      question: `${setting} **내 손에 어느 카드가 있으면** 첫 턴을 져도 둘째 턴에 조커콜을 당하지 않을까요?`,
      options: problem.choices.map(cardLabel),
      answer: 0,
      explain,
    };
  })();
  FIRST_STEP_DATA.set(step, problem);
  return step;
}

function openStep(problem: LeadProblem): Step {
  const step = openQuiz(problem, true);
  LEAD_STEP_DATA.set(step, problem);
  return step;
}

/** 그 개념을 가르친 쪽 바로 뒤에 두는 문제 */
const practice = (concept: LeadConcept) =>
  LEAD_PROBLEMS[concept].filter((p) => !p.mixed).map(openStep);

/** 섞인 문제의 차례. 바로 앞에서 어느 방법을 쓸지 알리지 않고, 문제마다 쓰는 방법이 다르다 */
const MIXED_ORDER: readonly LeadConcept[] = ["stop", "ace", "draw", "high"];
const mixedSteps = () =>
  MIXED_ORDER.flatMap((c) => LEAD_PROBLEMS[c].filter((p) => p.mixed)).map(
    openStep,
  );

const shown = (key: LeadConcept) => exampleRecord(LEAD_EXAMPLES[key], true);

/** 그 카드를 냈을 때 여당이 모두 몇 장이고 공약을 지키는지 */
const endOf = (key: LeadConcept, move: string) => {
  const { game, lines } = LEAD_EXAMPLES[key];
  return resultLine(game, lines[move] as string);
};

/**
 * 첫 턴에 마이티를 쓴 쪽과 아낀 쪽을 비교한 것. 숫자는 시험이 기록(lead-pairs-a.json·lead-pairs-b.json)과 견준다. `low`는 기록에서
 * 다른 무늬 A가 없는 패만 골라 센 값이다(lead-aces-suite.ts)
 */
export const FIRST_MEASURED = {
  ace: "**A로 시작하고 마이티는 아끼는 쪽이 조금 나았어요.** 패 600개에서 여당이 점수 카드를 평균 0.8장 더 얻었어요.",
  low: "이런 패 315개를 같은 방법으로 비교해 보니, 낮은 카드로 시작하고 마이티를 아낀 쪽이 여당의 점수 카드가 평균 0.44장 더 많았어요. 정석과 다른 결과예요. 하지만 패를 두 묶음으로 나눠 보면 두 묶음 모두 차이가 뚜렷하지 않았어요. **그래서 어느 쪽이 정답이라고 하지는 않을게요.**",
};

/** 둘째~넷째 턴에 낸 카드 하나를 바꿔 비교한 것. 뚜렷한 차이가 없어 요령으로 가르치지 않는다. 숫자는 같은 시험이 견준다 */
export const LATER_MEASURED =
  "둘째~넷째 턴에 낼 카드 한 장만 바꿔서도 비교해 봤어요. 앞에서처럼 고수 컴퓨터 다섯이 공약 13으로 뒀어요. **높은 기루다와 낮은 기루다, 높은 기루다와 다른 무늬 A 가운데 어느 것을 내도 평균 차이는 0.2장이 안 됐어요.**";

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "첫 턴에 낼 카드",
      body: [
        "주공은 첫 턴의 선이에요. 첫 턴의 선은 기루다를 낼 수 없으니, 다른 무늬 카드나 마이티 가운데 골라요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "프렌드 카드가 조커라면 조커콜을 조심해요. **첫 턴을 야당이 이겼는데 그 사람에게 조커콜 카드가 있으면, 둘째 턴에 조커콜로 프렌드의 조커를 끌어낼 수 있어요.** 끌려 나온 조커는 힘을 잃어요.",
        "첫 턴을 여당이 이기면 둘째 턴의 선도 여당이라, 야당은 둘째 턴에 조커콜을 외칠 수 없어요.",
      ],
    },
    ...FIRST_PROBLEMS.map(firstQuiz),
    {
      kind: "explain",
      title: "마이티와 다른 무늬 A가 함께 있을 때",
      body: [
        "프렌드 카드가 조커이고 내 손에 마이티와 다른 무늬 A가 함께 있을 때, 첫 턴에 어느 것을 낼지 비교해 봤어요. 같은 패에서 첫 카드만 바꾸고, 그 뒤는 고수 컴퓨터 다섯이 끝까지 뒀어요. 공약은 모두 13이에요.",
        FIRST_MEASURED.ace,
        "첫 턴에는 조커를 낼 수 없고 마이티는 내게 있어요. 그래서 A는 간만 맞지 않으면 이겨요.",
      ],
    },
    {
      kind: "explain",
      title: "마이티는 있고 다른 무늬 A는 없을 때",
      body: [
        "프렌드 카드가 조커인데 내 손에 다른 무늬 A가 없으면, 마이티로 첫 턴을 이기는 것이 정석이에요. 낮은 카드로 시작하면 야당이 첫 턴을 이길 때가 많아요. 정석은 많이 해 본 사람들이 좋다고 정리한 수이고, 늘 맞는 것은 아니에요.",
        FIRST_MEASURED.low,
        "앞쪽의 차이도 이 차이도 한 판에서는 느끼기 어려울 만큼 작아요. 공약이나 프렌드 카드가 다르면 결과도 다를 수 있어요.",
      ],
    },
    {
      kind: "explain",
      title: "다섯 손을 보고 끝까지 따지기",
      body: [
        "실제 판에서는 다른 사람의 손이 보이지 않아요. 여기서는 까닭을 알아보려고 **다섯 사람의 손을 모두 펴 놓고** 세 턴이 남은 판을 끝까지 따져 봐요. 손이 보이지 않을 때 쓰는 법은 뒤에서 배워요.",
        "표 맨 위 「손」 줄이 다섯 사람에게 남은 카드예요. 이름 아래에는 주공·프렌드·야당이 적혀 있어요. 표 위의 「여당 6장」은 여당이 지금까지 얻은 점수 카드이고, 주공이 묻은 점수 카드도 들어 있어요.",
        "**공약까지 몇 장이 더 필요한지 먼저 세요.** 이 판은 공약 16에 6장이라 10장을 더 얻어야 해요.",
        "**남은 점수 카드가 필요한 장수와 같으면 한 턴도 지면 안 돼요.** 이 판은 다섯 손에 남은 점수 카드가 꼭 10장이에요.",
      ],
      record: openRecord(LEAD_EXAMPLES.draw.game, true),
    },
    {
      kind: "explain",
      title: "카드 한 장씩 따라가기",
      body: [
        "이제 내 카드를 한 장씩 골라, 그 뒤를 끝까지 따라가요. 다른 사람도 모두 자기 편에 가장 좋은 카드를 낸다고 봐요. 아래 표는 앞의 판에서 ♣Q를 먼저 냈을 때예요. 왼쪽 8·9·10은 몇째 턴인지이고, 노란 테두리를 두른 카드가 그 턴을 이긴 카드예요.",
        "**먼저 그 무늬가 없는 사람을 찾고, 그 사람에게 기루다가 있는지 봐요.** ♣가 없는 사람은 서연과 지호예요. 서연은 기루다가 없지만 지호는 ♠J가 있어서 간을 쳐요.",
        "**그다음 누가 이겨서 다음 선이 되는지 봐요.** 8턴을 지호가 이겨서 9턴의 선은 지호예요.",
        `한 턴도 지면 안 되는 판에서 8턴을 졌으니 ♣Q는 답이 아니에요. ${endOf("draw", "CQ")}`,
      ],
      record: lineRecord(
        LEAD_EXAMPLES.draw.game,
        LEAD_EXAMPLES.draw.lines.CQ as string,
      ),
    },
    {
      kind: "explain",
      title: "야당의 기루다부터 빼기",
      body: [
        "둘째 턴부터는 선도 기루다를 낼 수 있어요. 내가 기루다를 내면 기루다가 있는 사람은 기루다를 따라 내야 해요. 이렇게 **야당의 기루다가 나오게 하는 것을 「기루다 빼기」**라고 해요.",
        "야당에게 기루다가 없어지면 간을 칠 수 없어서, **내 다른 무늬 카드가 안전해져요.** 그래서 주공이 선을 잡으면 기루다부터 빼는 것이 정석이에요. 정석도 늘 맞지는 않으니, 이제부터 까닭을 하나씩 따져 봐요.",
        `앞에서 본 판의 기루다는 ♠이고, 야당에게는 지호의 ♠J와 하린의 ♠5가 있어요. ♠Q를 내면 둘 다 나와요. 이제 간을 칠 사람이 없어서 ♣Q와 ♣K까지 세 턴을 모두 이겨요. ${endOf("draw", "SQ")}`,
      ],
      record: shown("draw"),
    },
    ...practice("draw"),
    {
      kind: "explain",
      title: "높은 기루다부터 내기",
      body: [
        "낼 기루다가 여럿이면 높은 것부터 내는 것이 정석이에요. **이 판처럼 야당의 기루다가 내 높은 기루다보다 낮고 내 낮은 기루다보다 높으면, 높은 기루다부터 내요.** 프렌드에게 기루다 A가 있을 때는 달라서 뒤에서 따로 배워요.",
        `이 판의 기루다는 ♠이고 내 손에는 ♠K와 ♠J가 있어요. 서연의 ♠Q는 ♠J보다 높고 ♠K보다 낮아요. ♠K를 내면 ♠Q가 져서 나오고, 남은 ♠J가 가장 높은 기루다가 돼요. ${endOf("high", "SK")}`,
        `♠J부터 내면 서연이 ♠Q로 이겨서 선까지 가져가요. ${endOf("high", "SJ")}`,
      ],
      record: shown("high"),
    },
    ...practice("high"),
    {
      kind: "explain",
      title: "다 빠졌으면 멈추기",
      body: [
        "**이 판처럼 야당에게 기루다가 없으면 기루다를 더 내지 않아요.** 뺄 것이 없는데 또 내면 내 기루다가 줄고, 프렌드의 기루다까지 나와요.",
        "남은 기루다는 간을 칠 때 써요. 내가 질 카드를 내도 그 무늬가 없는 프렌드가 간을 쳐서 이겨 줄 수 있어요.",
        `이 판의 기루다는 ♠이고, 남은 ♠는 모두 나와 하린의 것이에요. 하린은 같은 여당이에요. ◆10을 내면 ◆가 없는 하린이 ♠4로 간을 쳐서 이겨요. ${endOf("stop", "D10")}`,
        `♠8부터 내면 하린의 ♠4가 나와 버려요. 마지막에 낸 ◆10은 민준의 ◆Q에 져요. ${endOf("stop", "S8")}`,
      ],
      record: shown("stop"),
    },
    ...practice("stop"),
    {
      kind: "explain",
      title: "프렌드에게 기루다 A가 있으면",
      body: [
        "프렌드 카드가 기루다 A이거나, 프렌드에게 기루다 A가 있는 것을 알면 정석의 차례가 바뀌어요. **낮은 기루다부터 내서 프렌드의 A가 이기게 하고, 내 높은 기루다를 남겨요.**",
        "높은 기루다를 내도 프렌드에게 다른 기루다가 없으면 A를 따라 내야 해요. 그러면 한 턴에 높은 기루다를 두 장이나 써요.",
        `이 판의 기루다는 ◆이고 지호에게 ◆A가 있어요. ◆5를 내면 ◆A가 이기고 민준의 ◆2가 나와요. 다음 턴에 ◆J로 간을 치고, 마지막 턴은 ◆K로 이겨요. ${endOf("ace", "D5")}`,
        `◆K부터 내면 ◆J와 ◆5가 남아요. ◆5는 언제 내도 민준의 더 높은 기루다에 져요. ${endOf("ace", "DK")}`,
      ],
      record: shown("ace"),
    },
    ...practice("ace"),
    {
      kind: "explain",
      title: "프렌드의 조커와 내 마이티",
      body: [
        "내게 마이티가 있고 프렌드에게 조커가 있으면, 이길 카드가 내 손 밖에도 있어요. 이때의 정석은 **낮은 기루다를 내서 프렌드가 조커로 이기게 하고, 마이티는 선을 되찾을 때 쓰는 거예요.** 낮은 기루다 한 장으로 야당의 기루다를 빼고, 마이티도 남겨요.",
        `이 판의 기루다는 ♥예요. ♥8을 내면 서연이 조커로 이기고, 지호의 ♥Q와 하린의 ♥9가 나와요. 서연이 ◆5를 내면 마이티 ♠A로 선을 되찾고, 마지막에는 ◆Q가 이겨요. ${endOf("back", "H8")}`,
        `마이티부터 내면 지호와 하린의 기루다가 그대로 남아서, 마지막 턴에 지호가 ♥Q로 간을 쳐요. ${endOf("back", "SA")}`,
      ],
      record: shown("back"),
    },
    ...practice("back"),
    {
      kind: "explain",
      title: "어느 방법을 쓸지 고르기",
      body: [
        "지금까지는 문제를 풀기 전에 쓸 방법을 알려 줬어요. 이어지는 네 문제는 **어느 방법을 쓸 판인지부터** 골라요.",
        "표에서 세 가지를 먼저 찾아요. 야당에게 남은 기루다, 내 기루다의 높고 낮음, 프렌드의 손에 있는 카드예요.",
        "고른 방법이 맞는지는 끝까지 따라가서 확인해요.",
      ],
    },
    ...mixedSteps(),
    {
      kind: "explain",
      title: "손이 보이지 않을 때",
      body: [
        "실제 판에서도 **남은 기루다 수는 셀 수 있어요.** 기루다는 모두 13장이에요. 나온 기루다, 내 손의 기루다, 내가 묻은 기루다를 빼면 다른 네 사람에게 남은 장수예요. 0장이면 더 뺄 것이 없어요.",
        "**선이 기루다를 냈는데 다른 무늬를 낸 사람은 기루다가 없어요.** 마이티와 조커는 기루다가 있어도 낼 수 있으니, 그때는 알 수 없어요.",
        "남은 기루다가 있으면 나온 기루다를 보고 **내 기루다보다 높은 것이 아직 남았는지**도 확인해요. 프렌드에게 있을 수도 있어요.",
        LATER_MEASURED,
        "하지만 결과는 판마다 갈렸어요. 자리마다 600판 가운데 430판이 넘게 여당의 점수 카드 수가 달라졌어요. 그래서 외운 차례대로만 내지 말고, 남은 기루다를 세고 이번 턴을 누가 이길지 따져서 골라요.",
      ],
    },
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**먼저 프렌드 카드가 무엇인지 봐요.** 조커면 첫 턴에 조커콜을 조심하고, 기루다 A면 기루다를 내는 차례가 바뀌어요.",
        "**첫 턴**에는 기루다를 낼 수 없어요. 프렌드 카드가 조커이고 내게 마이티와 다른 무늬 A가 있으면, A로 시작하고 마이티는 아끼는 쪽이 조금 나아요. 다른 무늬 A가 없으면 마이티로 이기는 것이 정석이지만, 비교해 보니 어느 쪽이 나은지 뚜렷하지 않았어요.",
        "**둘째 턴부터**는 야당의 기루다를 빼는 것이 정석이에요. 프렌드에게 기루다 A가 있으면 낮은 기루다부터, 내게 마이티가 있고 프렌드에게 조커가 있으면 낮은 기루다로 조커가 이기게 해요. 둘 다 아니면 높은 기루다부터 내요.",
        "**야당의 기루다가 다 빠졌으면 멈춰요.** 남은 기루다는 간을 칠 때 쓰고, 이제 다른 무늬 카드를 내요.",
        "정석이 늘 맞지는 않아요. **남은 기루다를 세고 누가 이길지 따져서** 골라요.",
      ],
    },
  ];
}

export const leadLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: LEAD_LESSON_ID,
      title: "주공의 첫 턴과 기루다 빼기",
      summary:
        "주공이 선일 때 낼 카드 고르기: 첫 턴에 낼 카드, 야당의 기루다가 먼저 나오게 하는 차례",
    },
    buildSteps,
  );
