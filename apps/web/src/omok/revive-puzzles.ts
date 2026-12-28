/*
 * 오목 수 배우기 「되살아나는 셋(흑)」(docs/60-curriculum-omok.md 3-3). 금지에 막혀 열린 넷이 되지 못하는 셋을, 다른 곳에
 * 셋이나 사를 만들어 백이 막게 하는 사이에 다시 쓰는 방법이다(출처 『Renju for Beginners』 2.3절 그림 8).
 * 이기는 수가 아니라 판의 사실(어느 자리가 금지인지, 막은 뒤 풀리는지)을 묻는다. 이기는 수로 물으면 다른 이기는 수가 많아 개념을
 * 몰라도 풀린다. 판은 컴퓨터끼리 둔 서로 다른 일곱 판이고, 보기마다 두어 본 결과는 revive.test.ts가 엔진과 따로 센 꼴로 본다.
 */
import type { StudyLine } from "@/study/line";

/** 줄 하나: 방향 이름과 그 줄의 흑 돌 */
export interface NamedLine {
  name: "가로" | "세로" | "대각선";
  stones: readonly string[];
}

interface Base {
  id: string;
  /** 장면이 나온 판(흑-백 컴퓨터 단계/흩어 둔 첫 수/씨앗/둔 수) */
  from: string;
  black: readonly string[];
  white: readonly string[];
  /** 막힌 셋이 열린 넷이 될 자리. 지금 흑에게 금지다 */
  target: string;
  reason: "3·3" | "4·4";
  /** 막힌 셋 */
  open: NamedLine;
  answer: string;
}

/**
 * 보기를 두어도 `target`에 둘 수 없는 까닭.
 * - quiet: 금지는 풀리지만(줄이 여섯이 된다) 셋도 사도 생기지 않아 백이 먼저 `target`을 차지한다
 * - taken: 백이 막을 자리가 바로 `target`이다
 * - still: 백이 막은 뒤에도 `target`은 그대로 금지다
 */
export type Fate = "quiet" | "taken" | "still";

/** 금지가 풀리는 까닭 */
export type Release =
  /** 백이 막은 돌이 `line`의 셋까지 닫아 열린 셋이 `left` 줄 하나만 남는다 */
  | { kind: "closed"; line: NamedLine; left: NamedLine }
  /** 백이 막은 돌이 `line`이 다섯이 될 `spot`을 차지해 사가 하나만 남는다 */
  | { kind: "filled"; line: NamedLine; spot: string }
  /** 흑이 둔 돌 때문에 `spot`에 이으면 여섯이 되어 `line`은 사가 아니다 */
  | { kind: "six"; line: NamedLine; spot: string };

/** 흑이 둘 보기 하나 */
export interface ReleaseChoice {
  at: string;
  /** 두면 생기는 것 */
  made: "셋" | "사" | null;
  /** 백이 받는 자리 */
  reply: string;
  /** 정답이 만든 열린 셋. 백이 `target`을 차지하면 흑이 `reply`에 두어 열린 넷이 된다 */
  three?: NamedLine;
  /** 금지가 풀리지 않는 까닭. 정답에는 없다 */
  fate?: Fate;
  /**
   * quiet에서 금지를 만들던 줄(3·3)이 더는 열린 셋이 아닌 까닭: `next`로 이으면 `end` 쪽이 여섯이 되고, `banned`는
   * 4·4 금지다
   */
  shut?: { next: string; end: string; banned: string };
}

export type RevivePuzzle =
  /** 막힌 셋 알아보기: 금지가 아니라면 셋이 열린 넷이 될 자리 */
  | (Base & {
      ask: "blocked";
      /** `target`을 금지로 만드는 다른 줄. 4·4면 사가 되는 줄 하나, 3·3이면 열린 셋이 되는 줄 둘 */
      also: readonly NamedLine[];
      choices: readonly string[];
    })
  /** 풀리는 자리 고르기: 흑이 두고 백이 받은 뒤 `target`에 둘 수 있게 되는 수 */
  | (Base & {
      ask: "release";
      release: Release;
      choices: readonly ReleaseChoice[];
    })
  /** 백이 막은 뒤: 흑이 `made`에 셋을 만든 판에서, `target`의 금지가 풀리는 백의 막는 자리 */
  | (Base & {
      ask: "block";
      made: string;
      /** `made`로 생긴 셋 */
      three: NamedLine;
      release: Release;
      /** 백이 그 셋을 막는 자리 모두 */
      choices: readonly string[];
      /** 백이 막지 않고 제 셋을 열린 넷으로 만들어 이길 수도 있으면 그 수와 셋 */
      whiteWins?: { at: string; line: NamedLine };
    });

const points = (text: string) => text.split(" ");

