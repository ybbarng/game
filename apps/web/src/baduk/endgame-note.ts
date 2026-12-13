/*
 * 단원 「끝내기 기초」의 설명 쪽 셋(docs/25 7-1 「곳이 넷일 때의 역끝내기 셈」): 곳이 넷이면 역끝내기를 후수처럼 세도 첫 수가 같은 경우가 많고,
 * 선수를 두고 받아 곳이 셋 남으면 역끝내기 셈이 다시 필요하며, 셋이 남아도 후수 둘의 크기가 같으면 후수처럼 센 풀이는
 * 역끝내기와 다른 곳을 가르지 못한다.
 * 그림 판 둘은 문제 묶음에 넣지 않는 9줄 판이다. 끝내기 셈(endgame-count.ts)과 엔진 끝내기 읽기(`endgameReader`)가 첫 수마다
 * 같은 점수 차를 내는 판으로 골랐고(판 찾기는 docs/25 7-1), 글 속 숫자·자리는 모두 여기서 센 값이다.
 * endgame-note.test.ts가 엔진으로 같은 값과 주장을 다시 센다.
 */
import { pointName } from "@game/baduk-engine";

import {
  bestSpots,
  type CountRules,
  type CountSpot,
  FULL_COUNT,
  firstValues,
  playLine,
  REVERSE_AS_GOTE,
} from "./endgame-count";
import type { BadukPuzzle } from "./puzzles";
import { PUZZLE_SIZE } from "./study";
import { endgameSpots } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

/** 판 글자(맨 윗줄이 9줄, X 흑·O 백)와 곳으로 그림 판을 만든다 */
function noteBoard(id: string, grid: readonly string[], spots: string[][]) {
  const black: string[] = [];
  const white: string[] = [];
  grid.forEach((row, y) => {
    [...row].forEach((c, x) => {
      const name = pointName(y * PUZZLE_SIZE + x, PUZZLE_SIZE);
      if (c === "X") black.push(name);
      if (c === "O") white.push(name);
    });
  });
  return {
    id,
    kind: "endgame",
    mode: "four",
    black,
    white,
    spots,
    // 문제 꼴(`BadukPuzzle`)이 요구하는 칸이라 채운다. 그림 전용이라 판정·해설에 쓰이지 않는다
    target: "A1",
    solution: "A1",
  } satisfies Endgame;
}

/** 곳이 넷인 그림: 백의 선수 자리 하나와 후수 셋, 흑의 선수는 없다 */
export const FOUR_NOTE_BOARD = noteBoard(
  "note-four",
  [
    "....XO...",
    "...X.O...",
    "...XOO...",
    "...XO....",
    "...X.O...",
    "..X.O....",
    ".XXOOOO..",
    "..XO.XOO.",
    ".XXX..O..",
  ],
  [["E8"], ["E5"], ["D4"], ["E2", "E1", "F1"]],
);

/** 흑의 선수가 낀 그림: 선수를 두고 백이 받으면 백의 선수 자리 하나와 후수 둘이 남는다 */
export const SENTE_NOTE_BOARD = noteBoard(
  "note-sente",
  [
    "..X..OOO.",
    ".XXO.XO..",
    "..XXXXOO.",
    "....X.O..",
    ".....XO..",
    "....XO...",
    "...XX.OO.",
    "....XO...",
    "...X.O...",
  ],
  [["D9", "E9", "E8"], ["F6"], ["F3"], ["E1"]],
);

const named = (p: number) => pointName(p, PUZZLE_SIZE);

/** 곳의 종류 이름 */
export const spotKindName = (s: CountSpot) =>
  s.blackSente && s.whiteSente
    ? "양선수"
    : s.blackSente
      ? "흑의 선수"
      : s.whiteSente
        ? "백의 선수 자리"
        : "후수";

/** 그림 판의 곳마다 이름·흑이 둘 자리·크기·선수인지(엔진 `endgameSpots`) */
export function noteSpots(board: Endgame) {
  return endgameSpots(board).map((s) => ({
    label: s.label,
    move: named(s.move),
    at: s.move,
    reply: s.mine.replies.map(named).join("·"),
    stones: s.mine.stones,
    count: {
      size: s.size,
      blackSente: s.blackSente,
      whiteSente: s.whiteSente,
    } satisfies CountSpot,
  }));
}

/** 흑이 그 곳부터 둘 때 흑이 먼저 두는 곳과 백이 먼저 두는 곳(이름 차례)과 크기 합 */
function sides(
  spots: readonly { label: string; count: CountSpot }[],
  first: number,
  rules: CountRules = FULL_COUNT,
) {
  const counts = spots.map((s) => s.count);
  const line = playLine(counts, first, rules);
  const pick = (by: 1 | 2) =>
    line
      .filter((m) => m.by === by)
      .map((m) => spots[m.spot] as { label: string; count: CountSpot });
  const black = pick(1);
  const white = pick(2);
  const sum = (xs: typeof black) => xs.reduce((a, s) => a + s.count.size, 0);
  return {
    black: black.map((s) => s.label),
    white: white.map((s) => s.label),
    blackSum: sum(black),
    whiteSum: sum(white),
    /** 첫 수 뒤로 두는 차례: 곳 이름, 둔 편, 그 편의 선수인지(상대가 받아 다시 그 편 차례) */
    /** 같은 값의 다른 갈래가 있는 수순인가(글이 「예를 들어」로 한 갈래임을 밝힌다) */
    branch: line.some((m) => m.ties > 1),
    after: line.slice(1).map((m) => {
      const c = (spots[m.spot] as { count: CountSpot }).count;
      return {
        label: (spots[m.spot] as { label: string }).label,
        by: m.by,
        sente: m.by === 1 ? c.blackSente : c.whiteSente,
      };
    }),
  };
}

/** 곳 하나뿐인 값들에서 그 하나(여럿이면 멈춘다) */
function only(xs: readonly number[], what: string): number {
  if (xs.length !== 1) throw new Error(`설명 그림: 하나가 아니다(${what})`);
  return xs[0] as number;
}

/**
 * 곳이 넷인 그림: 곳마다 크기·종류, 셈으로 고른 첫 수(큰 후수), 역끝내기부터 막을 때와 큰 후수부터 둘 때 흑·백이 먼저 두는 곳,
 * 두 순서의 점수 차 차이, 역끝내기를 후수로 친 셈이 고르는 첫 수
 */
export const FOUR_NOTE = (() => {
  const spots = noteSpots(FOUR_NOTE_BOARD);
  const counts = spots.map((s) => s.count);
  const best = only(bestSpots(counts), "가장 좋은 첫 수");
  const naive = only(
    bestSpots(counts, REVERSE_AS_GOTE),
    "후수로 친 셈의 첫 수",
  );
  const rev = only(
    counts.flatMap((c, i) => (c.whiteSente && !c.blackSente ? [i] : [])),
    "백의 선수 자리",
  );
  const vals = firstValues(counts);
  return {
    spots: spots.map((s) => ({
      label: s.label,
      move: s.move,
      size: s.count.size,
      kind: spotKindName(s.count),
    })),
    best: spots[best]?.label as string,
    naive: spots[naive]?.label as string,
    rev: spots[rev]?.label as string,
    revFirst: sides(spots, rev),
    bestFirst: sides(spots, best),
    /** 큰 후수부터 둘 때가 역끝내기부터 막을 때보다 점수 차가 몇 점 큰가(셈 값 차이의 절반) */
    gap: ((vals[best] as number) - (vals[rev] as number)) / 2,
  };
})();

/**
 * 흑의 선수가 낀 그림: 흑의 선수와 백이 받는 자리, 주고받은 뒤 남은 세 곳(역끝내기 자리, 큰 후수, 작은 후수)의 크기와
 * 셈으로 고른 둘째 수, 두 순서의 점수 차 차이
 */
export const SENTE_NOTE = (() => {
  const spots = noteSpots(SENTE_NOTE_BOARD);
  const sente = only(
    spots.flatMap((s, i) => (s.count.blackSente ? [i] : [])),
    "흑의 선수",
  );
  const rest = spots.filter((_, i) => i !== sente);
  const counts = rest.map((s) => s.count);
  const rev = only(
    counts.flatMap((c, i) => (c.whiteSente ? [i] : [])),
    "백의 선수 자리",
  );
  const gotes = rest
    .map((s, i) => ({ ...s, i }))
    .filter((s) => s.i !== rev)
    .sort((a, b) => b.count.size - a.count.size);
  const [big, small] = gotes;
  if (!big || !small) throw new Error("설명 그림: 후수가 둘이 아니다");
  const best = only(bestSpots(counts), "남은 세 곳의 첫 수");
  const vals = firstValues(counts);
  const other = best === rev ? big.i : rev;
  const s = spots[sente];
  if (!s) throw new Error("설명 그림: 흑의 선수가 없다");
  return {
    labels: spots.map((x) => x.label),
    sente: { label: s.label, move: s.move, stones: s.stones, reply: s.reply },
    rev: {
      label: rest[rev]?.label as string,
      move: rest[rev]?.move as string,
      size: rest[rev]?.count.size as number,
    },
    big: { label: big.label, move: big.move, size: big.count.size },
    small: { label: small.label, move: small.move, size: small.count.size },
    best: rest[best]?.label as string,
    /** 셈으로 고른 곳부터 둘 때가 다른 쪽(역끝내기냐 큰 후수냐)보다 점수 차가 몇 점 큰가 */
    gap: ((vals[best] as number) - (vals[other] as number)) / 2,
  };
})();

/**
 * 후수 둘의 크기가 같은 세 곳(「역끝내기냐 큰 후수냐」 그림)을 역끝내기를 후수로 친 셈으로 볼 때: 곳마다 그곳부터 두면
 * 흑이 먼저 두는 곳의 크기 합. 모두 같으면 그 셈은 어느 곳부터 두어도 같다고 본다
 */
export function naiveBlackSums(
  spots: readonly { label: string; count: CountSpot }[],
): number[] {
  return spots.map((_, i) => sides(spots, i, REVERSE_AS_GOTE).blackSum);
}