export const REVIVE_PUZZLES: readonly RevivePuzzle[] = [
  {
    id: "revive-1",
    from: "2-2/3/550/30",
    black: points("I8 L7 N7 K6 L6 M6 N6 I5 K5 L5 I4 J4 K4 K3 L3"),
    white: points("H9 L8 O8 K7 M7 I6 J6 O6 E5 M5 L4 M4 J3 K2 L2"),
    ask: "blocked",
    target: "J5",
    reason: "4·4",
    open: { name: "대각선", stones: ["I4", "K6", "L7"] },
    also: [{ name: "가로", stones: ["I5", "K5", "L5"] }],
    choices: ["G7", "J5", "M8", "N5"],
    answer: "J5",
  },
  {
    id: "revive-2",
    from: "2-2/6/595/28",
    black: points("K11 G10 K10 G9 H9 E8 E7 I7 E6 F6 H6 E5 F5 H5"),
    white: points("G11 H11 F10 H10 I10 J10 E9 I9 H8 F7 G7 H7 G6 E4"),
    ask: "blocked",
    target: "G5",
    reason: "3·3",
    open: { name: "가로", stones: ["E5", "F5", "H5"] },
    also: [
      { name: "대각선", stones: ["H6", "I7"] },
      { name: "대각선", stones: ["E7", "F6"] },
    ],
    choices: ["D5", "D8", "G5", "K9"],
    answer: "G5",
  },
  {
    id: "revive-3",
    from: "2-2/6/391/24",
    black: points("I11 J7 J6 L6 H5 J5 K5 L5 I4 J4 L4 M4"),
    white: points("J8 K8 F7 I7 K7 G6 I5 H4 K4 I3 J3 L3"),
    ask: "release",
    target: "K6",
    reason: "3·3",
    open: { name: "대각선", stones: ["J7", "L5", "M4"] },
    release: {
      kind: "closed",
      line: { name: "대각선", stones: ["I4", "J5"] },
      left: { name: "가로", stones: ["J6", "L6"] },
    },
    choices: [
      {
        at: "F1",
        made: null,
        reply: "K6",
        fate: "quiet",
        shut: { next: "H3", end: "G2", banned: "L7" },
      },
      { at: "I8", made: "사", reply: "K6", fate: "taken" },
      { at: "L8", made: "사", reply: "L7" },
      { at: "M7", made: "사", reply: "N8", fate: "still" },
    ],
    answer: "L8",
  },
  {
    id: "revive-4",
    from: "1-2/6/115/26",
    black: points("G14 E11 G11 H11 I11 F10 H10 I10 K10 H9 I9 J8 I7"),
    white: points("F15 H13 F12 I12 F11 J11 G10 J10 E9 I8 K7 F6 J5"),
    ask: "release",
    target: "H8",
    reason: "4·4",
    open: { name: "세로", stones: ["H9", "H10", "H11"] },
    release: {
      kind: "six",
      line: { name: "대각선", stones: ["E11", "F10", "I7"] },
      spot: "G9",
    },
    choices: [
      {
        at: "D12",
        made: "셋",
        reply: "C13",
        three: { name: "대각선", stones: ["D12", "E11", "F10"] },
      },
      { at: "G12", made: "셋", reply: "F13", fate: "still" },
      { at: "H7", made: "사", reply: "H8", fate: "taken" },
      { at: "J6", made: null, reply: "H8", fate: "quiet" },
    ],
    answer: "D12",
  },
  {
    id: "revive-5",
    from: "1-2/6/85/18",
    black: points("G10 G9 H9 I9 G8 I8 J8 J7 G6"),
    white: points("F11 G11 E10 F10 E9 H8 G7 I6 K6"),
    ask: "block",
    target: "J9",
    reason: "4·4",
    open: { name: "가로", stones: ["G9", "H9", "I9"] },
    made: "F5",
    three: { name: "대각선", stones: ["F5", "G6", "I8"] },
    release: {
      kind: "filled",
      line: { name: "대각선", stones: ["F5", "G6", "I8"] },
      spot: "H7",
    },
    choices: ["E4", "H7", "J9"],
    answer: "H7",
    whiteWins: {
      at: "H12",
      line: { name: "대각선", stones: ["E9", "F10", "G11"] },
    },
  },
  {
    id: "revive-6",
    from: "2-2/6/517/18",
    black: points("G8 H8 I8 G7 H7 I7 G6 H6 J6"),
    white: points("G10 K10 G9 H9 E8 J8 J7 F5 G5"),
    ask: "block",
    target: "I6",
    reason: "3·3",
    open: { name: "가로", stones: ["G6", "H6", "J6"] },
    made: "E9",
    three: { name: "대각선", stones: ["E9", "G7", "H6"] },
    release: {
      kind: "closed",
      line: { name: "세로", stones: ["I7", "I8"] },
      left: { name: "대각선", stones: ["G8", "H7"] },
    },
    choices: ["D10", "F8", "I5"],
    answer: "I5",
  },
];

/** 끝에 따라 두는 장면의 판(2-2/6/195/34)과 막힌 셋이 열린 넷이 될 자리 */
export const REVIVE_LINE_SCENE = {
  black: points("K12 L12 I11 I10 H9 F8 E7 G7 H7 I7 F6 G6 H6 I6 I5 J5 H4"),
  white: points("I12 H11 J11 K11 J10 E9 G9 I9 K9 H8 F7 E6 J6 H5 I4 J4 K4"),
  target: "G5",
};

export const REVIVE_LINE: StudyLine = {
  id: "line-revive",
  name: "막힌 셋 되살리기",
  summary:
    "흑 차례예요. 대각선 셋 E7·F6·H4는 G5가 3·3 금지라 막혀 있어요. 사를 만들어 금지를 풀고 이 셋을 다시 써요.",
  learner: 0,
  moves: [
    {
      move: "F9",
      note: "대각선 H7·I6·J5와 이어져 사가 돼요. 백이 막을 곳은 G8 하나뿐이에요.",
    },
    {
      move: "G8",
      note: "세로 G6·G7 줄은 G5에 두면 열린 셋이 될 줄인데, 백이 막은 G8이 이 줄의 끝도 막았어요. 이제 G5에 두면 열린 셋은 대각선 H6·I7 줄 하나뿐이라 금지가 아니에요.",
    },
    {
      move: "G5",
      note: "막혀 있던 대각선 셋이 열린 넷이 됐어요. 백은 D8과 I3 가운데 한 곳만 막을 수 있어요.",
    },
    {
      move: "D8",
      branches: [
        [{ move: "I3" }, { move: "D8", note: "다섯이 되어 흑이 이겨요." }],
      ],
    },
    { move: "I3", note: "다섯이 되어 흑이 이겨요." },
  ],
  source:
    "컴퓨터끼리 둔 판 2-2/6/195/34 · 『Renju for Beginners』 2.3절 그림 8",
};

export const REVIVE_SET = {
  id: "revive",
  title: "되살아나는 셋(흑)",
  summary:
    "내가 흑이에요. 한 수 더 두면 양쪽 끝이 다 빈 넷(열린 넷)이 되는 셋을 열린 셋, 한 수 더 두면 다섯이 되는 넷을 사라고 해요. 열린 넷도 사로 치고, 돌 사이가 한 칸 비어도 셋이나 사로 쳐요.\n흑은 두면 열린 셋이 둘 이상 생기는 자리(3·3)나 사가 둘 이상 생기는 자리(4·4)에 둘 수 없고, 이런 금지 자리는 판에 ×로 보여요. 두면 다섯이 되는 자리나 사 하나와 열린 셋 하나만 생기는 자리는 둘 수 있고, 백에게는 금지가 없어요.\n내 셋을 열린 넷으로 만들 자리가 모두 금지면, 백이 막지 않았어도 그 셋을 열린 넷으로 이을 수 없어요. 이런 셋을 막힌 셋이라고 해요. 다른 곳에 사나 셋을 만들어 백이 막는 사이에 금지가 풀리면 막힌 셋을 다시 쓸 수 있고, 이것을 되살아나는 셋이라고 해요. 다섯이 될 자리가 하나뿐인 사를 만들면 백이 막을 곳이 하나로 정해지고, 열린 셋을 만들면 백이 막을 곳을 골라요.\n열린 셋도 사도 둘 이상 생기지 않게 되면 3·3과 4·4 금지가 풀려요. 이 묶음의 정답에서 금지가 풀리는 까닭은 두 가지예요. 백이 막은 돌이 금지를 이루던 한 줄도 막거나, 내가 새로 둔 돌 때문에 한 줄이 다섯이 아니라 여섯이 돼요. 흑은 정확히 다섯을 만들어야 이겨요.\n「금지에서 빠져나오기」는 백이 노리는 금지 자리를 푸는 묶음이고, 여기서는 금지에 막힌 내 셋을 다시 써요. 한 줄을 못 쓰게 해 금지를 푸는 원리는 그 묶음의 셋째 방법과 같아요. 3·3과 4·4 금지만 다뤄요. 마지막은 처음부터 끝까지 따라 두는 장면이에요.",
};

/** 수 배우기 목록에 보일 차례: 문제들, 끝에 따라 두는 장면 */
export const REVIVE_IDS: readonly string[] = [
  ...REVIVE_PUZZLES.map((p) => p.id),
  REVIVE_LINE.id,
];
