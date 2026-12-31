import {
  groupOf,
  ladderMoves,
  pointAt,
  pointName,
  step,
  tryPlace,
} from "@game/baduk-engine";

import { copula, obj, ra, ro, subj, topic, wa } from "@/lib/josa";
import {
  FOUR_NOTE,
  FOUR_NOTE_BOARD,
  naiveBlackSums,
  noteSpots,
  SENTE_NOTE,
  SENTE_NOTE_BOARD,
} from "./endgame-note";
import {
  BADUK_PUZZLE_SETS,
  type BadukPuzzle,
  type RaceEyeConcept,
} from "./puzzles";
import {
  type CountRules,
  FULL_RULES,
  judgeByCount,
  type RaceLiberties,
  type RaceTally,
  raceCounts,
} from "./race-eyes";
import {
  defenseFor,
  endgameGain,
  koLossStones,
  PUZZLE_SIZE,
  puzzleState,
  raceProblem,
  spotMoveOf,
  spotSizesOf,
  spotsOf,
} from "./study";
import {
  compareStory,
  endgameSpots,
  falseSente,
  falseSenteText,
  placeName,
  playLine,
  raceTallyWords,
  SPOT_LABELS,
  stakeOf,
  turnedPoints,
} from "./study-explain";
import type { BadukLesson, BadukScene } from "./tutorial";

/*
 * 바둑 수 배우기의 단원(docs/23 바둑): 패로 버티기, 긴 축과 축머리, 포석, 끝내기 기초, 정석(돌 모양 이름).
 * 규칙 배우기(tutorial.ts)를 마친 사람이 읽는다. 그래서 거기서 뜻을 알린 말(활로·단수·따내기·패·팻감·귀·변·집 등)은 그냥 쓰고,
 * 새 말은 여기서 처음 쓸 때 뜻을 먼저 알린다(study-lessons-terms.test.ts가 두 글을 이어 읽어 본다).
 * 패·축 그림은 문제 자료에서 판을 만들고 글의 자리 이름도 자료에서 읽는다. 그래서 그림·글·문제가 어긋나지 않는다.
 * 판에 관한 말(단수가 되는 자리, 빠져나가는 쪽, 둘러싼 돌 수)은 study-lessons.test.ts가 엔진으로 확인한다.
 */

const puzzle = <K extends BadukPuzzle["kind"]>(id: string, kind: K) => {
  const found = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (p) => p.id === id,
  );
  if (!found || found.kind !== kind)
    throw new Error(`단원 그림에 쓸 문제가 없다: ${id}`);
  return found as Extract<BadukPuzzle, { kind: K }>;
};

/** 문제의 처음 판(수를 먼저 두는 문제는 둔 뒤)을 그림으로 */
function sceneOf(
  p: BadukPuzzle,
  marks: Readonly<Record<string, string>> = {},
): BadukScene {
  const { board } = puzzleState(p);
  const black: string[] = [];
  const white: string[] = [];
  board.forEach((cell, at) => {
    if (cell === 1) black.push(pointName(at, PUZZLE_SIZE));
    if (cell === 2) white.push(pointName(at, PUZZLE_SIZE));
  });
  return { black, white, marks };
}

/** 패 그림: 백이 방금 패를 따냈다(팻감 쓰기 첫 문제) */
export const KO_LESSON_PUZZLE = puzzle("ko-threat-1", "kofight");
/** 패 잇기 그림(패 잇기 첫 문제) */
export const KO_CONNECT_LESSON_PUZZLE = puzzle("ko-connect-1", "kofight");
/** 끝내기 크기 그림(큰 끝내기부터 첫 문제) */
export const ENDGAME_SIZE_PUZZLE = puzzle("endgame-bigger-1", "endgame");
/** 선수 그림(선수 끝내기부터 첫 문제) */
export const ENDGAME_SENTE_PUZZLE = puzzle("endgame-sente-1", "endgame");
/** 긴 축 그림(긴 축 첫 문제) */
export const LADDER_LESSON_PUZZLE = puzzle("long-ladder-1", "capture");
/** 축머리 그림(축머리 첫 문제) */
export const BREAKER_LESSON_PUZZLE = puzzle("breaker-1", "capture");

/** 축 문제에서 정답이 아닌 다른 쪽 활로 */
export function otherSide(p: Extract<BadukPuzzle, { kind: "capture" }>) {
  const scene = sceneOf(p);
  const right = p.solution;
  const col = "ABCDEFGHJ";
  const [x, y] = [
    col.indexOf(p.target[0] as string),
    Number(p.target.slice(1)),
  ];
  const around = [
    `${col[x - 1] ?? ""}${y}`,
    `${col[x + 1] ?? ""}${y}`,
    `${col[x]}${y - 1}`,
    `${col[x]}${y + 1}`,
  ].filter(
    (n) =>
      /^[A-HJ][1-9]$/.test(n) &&
      !scene.black.includes(n) &&
      !scene.white.includes(n) &&
      n !== right,
  );
  return around[0] ?? "";
}

/**
 * 축에서 백이 뻗어 가는 자리들(그림의 ·). 백은 문제 화면과 같은 수(`defenseFor`)로 받는다.
 * `ignore`를 주면 그 돌(축머리)이 없다고 보고 축이 되는 쪽으로 몬다. 그래서 축머리에 닿아 빠져나가는 길이 나온다
 */
export function ladderPath(
  p: Extract<BadukPuzzle, { kind: "capture" }>,
  first: string,
  ignore?: string,
): string[] {
  const target = pointAt(p.target, PUZZLE_SIZE);
  let state = puzzleState(p);
  let move = pointAt(first, PUZZLE_SIZE);
  const path: string[] = [];
  for (let i = 0; i < 30; i++) {
    const mine = step(state, 0, { type: "place", at: move });
    if (!mine.ok) break;
    state = mine.state;
    if (state.board[target] !== 2) break;
    const reply = defenseFor(p, state, i);
    const theirs = step(state, 1, reply);
    if (!theirs.ok) break;
    state = theirs.state;
    if (reply.type === "place") path.push(pointName(reply.at, PUZZLE_SIZE));
    const libs = groupOf(state.board, target).liberties;
    if (libs.length !== 2) break;
    const board = [...state.board];
    if (ignore) board[pointAt(ignore, PUZZLE_SIZE)] = 0;
    const next = libs.find(
      (l) =>
        ladderMoves(
          board,
          1,
          target,
          l,
          ignore ? undefined : new Set(state.positions),
        ) !== null,
    );
    if (next === undefined) break;
    move = next;
  }
  return path;
}

const dots = (path: readonly string[]) =>
  Object.fromEntries(path.map((n) => [n, "·"]));

const KO = KO_LESSON_PUZZLE;
const LADDER = LADDER_LESSON_PUZZLE;
const LADDER_WRONG = otherSide(LADDER);
const BREAKER = BREAKER_LESSON_PUZZLE;
const BREAKER_WRONG = otherSide(BREAKER);
/** 긴 축 그림: A에서 몰 때 백이 뻗어 가는 길 */
export const LADDER_LESSON_PATH = ladderPath(LADDER, LADDER.solution);
/** 축머리 그림: B에서 몰 때 백이 뻗어 가다 축머리에 닿는 길 */
export const BREAKER_WRONG_PATH = ladderPath(
  BREAKER,
  BREAKER_WRONG,
  BREAKER.breaker,
);
/** 축머리 그림: A에서 몰 때 백이 뻗어 가는 길(축머리를 만나지 않는다) */
export const BREAKER_RIGHT_PATH = ladderPath(BREAKER, BREAKER.solution);

const KO_CONNECT = KO_CONNECT_LESSON_PUZZLE;
const KO_CONNECT_THREAT = KO_CONNECT.setup[KO_CONNECT.setup.length - 1] ?? "";
/** 패 잇기 그림: 패를 지면 잃는 흑 돌 자리 */
export const KO_CONNECT_LOST = koLossStones(KO_CONNECT).map((p) =>
  pointName(p, PUZZLE_SIZE),
);
/** 패 잇기 그림: 팻감이 노리는 흑 돌 수 */
export const KO_CONNECT_THREATENED = groupOf(
  puzzleState(KO_CONNECT).board,
  pointAt(KO_CONNECT.target, PUZZLE_SIZE),
).stones.length;

const COUNT = ["", "한", "두", "세", "네", "다섯"];

/** 끝내기 한 곳을 흑·백이 먼저 둘 때의 점수 변화와 점수 차 변화 */
export function spotStory(
  p: Extract<BadukPuzzle, { kind: "endgame" }>,
  index: 0 | 1,
) {
  const { board } = puzzleState(p);
  const spot = spotsOf(p)[index];
  const move = pointName(spotMoveOf(board, spot), PUZZLE_SIZE);
  const black = endgameGain(board, spot, 1);
  const white = endgameGain(board, spot, 2);
  return {
    move,
    black,
    white,
    /** 흑이 먼저 두면 점수 차(흑 − 백)가 늘어나는 만큼 */
    up: black.black - black.white,
    /** 백이 먼저 두면 점수 차가 줄어드는 만큼 */
    down: white.white - white.black,
    size: spotSizesOf(p)[index],
  };
}

/** 「흑 점수는 2점 늘고, 백 점수는 1점 줄어요」처럼 점수 변화를 글로 */
export function gainText(g: { black: number; white: number }): string {
  const verb = (n: number, last: boolean) =>
    n > 0 ? (last ? "늘어요" : "늘고") : last ? "줄어요" : "줄고";
  const parts = [
    ["흑", g.black],
    ["백", g.white],
  ].filter(([, n]) => n !== 0) as [string, number][];
  if (parts.length === 0) return "두 편 점수가 그대로예요";
  const particle = parts.length === 1 ? "가" : "는";
  return parts
    .map(
      ([who, n], k) =>
        `${who} 점수${particle} ${Math.abs(n)}점 ${verb(n, k === parts.length - 1)}`,
    )
    .join(", ");
}

export const SIZE_STORY = {
  A: spotStory(ENDGAME_SIZE_PUZZLE, 0),
  B: spotStory(ENDGAME_SIZE_PUZZLE, 1),
};
const SENTE = ENDGAME_SENTE_PUZZLE;
const SENTE_INDEX = spotsOf(SENTE)[0].includes(
  pointAt(SENTE.solution, PUZZLE_SIZE),
)
  ? 0
  : 1;
const SENTE_LABEL = SENTE_INDEX === 0 ? "A" : "B";
const GOTE_LABEL = SENTE_INDEX === 0 ? "B" : "A";
/** 선수 그림의 두 곳 크기 [선수, 후수] */
export const SENTE_SIZES: readonly [number, number] = [
  spotSizesOf(SENTE)[SENTE_INDEX],
  spotSizesOf(SENTE)[SENTE_INDEX === 0 ? 1 : 0],
];
/** 끝내기 그림의 A·B(·C) 자리: 곳마다 흑이 둘 가장 좋은 자리 */
const endgameMarks = (p: Extract<BadukPuzzle, { kind: "endgame" }>) => {
  const { board } = puzzleState(p);
  return Object.fromEntries(
    spotsOf(p).map((spot, i) => [
      pointName(spotMoveOf(board, spot), PUZZLE_SIZE),
      SPOT_LABELS[i] ?? "",
    ]),
  );
};

/**
 * 역끝내기·양선수 그림(각 묶음 첫 문제): 정답 곳(그림 이름·자리), 흑이 두면·백이 두면 새로 단수가 되는 돌 수와 받는 자리,
 * 나머지 곳 이름, 곳 크기, 흑이 정답에 둔 뒤 백·흑이 두는 자리. 글의 숫자·자리는 모두 여기서 읽는다(study-lessons.test.ts가 엔진으로 다시 본다)
 */
function orderStory(p: Extract<BadukPuzzle, { kind: "endgame" }>) {
  const spots = endgameSpots(p);
  const right = pointAt(p.solution, PUZZLE_SIZE);
  const key = spots.find((s) => s.spot.includes(right));
  if (!key) throw new Error(`${p.id}: 정답 곳이 없다`);
  const rest = spots.filter((s) => s !== key);
  const names = (ps: readonly number[]) =>
    ps.map((q) => pointName(q, PUZZLE_SIZE)).join("·");
  return {
    label: key.label,
    move: pointName(key.move, PUZZLE_SIZE),
    /** 흑이 두면 새로 단수가 되는 백 돌 수와 백이 받는 자리 */
    black: { stones: key.mine.stones, reply: names(key.mine.replies) },
    /** 백이 두면 새로 단수가 되는 흑 돌 수와 흑이 받는 자리 */
    white: { stones: key.theirs.stones, reply: names(key.theirs.replies) },
    others: rest.map((s) => s.label),
    /** 그림의 곳 이름 모두(A·B·C) */
    labels: spots.map((s) => s.label),
    sizes: spots.map((s) => s.size),
    line: playLine(p, key.move),
  };
}

/** 이어 두는 자리를 글에 쓸 이름(끝내기 곳이면 「A(D9)」) */
const lineNames = (
  p: Extract<BadukPuzzle, { kind: "endgame" }>,
  line: { white: string; black: string },
) => ({ white: placeName(p, line.white), black: placeName(p, line.black) });

/** 역끝내기 그림(역끝내기 첫 문제) */
export const ENDGAME_REVERSE_PUZZLE = puzzle("endgame-reverse-1", "endgame");
/** 양선수 그림(양선수 첫 문제) */
export const ENDGAME_DOUBLE_PUZZLE = puzzle("endgame-double-1", "endgame");
export const REVERSE_STORY = orderStory(ENDGAME_REVERSE_PUZZLE);
export const DOUBLE_STORY = orderStory(ENDGAME_DOUBLE_PUZZLE);
/** 역끝내기냐 큰 후수냐 그림(그 묶음 첫 문제) */
export const ENDGAME_COMPARE_PUZZLE = puzzle("endgame-compare-7", "endgame");
/**
 * 역끝내기냐 큰 후수냐 그림의 글에 쓰는 것: 세 곳 이름·자리·크기, 백이 선수로 둘 때 흑이 받는 자리,
 * 두 순서에서 이어 두는 자리, 두 순서의 점수 차 차이. 모두 엔진으로 읽는다(study-lessons.test.ts가 다시 본다)
 */
export const COMPARE_STORY = (() => {
  const p = ENDGAME_COMPARE_PUZZLE;
  const c = compareStory(p);
  return {
    rev: {
      label: c.rev.label,
      move: pointName(c.rev.move, PUZZLE_SIZE),
      size: c.rev.size,
    },
    big: { label: c.big.label, size: c.big.size },
    small: { label: c.small.label, size: c.small.size },
    stones: c.rev.theirs.stones,
    reply: c.rev.theirs.replies.map((q) => pointName(q, PUZZLE_SIZE)).join("·"),
    revWins: c.revWins,
    gap: c.gap,
  };
})();
const CMP = COMPARE_STORY;
const CMP_SUM = CMP.rev.size + CMP.small.size;
/** 역끝내기냐 큰 후수냐 그림의 후수 두 곳 이름(「A·C」) */
const CMP_GOTES = [CMP.big.label, CMP.small.label].sort().join("·");
/** 그 그림의 곳마다 이름, 걸린 돌, 누가 먼저 두느냐에 따라 주인이 바뀌는 자리(study-lessons.test.ts가 끝난 판을 견준다) */
const CMP_SIZES = (() => {
  const { board } = puzzleState(ENDGAME_COMPARE_PUZZLE);
  const { rev, big, small } = compareStory(ENDGAME_COMPARE_PUZZLE);
  const names = (ps: readonly number[]) =>
    ps.map((q) => pointName(q, PUZZLE_SIZE)).join("·");
  const read = (s: typeof rev) => {
    const turned = turnedPoints(board, s.spot);
    const held = stakeOf(board, s.spot);
    const stones = held && names(held.stones);
    return {
      name: `${s.label}(${names([s.move])})`,
      count: turned.length,
      turned: names(turned),
      stake:
        stones === null
          ? ""
          : held?.kind === "잡는다"
            ? `백 ${obj(stones)} 잡아요`
            : `흑 ${subj(stones)} 살아요`,
    };
  };
  return { rev: read(rev), big: read(big), small: read(small) };
})();
/** 그 그림의 후수 두 곳에서, 백이 두면 흑 돌이 단수가 되는데도 백의 선수가 아닌 까닭 */
const CMP_FALSE_SENTE = (() => {
  const { board } = puzzleState(ENDGAME_COMPARE_PUZZLE);
  const { rev, big, small } = compareStory(ENDGAME_COMPARE_PUZZLE);
  return [big, small].map((s) => {
    const why = falseSente(board, s.spot);
    if (!why) throw new Error(`${s.label}: 단수가 되는 자리가 없다`);
    return falseSenteText(
      s.label,
      why,
      [rev, big, small].filter((x) => x !== s),
    );
  });
})();
/** 그 그림의 세 곳 이름(「A·B·C」) */
const CMP_ALL = [CMP.rev.label, CMP.big.label, CMP.small.label]
  .sort()
  .join("·");
/**
 * 「후수 둘의 크기가 같으면」: 역끝내기를 후수로 친 셈으로 본 그 그림의 세 곳에서, 곳마다 그곳부터 둘 때 흑이 먼저 두는 곳의 크기 합.
 * 글이 「어느 곳부터 두어도 같다」고 하니 모두 같고 후수 둘의 크기도 같아야 한다(다르면 단원을 만들 때 멈춘다)
 */
const CMP_NAIVE_SUM = (() => {
  const sums = naiveBlackSums(noteSpots(ENDGAME_COMPARE_PUZZLE));
  const [first] = sums;
  if (
    first === undefined ||
    sums.some((s) => s !== first) ||
    CMP.big.size !== CMP.small.size
  )
    throw new Error("역끝내기냐 큰 후수냐 그림: 후수로 친 셈이 곳마다 다르다");
  return first;
})();
/** 「곳이 넷이면」 그림의 백의 선수 자리 크기 */
const FOUR_REV_SIZE = (() => {
  const s = FOUR_NOTE.spots.find((x) => x.label === FOUR_NOTE.rev);
  if (!s) throw new Error("곳이 넷인 그림: 백의 선수 자리가 없다");
  return s.size;
})();
/** 「역끝내기냐 큰 후수냐」 그림에서 역끝내기부터 막을 때 흑이 먼저 두는 곳(「B·C」) */
const CMP_REV_SIDE = [CMP.rev.label, CMP.small.label].sort().join("·");
/** 「A(E8)는 백의 선수 자리로 2점짜리」·「B(E5)는 2점짜리 후수」 */
const spotWords = (s: {
  label: string;
  move: string;
  size: number;
  kind: string;
}) =>
  s.kind === "후수"
    ? `${topic(`${s.label}(${s.move})`)} ${s.size}점짜리 후수`
    : `${topic(`${s.label}(${s.move})`)} ${ro(s.kind)} ${s.size}점짜리`;
/**
 * 첫 수 뒤로 두는 차례를 글로: 「그 뒤 백이 D, 흑이 B, 백이 C에 둬요.」, 선수면 「백이 A에 선수로 두고 흑이 받아요. 다시 백 차례예요.」
 */
function afterText({
  after,
  branch,
}: {
  after: readonly { label: string; by: 1 | 2; sente: boolean }[];
  branch: boolean;
}): string {
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length > 0) out.push(`${run.join(", ")}에 둬요.`);
    run = [];
  };
  for (const m of after) {
    const who = m.by === 1 ? "흑이" : "백이";
    const other = m.by === 1 ? "백이" : "흑이";
    const turn = m.by === 1 ? "흑 차례" : "백 차례";
    if (m.sente) {
      flush();
      out.push(
        `${who} ${m.label}에 선수로 두고 ${other} 받아요. 다시 ${copula(turn)}.`,
      );
    } else run.push(`${who} ${m.label}`);
  }
  flush();
  // 크기가 같은 곳이 있어 같은 값의 다른 차례도 있으면, 이 차례가 그 가운데 하나임을 밝힌다
  return `${branch ? "예를 들어 " : ""}그 뒤 ${out.join(" ")}`;
}

/** 역끝내기 그림의 세 곳 크기(모두 같다. 글이 「세 곳 모두 n점짜리」라 하니 다르면 단원을 만들 때 멈춘다) */
const REVERSE_SIZE = (() => {
  const [first, ...rest] = REVERSE_STORY.sizes;
  if (first === undefined || rest.some((s) => s !== first))
    throw new Error("역끝내기 그림: 세 곳 크기가 다르다");
  return first;
})();
/**
 * 크기 그림에서 두는 차례에 따른 점수 차 변화: 큰 A부터 두고 백이 B에 둘 때, 작은 B부터 두고 백이 A에 둘 때.
 * 곳마다 따로 센 값(흑이 먼저 둘 때 느는 만큼 − 백이 먼저 둘 때 주는 만큼)이다
 */
export const ORDER_GAIN = {
  bigFirst: SIZE_STORY.A.up - SIZE_STORY.B.down,
  smallFirst: SIZE_STORY.B.up - SIZE_STORY.A.down,
};

/** 선수 그림: 흑이 선수를 둔 뒤 백이 받는 자리(문제 화면과 같은 수) */
export const SENTE_REPLY = (() => {
  const after = step(puzzleState(SENTE), 0, {
    type: "place",
    at: pointAt(SENTE.solution, PUZZLE_SIZE),
  });
  if (!after.ok) throw new Error("선수 그림: 둘 수 없다");
  const reply = defenseFor(SENTE, after.state, 0);
  if (reply.type !== "place") throw new Error("선수 그림: 백이 받지 않는다");
  return pointName(reply.at, PUZZLE_SIZE);
})();

/**
 * 단수가 아니어도 선수인 수의 그림: 흑이 `move`에 두면 백 `cut`을 이을 자리가 `chase` 하나만 남고, 백이 받지 않으면
 * `chase`(단수) → 백 `run` → `take`로 잡힌다. 백은 `chase`로 이어 받는다(study-lessons.test.ts가 엔진으로 두어 본다).
 * 백은 F1이나 G2에 받아도 두 점을 살리지만(G1은 잡힌다), 글은 잇는 수 하나만 보인다
 */
export const CUT_SENTE = {
  black: ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9"],
  white: ["E1", "E2", "F3", "E4", "E5", "E6", "E7", "E8", "E9"],
  move: "E3",
  cut: ["E2", "E1"],
  chase: "F2",
  run: "F1",
  take: "G1",
};

/** 선수 그림: 흑이 후수 곳에 두면 따내는 백 돌 수(0이면 따내지 않는다) */
export const GOTE_CAPTURE = (() => {
  const { board } = puzzleState(SENTE);
  const solution = pointAt(SENTE.solution, PUZZLE_SIZE);
  const gote = spotsOf(SENTE)
    .map((spot) => spotMoveOf(board, spot))
    .find((m) => m !== solution);
  if (gote === undefined) throw new Error("선수 그림: 후수 곳이 없다");
  const placed = tryPlace(board, gote, 1);
  return placed.ok ? placed.captured.length : 0;
})();

/** 선수 그림: 흑이 선수를 두면 새로 단수가 되는 백 돌 수 */
export const SENTE_THREATENED = (() => {
  const { board } = puzzleState(SENTE);
  const placed = tryPlace(board, pointAt(SENTE.solution, PUZZLE_SIZE), 1);
  if (!placed.ok) throw new Error("선수 그림: 둘 수 없다");
  let n = 0;
  for (let q = 0; q < placed.board.length; q++)
    if (
      placed.board[q] === 2 &&
      groupOf(placed.board, q).liberties.length === 1 &&
      groupOf(board, q).liberties.length > 1
    )
      n++;
  return n;
})();

/**
 * 귀·변·가운데에서 빈 자리 아홉 곳(3×3)을 둘러싼 흑 돌(19줄 판).
 * 귀는 판 끝 두 쪽이 벽이라 6개, 변은 한 쪽이 벽이라 9개, 가운데는 12개가 든다
 */
export const AREA_WALLS = {
  corner: ["D1", "D2", "D3", "A4", "B4", "C4"],
  side: ["H1", "H2", "H3", "M1", "M2", "M3", "J4", "K4", "L4"],
  center: [
    "H9",
    "H10",
    "H11",
    "M9",
    "M10",
    "M11",
    "J8",
    "K8",
    "L8",
    "J12",
    "K12",
    "L12",
  ],
} as const;

/** 귀에 첫 수를 두는 세 자리(왼쪽 위 귀): 화점, 소목, 삼삼 */
export const CORNER_POINTS = { star: "D16", komoku: "C16", sansan: "C17" };

/** 굳힘·벌림 그림(오른쪽 위 귀): 소목 흑 돌, 굳힘 자리, 벌림 자리(소목에서 변을 따라 세 칸 건너) */
export const SHIMARI_POINTS = { stone: "R16", shimari: "P17", extend: "R12" };

/**
 * 정석 낱말 그림(왼쪽 위 귀). 수는 정석 자료(joseki.ts)의 수순에서 왔다.
 * 낮은 걸침: 화점 D16에 백 F17(가로 두 칸·세로 한 칸, 셋째 줄). 높은 걸침: 소목 C16에 백 E16(한 칸 건너 넷째 줄).
 * 붙임·젖힘: 흑 E17이 백 E16에 붙고 백 F17이 젖힘, D15는 흑 C16의 마늘모 자리. 끊는 자리: 흑 D17로 물러선 뒤 백 F16.
 * study-lessons.test.ts가 자리 관계를 엔진 좌표로 확인한다.
 */
export const JOSEKI_POINTS = {
  star: "D16",
  lowApproach: "F17",
  komoku: "C16",
  highApproach: "E16",
  attach: "E17",
  hane: "F17",
  diagonal: "D15",
  drawBack: "D17",
  cut: "F16",
} as const;

/** 삼삼 침입 기본 정석이 끝난 모양 */
export const JOSEKI_WALL = {
  black: ["D17", "D16", "C15", "C14", "C13"],
  white: ["C17", "C16", "B15", "B14"],
} as const;

/** 위 벽의 대각선 틈: 흑 D16·C15 사이 빈 자리 D15 */
export const JOSEKI_WALL_GAP = {
  between: ["D16", "C15"],
  gap: "D15",
} as const;

/** 수상전 그림(수상전 첫 문제): 백의 바깥 공배(정답), 공동 공배, 흑의 바깥 공배 */
export const RACE_LESSON_PUZZLE = puzzle("race-1", "race");
export const RACE_POINTS = (() => {
  const p = RACE_LESSON_PUZZLE;
  const { board } = puzzleState(p);
  const name = (at: number) => pointName(at, PUZZLE_SIZE);
  const white = groupOf(board, pointAt(p.target, PUZZLE_SIZE)).liberties;
  const black = groupOf(board, pointAt(p.mine, PUZZLE_SIZE)).liberties;
  const shared = black.filter((l) => white.includes(l));
  const blackOut = black.filter((l) => !white.includes(l));
  if (shared.length !== 1 || blackOut.length !== 1)
    throw new Error("수상전 그림: 공동 공배 하나와 흑 바깥 공배 하나여야 한다");
  return {
    whiteOut: p.solution,
    shared: name(shared[0] as number),
    blackOut: name(blackOut[0] as number),
  };
})();

/** 행마 그림(9줄 판): 한 칸 뛰기, 날일자, 눈목자, 호구와 그 입 자리 */
export const SHAPE_POINTS = {
  jump: ["C7", "C5"],
  knight: ["G7", "H5"],
  largeKnight: ["B3", "E2"],
  tiger: ["F2", "G3", "H2"],
  mouth: "G2",
} as const;

/*
 * 수상전 「유가무가·큰 눈」 단원 그림과 글: 문제 자료(race-eyes-1·5)에서 판을 만들고, 공배와 수는 race-eyes.ts 셈(`judgeByCount`)으로 센다.
 * 그 셈의 판단이 엔진 수상전 읽기와 같은지는 bench race-eyes.strength.ts가 본다
 */
type Race = Extract<BadukPuzzle, { kind: "race" }>;
const EYE_WORDS = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟"];
/** 「세 수」 */
const movesWord = (n: number) =>
  EYE_WORDS[n] ? `${EYE_WORDS[n]} 수` : `${n}수`;

const names = (ps: readonly number[]) =>
  ps.map((q) => pointName(q, PUZZLE_SIZE)).join("·");
const marksOf = (entries: readonly [readonly number[], string][]) =>
  Object.fromEntries(
    entries.flatMap(([ps, m]) => ps.map((q) => [pointName(q, PUZZLE_SIZE), m])),
  );

/** 단원 그림 판의 정답 셈과 개념을 뺀 셈 */
function eyesCount(p: Race, rules: CountRules = FULL_RULES) {
  return judgeByCount(puzzleState(p).board, raceProblem(p), rules);
}

/** 유가무가 그림(유가무가·큰 눈 1번): 흑에만 한 칸 눈 */
export const EYES_YUGA_PUZZLE = puzzle("race-eyes-1", "race");
export const EYES_YUGA = eyesCount(EYES_YUGA_PUZZLE);
export const EYES_YUGA_NAIVE = eyesCount(EYES_YUGA_PUZZLE, {
  ...FULL_RULES,
  yugamuga: false,
});
/** 큰 눈 그림(5번): 흑에 네모 네 칸 눈 */
export const EYES_BIG_PUZZLE = puzzle("race-eyes-5", "race");
export const EYES_BIG = eyesCount(EYES_BIG_PUZZLE);
export const EYES_BIG_NAIVE = eyesCount(EYES_BIG_PUZZLE, {
  ...FULL_RULES,
  bigEye: false,
});

/**
 * 공배 수만 주고 누가 먼저 따내는지 묻는 퀴즈. 답은 단원 셈(race-eyes.ts `raceCounts`)이 정하고,
 * study-lessons-eyes.test.ts가 그 개념만 뺀 셈은 다른 답을, 다른 개념만 뺀 셈은 같은 답을 내는지 본다
 */
export interface EyeCountQuiz {
  concept: RaceEyeConcept;
  toPlay: 1 | 2;
  /** 바깥 공배 수, 눈 칸 수(네 칸은 네모 모양) */
  black: { outside: number; eye: number };
  white: { outside: number; eye: number };
  shared: number;
}

export const EYE_COUNT_QUIZZES: readonly EyeCountQuiz[] = [
  {
    concept: "yugamuga",
    toPlay: 2,
    black: { outside: 0, eye: 1 },
    white: { outside: 2, eye: 0 },
    shared: 2,
  },
  {
    concept: "bigEye",
    toPlay: 2,
    black: { outside: 0, eye: 4 },
    white: { outside: 4, eye: 0 },
    shared: 0,
  },
  {
    concept: "yugamuga",
    toPlay: 1,
    black: { outside: 3, eye: 0 },
    white: { outside: 1, eye: 1 },
    shared: 2,
  },
  {
    concept: "bigEye",
    toPlay: 1,
    black: { outside: 5, eye: 0 },
    white: { outside: 1, eye: 4 },
    shared: 0,
  },
];

/** 퀴즈 판을 공배 나눔으로(자리 번호는 셈에 쓰이지 않아 차례로 붙인다) */
export function quizLiberties(q: EyeCountQuiz): RaceLiberties {
  let next = 0;
  const take = (n: number) => Array.from({ length: n }, () => next++);
  return {
    black: {
      outside: take(q.black.outside),
      eye: take(q.black.eye),
      filled: 0,
    },
    white: {
      outside: take(q.white.outside),
      eye: take(q.white.eye),
      filled: 0,
    },
    shared: take(q.shared),
  };
}

/** 퀴즈 답: `rules`로 세어 먼저 따내는 편 */
export function quizWinner(q: EyeCountQuiz, rules: CountRules): 1 | 2 {
  const c = raceCounts(quizLiberties(q), rules);
  if (!c) throw new Error("셀 수 없는 퀴즈");
  const mine = q.toPlay === 1 ? c.black : c.white;
  const theirs = q.toPlay === 1 ? c.white : c.black;
  return mine >= theirs ? q.toPlay : q.toPlay === 1 ? 2 : 1;
}

const QUIZ_OPTIONS = ["흑이 먼저 따낸다", "백이 먼저 따낸다"];

/** 「네모 모양 네 칸 눈과 바깥 공배 한 곳」·「바깥 공배 세 곳」 */
function sideWords(s: { outside: number; eye: number }): string {
  const parts: string[] = [];
  if (s.eye > 0)
    parts.push(
      s.eye === 4 ? "네모 모양 네 칸 눈" : `눈 ${EYE_WORDS[s.eye]} 칸`,
    );
  if (s.outside > 0) parts.push(`바깥 공배 ${EYE_WORDS[s.outside]} 곳`);
  if (parts.length === 0) throw new Error("퀴즈: 공배가 없는 무리");
  return parts.reduce((a, b) => `${wa(a)} ${b}`);
}

function eyeQuizStep(q: EyeCountQuiz): BadukLesson["steps"][number] {
  const eyeSide = q.black.eye > 0 ? "흑" : "백";
  const turn = q.toPlay === 1 ? "흑" : "백";
  const shared =
    q.shared > 0
      ? ` 두 무리의 공동 공배는 ${EYE_WORDS[q.shared]} 곳이에요.`
      : " 공동 공배는 없어요.";
  const c = raceCounts(quizLiberties(q), FULL_RULES);
  if (!c) throw new Error("셀 수 없는 퀴즈");
  const winner = quizWinner(q, FULL_RULES);
  const why =
    q.concept === "yugamuga"
      ? `공동 공배는 눈 있는 ${eyeSide} 수로만 세요.`
      : `네모 모양 네 칸 눈은 다섯 수예요.`;
  const lead = q.toPlay === winner ? "차례인" : `${turn} 차례여도`;
  return {
    kind: "quiz",
    question: `${eyeSide}에만 눈이 있어요. 흑 무리에는 ${sideWords(q.black)}, 백 무리에는 ${subj(sideWords(q.white))} 있어요.${shared} ${turn} 차례예요. 누가 먼저 따낼까요?`,
    options: QUIZ_OPTIONS,
    answer: winner === 1 ? 0 : 1,
    explain: `${why} 흑은 ${movesWord(c.black)}, 백은 ${ra(movesWord(c.white))} ${lead} ${subj(winner === 1 ? "흑" : "백")} 먼저 따내요.`,
  };
}

export const BADUK_STUDY_LESSONS: readonly BadukLesson[] = [
  {
    id: "lesson-ko-fight",
    title: "패로 버티기",
    summary: "바로 되따낼 수 없는 패를 팻감으로 버텨요.",
    steps: [
      {
        kind: "explain",
        title: "패를 따인 쪽",
        body: [
          "규칙 배우기에서 패를 따낸 바로 다음에는 상대가 되따낼 수 없다고 배웠어요. 다른 곳에 한 수 둔 뒤에야 되따낼 수 있었죠.",
          "이번에는 패를 두고 서로 버티는 법을 배워요. 먼저 패를 따인 쪽(흑)의 처지예요.",
          `그림은 백이 방금 ${KO.setup[0]}에 두어 ${KO.ko}의 흑 한 점을 따낸 모양이에요. 흑이 ×에 바로 두면 백 ${obj(KO.setup[0] as string)} 되따낼 것 같지만, 판 모양이 한 수 전으로 돌아가서 둘 수 없어요.`,
        ],
        scene: sceneOf(KO, { [KO.ko]: "×" }),
      },
      {
        kind: "explain",
        title: "팻감을 쓴다",
        body: [
          "그래서 흑은 먼저 다른 곳에 **팻감**을 둬요. 상대가 꼭 막아야 하는 수였죠.",
          `그림에서 흑이 A(${KO.solution})에 두면 백 두 점이 단수가 돼요. 백이 막지 않으면 흑이 다음 수에 두 점을 따내요.`,
          `상대의 수를 막아 지키는 것을 **받는다**고 해요. 백이 B(${KO.reply ?? ""})에 두면 두 점이 옆 백 돌과 이어져 활로가 늘어요. 이게 받은 거예요.`,
          `백이 받는 사이 판 모양이 달라졌어요. 이제 흑은 ×(${KO.ko})에 되따낼 수 있어요. 이번엔 백이 되따내려면 백이 팻감을 써야 해요.`,
        ],
        scene: sceneOf(KO, {
          [KO.ko]: "×",
          [KO.solution]: "A",
          [KO.reply ?? ""]: "B",
        }),
      },
      {
        kind: "explain",
        title: "받을까, 패를 이을까",
        body: [
          "이번엔 반대로, 내가 패를 따냈고 상대가 팻감을 쓴 때예요.",
          "패에서 따이고 되따이는 돌 하나를 **패에 걸린 돌**이라고 해요.",
          "상대가 패를 되따낸 뒤 내가 다시 되따내지 못한 채 패가 끝나는 것을 **패를 진다**고 해요. 패를 지면 패에 걸린 돌을 잃어요. 그때 둘레의 내 돌이 함께 단수가 되어 살릴 수 없으면 그 돌도 잃어요. 이 둘을 합친 돌을 **패를 지면 잃는 돌**이라고 할게요.",
          "상대가 팻감을 쓰면 둘 중 하나를 골라요.",
          "① **받기**: 팻감이 노리는 내 돌을 살려요. 그러면 상대가 패를 되따내고 패가 이어져요. 이번엔 내가 팻감을 써야 하고, 쓸 팻감이 없으면 패를 져요.",
          "② **패 잇기**: 상대가 되따낼 자리에 내 돌을 두어 막아요. 패는 끝나고, 팻감이 노린 내 돌은 잃어요.",
          "고르는 법: 팻감이 노리는 내 돌 수와 패를 지면 잃는 돌 수를 세요. 노리는 돌이 더 많으면 받고, 같거나 적으면 패를 이어요. 같을 때도 잇는 까닭은, 이어 두면 패가 끝나 더 잃을 일이 없어서예요.",
        ],
      },
      {
        kind: "explain",
        title: "패를 잇는 때",
        body: [
          `그림은 흑 ${subj(KO_CONNECT.setup[0] as string)} ×(${KO_CONNECT.ko})의 백 한 점을 따내 패가 됐고, 백이 ${KO_CONNECT_THREAT}에 팻감을 둔 모양이에요. △ 흑 ${COUNT[KO_CONNECT_THREATENED]} 점이 단수예요.`,
          `흑이 받으면 백이 ×에 되따내 패가 이어져요. 흑이 끝내 패를 지면 □ 흑 돌 ${COUNT[KO_CONNECT_LOST.length]} 점을 잃어요. 패에 걸린 한 점과, 백이 되따낼 때 함께 단수가 되어 달아날 곳이 없는 돌이에요.`,
          `노리는 돌(${COUNT[KO_CONNECT_THREATENED]} 점)이 패를 지면 잃는 돌(${COUNT[KO_CONNECT_LOST.length]} 점)보다 적어요. 그래서 흑은 ×에 이어 패를 끝내고, △ 돌은 내줘요.`,
        ],
        scene: sceneOf(KO_CONNECT, {
          [KO_CONNECT.target]: "△",
          [KO_CONNECT.ko]: "×",
          ...Object.fromEntries(KO_CONNECT_LOST.map((n) => [n, "□"])),
        }),
      },
      {
        kind: "quiz",
        question: "백이 방금 패를 따냈어요. 흑은 바로 되따낼 수 있나요?",
        scene: sceneOf(KO, { [KO.ko]: "×" }),
        options: [
          "없다. 먼저 다른 곳에 팻감을 둬야 한다",
          "있다. 따인 자리에 바로 두면 된다",
        ],
        answer: 0,
        explain:
          "바로 되따내면 판 모양이 한 수 전과 같아져서 둘 수 없어요. 팻감을 두고 상대가 받으면 판 모양이 달라져 되따낼 수 있어요.",
      },
      {
        kind: "quiz",
        question:
          "흑이 패를 따냈더니 백이 팻감을 두어 흑 두 점이 단수가 됐어요. 패를 지면 잃는 돌은 한 점이에요. 흑은?",
        options: [
          "두 점을 살려 받는다",
          "패를 이어 끝낸다",
          "받지 않고 다른 곳에 둔다",
        ],
        answer: 0,
        explain:
          "노리는 돌(두 점)이 패를 지면 잃는 돌(한 점)보다 많으니 받아요. 백이 패를 되따내면 이번엔 흑이 팻감을 쓸 차례예요.",
      },
      {
        kind: "quiz",
        question:
          "백이 팻감을 두어 흑 한 점이 단수가 됐어요. 패를 지면 흑 두 점을 잃어요. 흑은?",
        options: ["패를 이어 끝낸다", "한 점을 살려 받는다"],
        answer: 0,
        explain:
          "노리는 돌(한 점)이 패를 지면 잃는 돌(두 점)보다 적어요. 패를 이어 끝내고 한 점은 내줘요.",
      },
    ],
  },
  {
    id: "lesson-ladder",
    title: "긴 축과 축머리",
    summary: "단수를 이어 쳐 판 끝까지 모는 축과, 축을 깨는 돌을 배워요.",
    steps: [
      {
        kind: "explain",
        title: "축이란",
        body: [
          "지금까지 단수(활로가 하나 남은 상태)와 따내기를 배웠어요. 이번에는 단수를 쉬지 않고 이어 만들어 돌을 잡는 법을 배워요.",
          "상대 돌을 단수로 만드는 수를 두는 것을 **단수를 친다**고 해요.",
          "단수를 치면 상대는 남은 활로에 돌을 놓아 달아나요. 이것을 **뻗는다**고 했죠. 뻗은 뒤에도 활로가 둘뿐이면 또 단수를 칠 수 있어요.",
          "단수와 뻗기가 되풀이되면 돌이 계단처럼 비스듬히 끌려가다 판 끝이나 내 돌에 막혀 잡혀요. 이렇게 잡는 것을 **축**이라고 하고, 돌을 끌고 가는 것을 **몬다**고 해요.",
          "판 끝까지 길게 가는 축을 긴 축이라고 불러요. 그림의 점(·)이 △ 백 돌이 뻗어 가는 길이에요.",
        ],
        scene: sceneOf(LADDER, {
          ...dots(LADDER_LESSON_PATH),
          [LADDER.target]: "△",
        }),
      },
      {
        kind: "explain",
        title: "어느 쪽에서 단수를 칠까",
        body: [
          `△ 백 돌은 활로가 A(${LADDER.solution})와 B(${LADDER_WRONG}) 둘이에요. 단수는 둘 중 한 곳에 두어 쳐요.`,
          "단수를 치면 백은 남은 쪽으로 뻗어요. 그래서 백이 뻗을 자리를 먼저 봐요.",
          "뻗을 자리의 위·아래·왼쪽·오른쪽(△ 쪽은 빼고)에 흑 돌이 있으면, 뻗어도 활로가 둘뿐이라 축이 이어져요. 흑 돌이 없으면 뻗은 백은 활로가 셋이 되어 빠져나가요.",
          "그림에서는 A에 단수를 쳐야 해요. 백이 B로 뻗으면 B 바로 옆에 흑 돌이 있어요. B에 단수를 치면 백이 A로 뻗어 활로가 셋이 돼요.",
        ],
        scene: sceneOf(LADDER, {
          [LADDER.target]: "△",
          [LADDER.solution]: "A",
          [LADDER_WRONG]: "B",
        }),
      },
      {
        kind: "explain",
        title: "축머리",
        body: [
          "축이 가는 길 위나 바로 옆에 미리 놓인 상대 돌을 **축머리**라고 해요.",
          "백이 계단을 따라 뻗다가 축머리에 닿으면 그 돌과 이어져요. 이은 무리는 활로가 셋 이상이 되어 빠져나가요.",
          "빠져나가면 흑이 단수를 치며 놓은 돌들이 서로 떨어진 채 남아 오히려 크게 손해를 봐요.",
          `그림의 □(${BREAKER.breaker ?? ""})가 축머리예요. B(${BREAKER_WRONG})에서 단수를 치면 백은 점(·)을 따라 뻗다가 □와 이어져요.`,
        ],
        scene: sceneOf(BREAKER, {
          ...dots(BREAKER_WRONG_PATH),
          [BREAKER.target]: "△",
          [BREAKER.breaker ?? ""]: "□",
          [BREAKER_WRONG]: "B",
        }),
      },
      {
        kind: "explain",
        title: "축머리가 있으면",
        body: [
          "축을 치기 전에, 단수와 뻗기를 번갈아 둔다고 생각하며 백이 뻗어 갈 길을 판 끝까지 따라가 봐요. 두 쪽 단수를 하나씩 따라가요.",
          "① 길 위나 바로 옆에 백 돌이 있으면 그쪽으로는 몰지 않아요.",
          "② 다른 쪽 단수로 따라간 길에 백 돌이 없으면 그쪽에서 몰아요.",
          "③ 두 쪽 모두 백 돌이 있으면 축으로는 못 잡아요. **장문**(바로 단수 치지 않고 한 칸 떨어져 길을 막는 수)처럼 다른 수를 찾아요.",
          `그림에서는 A(${BREAKER.solution})에서 단수를 치면 백이 점(·)을 따라 뻗고, 길에 □가 없어 잡혀요.`,
        ],
        scene: sceneOf(BREAKER, {
          ...dots(BREAKER_RIGHT_PATH),
          [BREAKER.target]: "△",
          [BREAKER.breaker ?? ""]: "□",
          [BREAKER.solution]: "A",
        }),
      },
      {
        kind: "quiz",
        question:
          "축이 가는 길 바로 옆에 백 돌이 있어요. 그대로 몰면 어떻게 될까요?",
        options: [
          "백이 그 돌과 이어져 빠져나간다",
          "그래도 흑이 끝까지 잡는다",
        ],
        answer: 0,
        explain:
          "그 백 돌이 축머리예요. 뻗은 백이 축머리와 이어지면 활로가 늘어 단수를 칠 수 없어요.",
      },
    ],
  },
  {
    id: "lesson-fuseki",
    title: "포석: 귀, 변, 가운데",
    summary: "빈 판에서 첫 몇 수를 어디에 두는지 배워요.",
    steps: [
      {
        kind: "explain",
        title: "포석이란",
        body: [
          "지금까지는 돌을 잡고 살리는 싸움을 배웠어요. 이번에는 판이 비어 있을 때 첫 몇 수를 어디에 두는지 배워요.",
          "판 첫머리에 여기저기 돌을 벌여 놓아 자리를 잡는 것을 **포석**이라고 해요.",
          "포석은 가로세로 19줄인 큰 판으로 봐요. 9줄 판보다 넓어서 어디부터 두느냐가 더 크게 갈려요.",
        ],
        scene: { black: [], white: [], size: 19 },
      },
      {
        kind: "explain",
        title: "왜 귀부터일까",
        body: [
          "집은 돌로 벽을 쳐서 둘러싸야 생겨요. 판 끝도 벽 노릇을 해요.",
          `그림의 세 곳은 모두 빈 자리 아홉 곳을 둘러쌌어요. 귀는 판 끝이 두 쪽을 막아 주어 돌 ${AREA_WALLS.corner.length}개, 변은 한 쪽만 막아 주어 ${AREA_WALLS.side.length}개, 가운데는 ${AREA_WALLS.center.length}개가 들었어요.`,
          "모서리에 대각선으로 빈 곳이 있어도 막힌 거예요. 돌과 빈 자리는 위·아래·왼쪽·오른쪽으로만 이어져요.",
          "같은 집을 적은 돌로 지을 수 있는 곳부터 둬요. 그래서 **귀 → 변 → 가운데** 순서예요.",
        ],
        scene: {
          black: [
            ...AREA_WALLS.corner,
            ...AREA_WALLS.side,
            ...AREA_WALLS.center,
          ],
          white: [],
          size: 19,
        },
      },
      {
        kind: "explain",
        title: "귀의 세 자리",
        body: [
          "판에 점이 찍힌 아홉 곳을 **화점**이라고 해요. 줄은 판 맨 끝 줄을 첫째 줄로 세요.",
          "귀의 화점은 두 끝에서 모두 넷째 줄이고, 변의 화점은 변 한가운데의 넷째 줄이에요.",
          "귀에 첫 수를 두는 자리는 주로 셋이에요. 아래 글의 「바깥」은 판 가운데 쪽을 뜻해요.",
          "A는 귀의 화점이에요. 바깥으로 빨리 나가지만 귀 안쪽이 조금 비어요.",
          "B는 한쪽 끝에서 셋째, 다른 쪽 끝에서 넷째 줄인 **소목**이에요. 귀 집과 바깥을 고루 봐요.",
          "C는 두 끝에서 모두 셋째 줄인 **삼삼**이에요. 귀 집은 확실하지만 바깥으로는 느려요.",
        ],
        scene: {
          black: [],
          white: [],
          size: 19,
          marks: {
            [CORNER_POINTS.star]: "A",
            [CORNER_POINTS.komoku]: "B",
            [CORNER_POINTS.sansan]: "C",
          },
        },
      },
      {
        kind: "explain",
        title: "굳힘과 벌림",
        body: [
          "귀에 한 수 둔 뒤에는 두 가지를 해요.",
          "귀에 한 수 더 두어 상대가 들어오지 못하게 하는 것을 **굳힘**이라고 해요. 그림의 A예요.",
          "변을 따라 두 칸 이상 건너 두어 집 자리를 넓히는 것을 **벌림**이라고 해요. 그림의 B는 세 칸 건넜어요.",
          "빈 귀가 남아 있으면 굳힘이나 벌림보다 빈 귀에 먼저 둬요. 빈 귀가 없으면 굳힘이나 벌림을 해요.",
        ],
        scene: {
          black: [SHIMARI_POINTS.stone],
          white: [],
          size: 19,
          marks: {
            [SHIMARI_POINTS.shimari]: "A",
            [SHIMARI_POINTS.extend]: "B",
          },
        },
      },
      {
        kind: "explain",
        title: "따라 둘 포석",
        body: [
          "「포석 따라 두기」에서 대표 포석을 처음부터 둬 봐요. 내가 두는 편이 아닌 수는 저절로 둬요.",
          "흑으로 두는 다섯: 같은 쪽 두 귀의 화점에 두는 **이연성**, 그 사이 변의 화점까지 세 곳에 두는 **삼연성**, 대각선으로 마주 보는 두 귀의 화점에 두는 포석, 소목에 두고 굳히는 포석, 네 귀가 다 찬 뒤 상대 귀에 다가가는 포석이에요.",
          "백으로 두는 하나: 흑이 귀를 차지해도 백이 남은 빈 귀부터 차지하는 포석이에요.",
        ],
      },
      {
        kind: "quiz",
        question: "빈 귀가 남아 있어요. 다음 수는 어디가 좋을까요?",
        options: ["빈 귀", "가운데", "내 돌 바로 옆"],
        answer: 0,
        explain:
          "귀는 판 끝이 두 쪽을 막아 주어 적은 돌로 집을 지어요. 빈 귀가 있으면 먼저 차지해요.",
      },
    ],
  },
  {
    id: "lesson-endgame",
    title: "끝내기 기초",
    summary: "집의 경계가 거의 다 정해졌을 때 남은 곳을 어디부터 둘지 배워요.",
    steps: [
      {
        kind: "explain",
        title: "끝내기란",
        body: [
          "규칙 배우기에서 판이 끝나면 내 돌 수와 내 집 수를 세어 이긴 쪽을 정한다고 배웠어요. 이번에는 판이 끝나 갈 즈음 남은 자리를 어디부터 둘지 배워요.",
          "판이 끝나 갈 즈음에는 흑 돌과 백 돌이 맞닿아 집의 경계가 거의 다 정해지고, 몇 곳만 비어 있어요. 이 남은 곳을 마무리하는 수를 **끝내기**라고 해요.",
          "그림은 왼쪽이 흑 집, 오른쪽이 백 집이에요. 끝내기가 A와 B 두 곳 남았어요. 지금은 흑 차례예요.",
        ],
        scene: sceneOf(ENDGAME_SIZE_PUZZLE, endgameMarks(ENDGAME_SIZE_PUZZLE)),
      },
      {
        kind: "explain",
        title: "점수를 다시 세기",
        body: [
          "판 위 내 돌 수와 내 집 수를 더해 세니, 내 돌 하나도 내 집 한 칸도 모두 1점이에요.",
          "흑 점수에서 백 점수를 뺀 값을 **점수 차**라고 할게요. 흑은 점수 차를 크게, 백은 작게 만들려고 해요.",
          "끝내기 한 곳을 누가 먼저 두느냐에 따라 점수 차가 달라져요. 그 달라지는 만큼을 세어 그곳이 **몇 점짜리**인지 말해요.",
        ],
      },
      {
        kind: "explain",
        title: "몇 점짜리일까",
        body: [
          "세는 법이에요. 그곳에 아무도 두지 않고 판이 끝났다고 치고, 그때와 견줘요. ① 흑이 먼저 두면 점수 차가 몇 점 느는지 세요. ② 백이 먼저 두면 점수 차가 몇 점 줄어드는지 세요. ③ 두 수를 더하면 몇 점짜리인지 나와요.",
          `B(${SIZE_STORY.B.move})는 흑 돌과도 백 돌과도 닿아 있어 누구 집도 아니에요. 흑이 먼저 두면 그 흑 돌만큼 ${gainText(SIZE_STORY.B.black)}. 점수 차가 ${SIZE_STORY.B.up}점 늘어요.`,
          `백이 먼저 두면 그 백 돌만큼 ${gainText(SIZE_STORY.B.white)}. 점수 차가 ${SIZE_STORY.B.down}점 줄어요.`,
          `${SIZE_STORY.B.up} + ${SIZE_STORY.B.down} = ${SIZE_STORY.B.size}, 그래서 B는 ${SIZE_STORY.B.size}점짜리예요.`,
        ],
        scene: sceneOf(ENDGAME_SIZE_PUZZLE, { [SIZE_STORY.B.move]: "B" }),
      },
      {
        kind: "explain",
        title: "큰 곳부터",
        body: [
          `A(${SIZE_STORY.A.move}) 옆의 백 한 점은 단수예요. 흑이 먼저 A에 두면 그 한 점을 따내요. A의 흑 돌 1점과 따낸 자리의 흑 집 1점이 생기고 백은 따인 돌 1점을 잃어서, ${gainText(SIZE_STORY.A.black)}. 점수 차가 ${SIZE_STORY.A.up}점 늘어요.`,
          `백이 먼저 A에 두면 그 한 점을 이어 살려요. A의 백 돌만큼 ${gainText(SIZE_STORY.A.white)}. 점수 차가 ${SIZE_STORY.A.down}점 줄어요.`,
          `${SIZE_STORY.A.up} + ${SIZE_STORY.A.down} = ${SIZE_STORY.A.size}, 그래서 A는 ${SIZE_STORY.A.size}점짜리예요.`,
          `흑이 A부터 두면 백이 B에 두어 점수 차는 ${SIZE_STORY.A.up} − ${SIZE_STORY.B.down} = ${ORDER_GAIN.bigFirst}점 늘어요. B부터 두면 백이 A에 두어 ${SIZE_STORY.B.up} − ${SIZE_STORY.A.down} = ${ORDER_GAIN.smallFirst}점이에요. 큰 A부터 두는 편이 ${ORDER_GAIN.bigFirst - ORDER_GAIN.smallFirst}점 나아요.`,
        ],
        scene: sceneOf(ENDGAME_SIZE_PUZZLE, endgameMarks(ENDGAME_SIZE_PUZZLE)),
      },
      {
        kind: "explain",
        title: "선수와 후수",
        body: [
          "끝내기를 두면 보통 차례가 상대에게 넘어가요. 상대의 수를 막아 내 돌을 지키는 것을 **받는다**고 해요. 상대가 꼭 받아야 하는 수라면, 상대가 받은 뒤 다시 내 차례가 와요.",
          "이렇게 두고 나서도 다시 내 차례가 오는 끝내기를 **선수**라고 해요. 상대가 받지 않아도 되어 차례가 넘어가는 끝내기는 **후수**라고 해요.",
          "상대 돌을 단수로 만드는 수가 대표적인 선수예요. 받지 않으면 따이니 상대가 받아요. 먼저 흑이 두는 선수를 보고, 백이 두는 선수는 뒤에서 봐요.",
          `그림에서 ${SENTE_LABEL}에 두면 백 ${COUNT[SENTE_THREATENED]} 점이 단수가 되고, 백은 ${SENTE_REPLY}에 이어 받아요. 그래서 선수예요. ${GOTE_LABEL}${GOTE_CAPTURE > 0 ? `에 두면 단수인 백 ${COUNT[GOTE_CAPTURE]} 점을 따내지만, 그 뒤로 백이 꼭 받아야 할 수가 없어 후수예요.` : "에 두어도 잡힐 위험이 생기는 백 돌이 없어, 백이 받지 않아도 돼요. 그래서 후수예요."}`,
        ],
        scene: sceneOf(SENTE, endgameMarks(SENTE)),
      },
      {
        kind: "explain",
        title: "단수가 아니어도 선수인 수",
        body: [
          `새 그림에서 백 ${CUT_SENTE.cut.join("·")} 두 점은 A(${CUT_SENTE.move})나 B(${CUT_SENTE.chase})로 위쪽 백 돌과 이을 수 있어요. 흑이 A에 두면 이을 자리가 B 하나만 남아요. 아직 단수는 아니에요.`,
          `그래도 백이 받지 않으면 흑이 B에 두어 두 점을 단수로 만들어요. 백이 C(${CUT_SENTE.run})에 두어 달아나도 흑이 D(${CUT_SENTE.take})에 두면 세 점이 모두 따여요.`,
          "그래서 백은 받아야 해요. B에 두어 두 점을 이으면 다시 흑 차례가 와요. 이렇게 단수가 아니어도, 받지 않으면 돌이 잡히는 수는 선수예요.",
          // 끝내기 문제 모두에서 이런 수를 찾아 없음을 본다(endgame-cut.test.ts)
          "끝내기 문제에 나오는 선수는 모두 상대 돌을 단수로 만드는 수예요.",
        ],
        scene: {
          black: CUT_SENTE.black,
          white: CUT_SENTE.white,
          marks: {
            [CUT_SENTE.move]: "A",
            [CUT_SENTE.chase]: "B",
            [CUT_SENTE.run]: "C",
            [CUT_SENTE.take]: "D",
          },
        },
      },
      {
        kind: "explain",
        title: "상대의 선수 자리",
        body: [
          "선수는 백에게도 있어요. 백이 두면 흑이 꼭 받아야 하는 곳이 백의 선수 자리예요.",
          `새 그림에는 끝내기가 ${REVERSE_STORY.labels.join("·")} 세 곳 남았고, 흑 차례예요.`,
          `백이 ${REVERSE_STORY.label}(${REVERSE_STORY.move})에 두면 흑 ${COUNT[REVERSE_STORY.white.stones]} 점이 단수가 되고, 흑은 ${REVERSE_STORY.white.reply}에 이어 받아야 해요. 흑이 먼저 ${REVERSE_STORY.label}에 두어도 잡힐 위험이 생기는 백 돌이 없어, 백이 받지 않아도 돼요. 그래서 흑에게는 후수예요.`,
          "이렇게 상대의 선수 자리를 내가 먼저 막는 후수 끝내기를 **역끝내기**라고 해요.",
          `${topic(REVERSE_STORY.label)} 몇 점짜리인지 세 봐요. 흑이 먼저 두면 흑 돌만큼 점수 차가 1점 늘고, 백이 먼저 두면 백 돌만큼 1점 줄어요. 흑이 ${REVERSE_STORY.white.reply}에 이어 받아도 흑 집 한 칸이 흑 돌로 바뀔 뿐이라 흑 점수는 그대로예요. 1 + 1 = ${REVERSE_SIZE}, ${REVERSE_STORY.others.join("·")}도 세어 보면 세 곳 모두 ${REVERSE_SIZE}점짜리예요.`,
          `흑이 ${REVERSE_STORY.others.join("·")} 가운데 한 곳부터 두면, 백이 ${REVERSE_STORY.label}에 선수로 둬요. 흑이 ${REVERSE_STORY.white.reply}에 받으면 다시 백 차례라 백이 남은 한 곳도 가져가요. 흑은 한 곳만 가져요.`,
          `${REVERSE_STORY.label}부터 막으면 백이 ${lineNames(ENDGAME_REVERSE_PUZZLE, REVERSE_STORY.line).white}에 두고 흑이 ${lineNames(ENDGAME_REVERSE_PUZZLE, REVERSE_STORY.line).black}에 둬서, 흑이 두 곳을 가져요.`,
        ],
        scene: sceneOf(
          ENDGAME_REVERSE_PUZZLE,
          endgameMarks(ENDGAME_REVERSE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "누가 두어도 선수인 곳",
        body: [
          `그림의 ${topic(`${DOUBLE_STORY.label}(${DOUBLE_STORY.move})`)} 흑이 두면 백 ${COUNT[DOUBLE_STORY.black.stones]} 점이, 백이 두면 흑 ${COUNT[DOUBLE_STORY.white.stones]} 점이 단수가 돼요. 누가 두어도 상대가 꼭 받아야 하는 이런 곳을 **양선수**라고 해요.`,
          `흑이 먼저 두면 백이 ${DOUBLE_STORY.black.reply}에 이어 받고, 다시 흑 차례라 ${lineNames(ENDGAME_DOUBLE_PUZZLE, DOUBLE_STORY.line).black}도 흑이 둬요. 흑이 세 곳 가운데 두 곳을 가져요.`,
          `흑이 다른 곳부터 두면 백이 ${DOUBLE_STORY.label}에 선수로 둬요. 흑이 ${DOUBLE_STORY.white.reply}에 받으면 다시 백 차례라 백이 남은 한 곳도 가져가요. 그래서 양선수는 가장 먼저 둬요.`,
        ],
        scene: sceneOf(
          ENDGAME_DOUBLE_PUZZLE,
          endgameMarks(ENDGAME_DOUBLE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "주인이 바뀌는 자리 세기",
        body: [
          `앞의 역끝내기 그림은 세 곳 크기가 같았어요. 이번 그림에는 크기가 다른 곳이 있어요. 끝내기가 ${SPOT_LABELS.slice(0, 3).join("·")} 세 곳 남았고, 흑 차례예요.`,
          "내 돌이 놓였거나 내 집인 자리는 내 것이에요. 한 자리의 주인이 백에서 흑으로 바뀌면 흑이 1점 늘고 백이 1점 줄어, 점수 차가 2점 달라져요. 이 그림에서는 누가 먼저 두느냐에 따라 주인이 바뀌는 자리를 세고 두 배를 하면 그곳의 크기예요.",
          ...[CMP_SIZES.big, CMP_SIZES.small].map(
            (s) =>
              `${topic(s.name)} 흑이 먼저 두면 ${s.stake}. ${s.turned} ${COUNT[s.count]} 자리가 모두 흑 것이 되고, 백이 먼저 두면 모두 백 것이 돼요. ${s.count} × 2 = ${s.count * 2}점짜리예요.`,
          ),
          `${topic(CMP_SIZES.rev.name)} 백이 먼저 두면 흑이 ${CMP.reply}에 이어 받아요. 이어도 ${topic(CMP.reply)} 그대로 흑 것이라, 주인이 바뀌는 자리는 ${CMP_SIZES.rev.turned} 하나예요. ${CMP_SIZES.rev.count} × 2 = ${CMP_SIZES.rev.count * 2}점짜리예요.`,
        ],
        scene: sceneOf(
          ENDGAME_COMPARE_PUZZLE,
          endgameMarks(ENDGAME_COMPARE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "단수여도 백의 선수가 아닌 곳",
        body: [
          `같은 그림에서 ${topic(CMP.rev.label)} 백의 선수 자리예요. 백이 두면 흑 ${COUNT[CMP.stones]} 점이 단수가 되고, 흑이 ${CMP.reply}에 이으면 백이 ${CMP.rev.label}에 더 둘 것이 없어 다시 백 차례예요. 흑이 먼저 막으면 역끝내기예요.`,
          ...CMP_FALSE_SENTE,
          // 다른 묶음에는 받은 뒤에도 그곳에 2점이 남는 백의 선수가 있어, 규칙으로 넓히지 않고 이 그림만 말한다
          `그래서 단수가 되는지만 보지 말고 그다음까지 봐요. 이 그림에서 백이 두면 흑이 꼭 받아야 하는 곳은 ${CMP.rev.label} 하나예요.`,
        ],
        scene: sceneOf(
          ENDGAME_COMPARE_PUZZLE,
          endgameMarks(ENDGAME_COMPARE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "역끝내기냐 큰 후수냐",
        body: [
          `같은 그림에서 어디부터 둘지 정해 봐요. ${topic(CMP.rev.label)} ${CMP.rev.size}점짜리 백의 선수 자리이고, ${topic(CMP_GOTES)} ${CMP.big.size}점짜리 후수예요. ${topic(CMP_GOTES)} 크기가 같아 어느 쪽을 큰 후수로 봐도 셈은 같아요. 여기서는 ${obj(CMP.big.label)} 큰 후수로 볼게요.`,
          `${CMP.rev.label}부터 막으면 그 뒤 백이 ${CMP_GOTES} 가운데 ${CMP.big.label}에 먼저 두고, ${CMP.small.label}에는 흑이 먼저 둬요.`,
          `${CMP.big.label}부터 두면 그 뒤 ${[CMP.rev.label, CMP.small.label].sort().join("·")}에 모두 백이 먼저 둬요. 백이 ${CMP.rev.label}에 두면 흑이 ${CMP.reply}에 받아야 해서, 차례가 다시 백에게 가거든요. 흑은 ${CMP.big.label}에 먼저 두는 대신 ${wa(CMP.rev.label)} 남은 ${obj(CMP.small.label)} 백에게 내줘요.`,
          `끝내기 한 곳은 흑이 먼저 두느냐 백이 먼저 두느냐에 따라 점수 차가 그곳 크기만큼 달라져요. ${CMP.rev.label}부터 두면 흑이 ${[CMP.rev.label, CMP.small.label].sort().join("·")}에 먼저 두고, ${CMP.big.label}부터 두면 흑이 ${CMP.big.label}에만 먼저 둬요. 그래서 ${CMP.rev.size} + ${CMP.small.size} = ${CMP_SUM}점과 ${CMP.big.size}점을 견줘요.`,
          `이 판은 ${CMP.revWins ? `${CMP_SUM}점이 ${CMP.big.size}점보다 커서 ${CMP.rev.label}부터 막아요` : `${CMP.big.size}점이 ${CMP_SUM}점보다 커서 ${CMP.big.label}부터 둬요`}. 반대로 두면 흑이 ${CMP.gap}점 손해예요.`,
        ],
        scene: sceneOf(
          ENDGAME_COMPARE_PUZZLE,
          endgameMarks(ENDGAME_COMPARE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "백의 선수 자리를 후수로 세면",
        body: [
          `같은 그림을 다시 봐요. ${topic(CMP.rev.label)} 백의 선수 자리로 ${CMP.rev.size}점짜리, ${topic(CMP_GOTES)} ${CMP.big.size}점짜리 후수예요. 후수 둘의 크기가 같아요.`,
          `${obj(CMP.rev.label)} 그냥 ${CMP.rev.size}점짜리 후수로 치고 세면, ${CMP_ALL} 어느 곳부터 두어도 흑이 먼저 두는 곳의 크기 합이 ${CMP_NAIVE_SUM}점으로 같아요. 어느 곳부터 둬도 괜찮다고 잘못 보게 되죠.`,
          `백의 선수 자리로 제대로 세면, ${CMP.rev.label}부터 막을 때 흑이 먼저 두는 곳은 ${ro(CMP_REV_SIDE)} ${CMP_SUM}점이고 ${CMP.big.label}부터 두면 ${ro(CMP.big.label)} ${CMP.big.size}점이에요. 그래서 ${CMP.rev.label}부터 막아야 흑이 ${CMP.gap}점 이득이에요.`,
          "후수 둘의 크기가 같을 때 백의 선수 자리를 후수로 잘못 세면 이 차이가 보이지 않아요. 그래서 곳마다 선수인지부터 봐야 해요.",
        ],
        scene: sceneOf(
          ENDGAME_COMPARE_PUZZLE,
          endgameMarks(ENDGAME_COMPARE_PUZZLE),
        ),
      },
      {
        kind: "explain",
        title: "곳이 넷이면",
        body: [
          `새 그림이에요. 끝내기가 ${FOUR_NOTE.spots.map((s) => s.label).join("·")} 네 곳 남았고 흑 차례예요. ${copula(FOUR_NOTE.spots.map(spotWords).join(", "))}. 흑의 선수는 없어요.`,
          "끝내기 한 곳은 누가 먼저 두느냐에 따라 점수 차가 그곳 크기만큼 달라져요. 모든 곳의 크기를 더한 값은 정해져 있어서, 흑이 먼저 두는 곳이 크면 그만큼 백이 먼저 두는 곳은 작아요. 그래서 두는 순서마다 흑이 먼저 두는 곳의 크기만 더해 견줘요.",
          `${FOUR_NOTE.rev}부터 막으면 ${afterText(FOUR_NOTE.revFirst)} 흑이 먼저 두는 곳은 ${ro(FOUR_NOTE.revFirst.black.join("·"))} ${FOUR_NOTE.revFirst.blackSum}점이에요.`,
          `${FOUR_NOTE.best}부터 두면 ${afterText(FOUR_NOTE.bestFirst)} 흑이 먼저 두는 곳은 ${ro(FOUR_NOTE.bestFirst.black.join("·"))} ${FOUR_NOTE.bestFirst.blackSum}점이에요.`,
          `${FOUR_NOTE.bestFirst.blackSum}점이 ${FOUR_NOTE.revFirst.blackSum}점보다 커서 ${FOUR_NOTE.best}부터 둬요. ${FOUR_NOTE.rev}부터 막을 때보다 흑이 ${FOUR_NOTE.gap}점 이득이에요.`,
          "곳이 넷이면 견주는 것이 세 곳일 때와 달라요. 백의 선수 자리부터 막으면 흑은 그 자리와 둘째로 큰 후수에 먼저 두고, 가장 큰 후수부터 두면 흑은 가장 큰 후수와 셋째로 큰 후수에 먼저 둬요.",
          `${obj(FOUR_NOTE.rev)} 백의 선수 자리가 아니라 그냥 ${FOUR_REV_SIZE}점짜리 후수로 쳐도, 가장 큰 ${FOUR_NOTE.naive}부터 두니 첫 수는 같아요. 끝내기가 네 곳 남은 판에서는 이렇게 백의 선수 자리를 후수처럼 세도 첫 수가 바뀌지 않는 경우가 많아요. 하지만 후수처럼 세면 첫 수가 하나로 정해지지 않는 판도 있으니, 두 합을 견줘서 정해요.`,
        ],
        scene: sceneOf(FOUR_NOTE_BOARD, endgameMarks(FOUR_NOTE_BOARD)),
      },
      {
        kind: "explain",
        title: "선수를 두고 받으면",
        body: [
          `새 그림이에요. ${subj(`${SENTE_NOTE.sente.label}(${SENTE_NOTE.sente.move})`)} 흑의 선수예요. 흑이 ${SENTE_NOTE.sente.label}에 두면 백 ${COUNT[SENTE_NOTE.sente.stones]} 점이 단수가 되어 백이 ${SENTE_NOTE.sente.reply}에 이어 받고, 다시 흑 차례예요.`,
          `그러면 ${SENTE_NOTE.labels.filter((l) => l !== SENTE_NOTE.sente.label).join("·")} 세 곳이 남아요. 곳이 셋 남았으니 「역끝내기냐 큰 후수냐」에서 본 셈을 다시 해요.`,
          `${topic(`${SENTE_NOTE.rev.label}(${SENTE_NOTE.rev.move})`)} 백의 선수 자리로 ${SENTE_NOTE.rev.size}점짜리, ${topic(`${SENTE_NOTE.big.label}(${SENTE_NOTE.big.move})`)} ${SENTE_NOTE.big.size}점짜리 후수, ${topic(`${SENTE_NOTE.small.label}(${SENTE_NOTE.small.move})`)} ${SENTE_NOTE.small.size}점짜리 후수예요.`,
          `${wa(SENTE_NOTE.rev.label)} ${obj(SENTE_NOTE.small.label)} 더한 ${SENTE_NOTE.rev.size + SENTE_NOTE.small.size}점이 ${SENTE_NOTE.big.size}점보다 ${SENTE_NOTE.best === SENTE_NOTE.rev.label ? `커서, ${obj(SENTE_NOTE.sente.label)} 두고 백이 받은 뒤에는 ${SENTE_NOTE.rev.label}부터 막아요. ${SENTE_NOTE.big.label}부터 둘 때보다` : `작아서, ${obj(SENTE_NOTE.sente.label)} 두고 백이 받은 뒤에는 ${SENTE_NOTE.big.label}부터 둬요. ${SENTE_NOTE.rev.label}부터 막을 때보다`} 흑이 ${SENTE_NOTE.gap}점 이득이에요.`,
        ],
        scene: sceneOf(SENTE_NOTE_BOARD, endgameMarks(SENTE_NOTE_BOARD)),
      },
      {
        kind: "explain",
        title: "어디부터 둘까",
        body: [
          "끝내기가 여러 곳 남으면 이 순서로 골라요.",
          "① 양선수가 있으면 양선수부터 둬요. 양선수는 상대에게도 선수라, 미루면 상대가 먼저 선수로 가져갈 수 있어요.",
          "② 내 선수가 있으면 선수부터 둬요. 선수가 여럿이면 그 가운데 큰 곳부터예요.",
          "③ 상대의 선수 자리가 있으면, 그 크기에 남은 작은 후수 크기를 더해 가장 큰 후수와 견줘요. 더한 쪽이 크면 상대의 선수 자리를 먼저 막는 역끝내기부터, 큰 후수가 크면 큰 후수부터 둬요. 같으면 어느 쪽부터 둬도 괜찮아요. 후수 둘이 크기가 같으면 아무 쪽이나 큰 후수로 봐요. 이 셈은 끝내기가 세 곳 남은 판에서 써요. 네 곳 남은 판에서 선수를 두고 상대가 받으면 세 곳이 남으니 그때 써요. 내 선수 없이 네 곳이 남았으면 상대의 선수 자리 크기에 둘째로 큰 후수를 더한 것과, 가장 큰 후수에 셋째로 큰 후수를 더한 것을 견줘요. 앞쪽이 크면 상대의 선수 자리부터 막고, 뒤쪽이 크면 가장 큰 후수부터 둬요. 같으면 어느 쪽부터 둬도 괜찮아요.",
          "④ 그 밖에는 후수 가운데 큰 곳부터 둬요.",
          "⑤ ①~④로 정해지지 않고 크기가 같으면 어느 곳부터 둬도 괜찮아요.",
          `그림은 「선수와 후수」에서 본 판이에요. 세면 ${topic(SENTE_LABEL)} ${SENTE_SIZES[0]}점짜리, ${topic(GOTE_LABEL)} ${SENTE_SIZES[1]}점짜리예요. ${subj(SENTE_LABEL)} 크지 않아도 흑의 선수라 ②대로 먼저 둬요. 백이 받으면 다시 흑 차례라 ${GOTE_LABEL}도 흑이 둬요.`,
        ],
        scene: sceneOf(SENTE, endgameMarks(SENTE)),
      },
      {
        kind: "quiz",
        question: `한 곳에 흑이 먼저 두면 점수 차가 ${SIZE_STORY.B.up}점 늘고, 백이 먼저 두면 ${SIZE_STORY.B.down}점 줄어요. 몇 점짜리일까요?`,
        options: [
          `${SIZE_STORY.B.size}점짜리`,
          `${SIZE_STORY.B.up}점짜리`,
          "0점짜리",
        ],
        // 큰 점수부터 차례로 둔 보기라 화면에서 차례를 깨지 않는다
        ordered: true,
        answer: 0,
        explain: `흑이 먼저 둘 때 느는 ${SIZE_STORY.B.up}점과 백이 먼저 둘 때 줄어드는 ${SIZE_STORY.B.down}점을 더해 ${SIZE_STORY.B.size}점짜리예요.`,
      },
      {
        kind: "quiz",
        question: `흑 차례예요. 흑의 선수 ${SENTE_SIZES[0]}점짜리와 후수 ${SENTE_SIZES[1]}점짜리가 남았어요. 어디부터 둘까요?`,
        options: [
          `선수 ${SENTE_SIZES[0]}점짜리`,
          `후수 ${SENTE_SIZES[1]}점짜리`,
        ],
        answer: 0,
        explain:
          "선수를 두면 상대가 받아야 해서 다시 내 차례예요. 그다음 후수도 내가 둬요.",
      },
      {
        kind: "quiz",
        question: `흑 차례예요. ${REVERSE_SIZE}점짜리 끝내기가 세 곳 남았어요. 그 가운데 한 곳은 흑이 두면 후수지만, 백이 두면 흑이 꼭 받아야 하는 곳이에요. 나머지 두 곳은 누가 두어도 받지 않아도 돼요. 어디부터 둘까요?`,
        options: [
          "백이 두면 흑이 꼭 받아야 하는 곳",
          "누가 두어도 받지 않아도 되는 곳",
        ],
        answer: 0,
        explain:
          "다른 곳부터 두면 백이 그곳에 선수로 두고, 내가 받은 뒤 다시 백 차례라 남은 곳까지 가져가요. 그곳을 먼저 막는 역끝내기를 두면 세 곳 가운데 두 곳을 내가 가져요.",
      },
      {
        kind: "quiz",
        question: `흑 차례예요. 백의 선수 자리 ${CMP.rev.size}점짜리와 후수 ${CMP.big.size}점짜리·${CMP.small.size}점짜리가 남았어요. 어디부터 둘까요?`,
        options: [
          `백의 선수 자리 ${CMP.rev.size}점짜리`,
          `후수 ${CMP.big.size}점짜리`,
        ],
        answer: CMP.revWins ? 0 : 1,
        explain: CMP.revWins
          ? `큰 후수에 먼저 두면, 그 대신 백의 선수 자리와 남은 ${CMP.small.size}점짜리 후수에 백이 먼저 둬서 흑은 ${CMP.big.size}점이에요. 백의 선수 자리부터 막으면 흑은 ${CMP.rev.size} + ${CMP.small.size} = ${CMP_SUM}점이라 더 커요.`
          : `큰 후수에 먼저 두면, 그 대신 백의 선수 자리와 남은 ${CMP.small.size}점짜리 후수에 백이 먼저 둬서 흑은 ${CMP.big.size}점이에요. 백의 선수 자리부터 막으면 흑은 ${CMP.rev.size} + ${CMP.small.size} = ${CMP_SUM}점이라 더 작아요.`,
      },
      {
        kind: "quiz",
        question:
          "흑이 두어도, 백이 두어도 상대가 꼭 받아야 하는 곳을 뭐라고 할까요?",
        options: ["양선수", "역끝내기", "후수"],
        answer: 0,
        explain:
          "흑이 두어도 백이 두어도 선수라 양선수예요. 먼저 두는 쪽이 선수로 가져가니 가장 먼저 둬요.",
      },
    ],
  },
  {
    id: "lesson-joseki",
    title: "정석: 귀에서 주고받기",
    summary:
      "상대가 내 귀에 다가올 때 서로 두는 정해진 수순과, 그 설명에 나오는 돌 모양 이름을 배워요.",
    steps: [
      {
        kind: "explain",
        title: "정석이란",
        body: [
          "포석에서 빈 귀부터 차지한다고 배웠어요. 이번에는 내가 차지한 귀에 상대가 다가올 때, 두 사람이 어떻게 주고받는지 배워요.",
          "귀에서 흑과 백이 서로 알맞게 두어, 어느 쪽도 크게 손해 보지 않게 나누는 정해진 수순을 **정석**이라고 해요.",
          "정석 설명에는 돌 모양을 부르는 이름이 자주 나와요. 이 단원에서 그 이름을 먼저 익혀요. 그림은 모두 19줄 판의 왼쪽 위 귀예요.",
        ],
        scene: { black: [JOSEKI_POINTS.star], white: [], size: 19 },
      },
      {
        kind: "explain",
        title: "걸침과 날일자",
        body: [
          "상대 돌이 있는 귀에 다가가, 상대가 귀를 혼자 차지하지 못하게 두는 수를 **걸침**이라고 해요. 그림의 백이 흑 화점에 걸쳤어요.",
          `백 ${topic(JOSEKI_POINTS.lowApproach)} 흑 ${JOSEKI_POINTS.star}에서 가로로 두 칸, 세로로 한 칸 떨어졌어요. 이렇게 떨어진 자리를 **날일자**라고 해요.`,
          `가까운 판 끝에서 셋째 줄에 두는 걸침을 **낮은 걸침**, 넷째 줄에 두는 걸침을 **높은 걸침**이라고 해요. 백 ${topic(JOSEKI_POINTS.lowApproach)} 셋째 줄이라 낮은 걸침이에요.`,
        ],
        scene: {
          black: [JOSEKI_POINTS.star],
          white: [JOSEKI_POINTS.lowApproach],
          size: 19,
        },
      },
      {
        kind: "explain",
        title: "한 칸 뛰기",
        body: [
          "같은 줄에서 한 칸을 비우고 곧게 두는 것을 **한 칸 뛴다**고 해요.",
          `그림은 흑 소목 ${JOSEKI_POINTS.komoku}에 백이 ${JOSEKI_POINTS.highApproach}에 걸친 모양이에요. 흑 돌에서 한 칸 뛴 넷째 줄이라 한 칸 높은 걸침이라고 불러요.`,
        ],
        scene: {
          black: [JOSEKI_POINTS.komoku],
          white: [JOSEKI_POINTS.highApproach],
          size: 19,
        },
      },
      {
        kind: "explain",
        title: "붙임, 젖힘, 마늘모",
        body: [
          `상대 돌의 위·아래·왼쪽·오른쪽 바로 옆에 맞닿게 두는 것을 **붙인다**고 해요. 흑 ${subj(JOSEKI_POINTS.attach)} 백 ${JOSEKI_POINTS.highApproach}에 붙였어요.`,
          `맞붙은 상대 돌이 나아갈 앞을 내 돌의 대각선 자리에서 막는 것을 **젖힌다**고 해요. 백 ${subj(JOSEKI_POINTS.hane)} 흑 ${JOSEKI_POINTS.attach}의 오른쪽을 막아 젖혔어요. 젖힌 뒤 바로 옆에서 한 번 더 젖히는 것을 **양 젖힘**이라고 해요.`,
          `내 돌에서 대각선으로 바로 옆 자리에 두는 것을 **마늘모**라고 해요. 그림의 A가 흑 ${JOSEKI_POINTS.komoku}의 마늘모 자리 가운데 하나예요.`,
        ],
        scene: {
          black: [JOSEKI_POINTS.komoku, JOSEKI_POINTS.attach],
          white: [JOSEKI_POINTS.highApproach, JOSEKI_POINTS.hane],
          size: 19,
          marks: { [JOSEKI_POINTS.diagonal]: "A" },
        },
      },
      {
        kind: "explain",
        title: "끊는 자리, 서기, 기기",
        body: [
          "대각선으로 놓인 상대 돌 둘 사이의 빈 자리에 두어 둘을 갈라놓는 것을 **끊는다**고 해요. 그 빈 자리를 **끊는 자리**라고 해요.",
          `그림의 백 ${wa(JOSEKI_POINTS.highApproach)} ${topic(JOSEKI_POINTS.hane)} 대각선으로 놓여, ×(${JOSEKI_POINTS.cut})가 백이 끊기는 자리예요. 흑이 여기에 두면 백 두 점이 갈라지고, 백이 먼저 두어 이으면 끊기지 않아요.`,
          "내 돌 바로 옆에 판 가운데 쪽으로 곧게 이어 두는 것을 **선다**고 해요.",
          "판 끝에서 둘째 줄을 **2선**이라고 해요. 2선을 따라 한 칸씩 이어 두는 것을 **긴다**고 해요. 2선을 기면 살기는 쉽지만 집이 작아요.",
        ],
        scene: {
          black: [
            JOSEKI_POINTS.komoku,
            JOSEKI_POINTS.attach,
            JOSEKI_POINTS.drawBack,
          ],
          white: [JOSEKI_POINTS.highApproach, JOSEKI_POINTS.hane],
          size: 19,
          marks: { [JOSEKI_POINTS.cut]: "×" },
        },
      },
      {
        kind: "explain",
        title: "벽과 두터움",
        body: [
          "상대가 차지한 귀 안쪽으로 들어가는 수를 **침입**이라고 해요. 그림은 흑 화점의 삼삼에 백이 침입한 정석이 끝난 모양이에요. 백은 2선을 기어 귀에 살았고, 흑은 바깥에 돌 다섯을 줄지어 두었어요.",
          `돌이 튼튼해 상대가 잡거나 깨기 어려운 것을 **두텁다**고 해요. 흑 ${wa(JOSEKI_WALL_GAP.between[0])} ${JOSEKI_WALL_GAP.between[1]} 사이 ${JOSEKI_WALL_GAP.gap}에 대각선 틈이 있지만, 백이 끊어도 그 돌은 활로가 둘뿐이라, 활로가 셋 이상인 둘레의 흑 돌보다 약해요. 그래서 흑은 귀를 내주었지만, 위쪽 변과 왼쪽 변, 가운데를 바라보는 두터운 벽을 얻었어요.`,
          "정석이 끝나면 한쪽은 귀 집, 다른 쪽은 바깥 두터움처럼 서로 다른 것을 나눠 가져요.",
        ],
        scene: {
          black: [...JOSEKI_WALL.black],
          white: [...JOSEKI_WALL.white],
          size: 19,
        },
      },
      {
        kind: "explain",
        title: "따라 둘 정석",
        body: [
          "「정석 따라 두기」에서 정석을 처음부터 둬 봐요. 내가 두는 편이 아닌 수는 저절로 둬요.",
          "화점 정석은 삼삼에 들어오는 수와 날일자 걸침을 받는 수순이에요. 소목 정석은 날일자 걸침과 한 칸 높은 걸침을 받는 수순이에요.",
          "수마다 왜 두는지 설명이 나와요. 이 단원에서 배운 이름이 나오면 그림을 떠올려 보세요.",
        ],
      },
      {
        kind: "quiz",
        question: "상대 돌이 있는 귀에 다가가 두는 수를 뭐라고 할까요?",
        options: ["걸침", "굳힘", "벌림"],
        answer: 0,
        explain:
          "걸침은 상대가 귀를 혼자 차지하지 못하게 다가가는 수예요. 굳힘과 벌림은 내 귀를 지키거나 넓히는 수예요.",
      },
      {
        kind: "quiz",
        question:
          "대각선으로 놓인 상대 돌 둘 사이의 빈 자리에 두어 둘을 갈라놓는 것을 뭐라고 할까요?",
        options: ["끊는다", "붙인다", "젖힌다"],
        answer: 0,
        explain:
          "끊으면 상대 돌 둘이 따로 떨어져요. 그래서 끊는 자리가 있으면 이어 둘지 먼저 살펴요.",
      },
    ],
  },
  {
    id: "lesson-middle",
    title: "중반: 수상전과 행마",
    summary:
      "맞붙은 무리끼리 활로를 메우는 싸움과, 돌을 늘려 가는 모양을 배워요.",
    steps: [
      {
        kind: "explain",
        title: "중반이란",
        body: [
          "포석과 정석으로 귀와 변에 자리를 잡고 나면, 서로 돌을 판 가운데로 늘려 가며 상대 돌을 공격하고 내 돌을 지켜요. 판의 이 무렵을 **중반**이라고 해요.",
          "이 단원에서는 두 가지를 익혀요. 맞붙은 무리끼리 누가 먼저 잡히는지 세는 법과, 돌을 끊기지 않게 늘려 가는 모양이에요. 패를 두고 버티는 싸움은 「패로 버티기」에서 따로 배워요.",
        ],
      },
      {
        kind: "explain",
        title: "수상전",
        body: [
          "흑 무리와 백 무리가 맞붙었는데 둘 다 두 눈이 없으면, 서로 상대 활로를 먼저 메워 따내려고 해요. 이 싸움을 **수상전**이라고 해요.",
          "수상전에서는 두 무리의 활로를 **공배**라고 불러요. 공배는 두 가지예요.",
          `한 무리에만 붙은 공배를 **바깥 공배**라고 해요. A(${RACE_POINTS.whiteOut})는 △ 백 무리의 바깥 공배, C(${RACE_POINTS.blackOut})는 흑 무리의 바깥 공배예요.`,
          `두 무리가 함께 쓰는 공배를 **공동 공배**라고 해요. 그림의 B(${RACE_POINTS.shared})가 공동 공배예요.`,
          "흑 무리도 △ 백 무리도 공배가 둘씩이에요. 지금은 흑 차례예요.",
        ],
        scene: sceneOf(RACE_LESSON_PUZZLE, {
          [RACE_LESSON_PUZZLE.target]: "△",
          [RACE_POINTS.whiteOut]: "A",
          [RACE_POINTS.shared]: "B",
          [RACE_POINTS.blackOut]: "C",
        }),
      },
      {
        kind: "explain",
        title: "바깥 공배부터 메운다",
        body: [
          `흑이 A에 두면 백 공배만 하나 줄어 △ 백 무리가 단수가 돼요. 백이 C를 메워 흑을 단수로 만들어도, 다음 수에 흑이 B에 두어 먼저 따내요.`,
          "공동 공배 B를 먼저 메우면 흑 공배도 함께 하나 줄어요. 그러면 백이 먼저 흑 무리를 따내요.",
          "그래서 수상전에서는 상대 무리의 바깥 공배부터 메우고, 공동 공배는 마지막에 메워요.",
        ],
        scene: sceneOf(RACE_LESSON_PUZZLE, {
          [RACE_LESSON_PUZZLE.target]: "△",
          [RACE_POINTS.whiteOut]: "A",
          [RACE_POINTS.shared]: "B",
          [RACE_POINTS.blackOut]: "C",
        }),
      },
      {
        kind: "explain",
        title: "돌을 늘려 가는 모양",
        body: [
          "중반에 돌을 판 가운데로 늘려 가며 두는 것을 **행마**라고 해요. 자주 쓰는 행마 모양에는 이름이 있어요. 이 그림은 앞 그림과 다른 판이에요.",
          `${SHAPE_POINTS.jump.join("·")}: 같은 줄에서 한 칸을 비우고 둔 한 칸 뛴 모양이에요. 사이가 좁아 상대가 끊고 들어오기 어려워요.`,
          `${SHAPE_POINTS.knight.join("·")}: 세로로 두 칸, 가로로 한 칸 떨어진 날일자 모양이에요. 한 칸 뛰기보다 빨리 나아가지만, 사이가 벌어져 상대가 밀고 들어올 틈이 있어요.`,
          `${SHAPE_POINTS.largeKnight.join("·")}: 가로로 세 칸, 세로로 한 칸 떨어진 모양을 **눈목자**라고 해요. 날일자보다 더 멀리 가지만 사이가 더 넓어 끊기기 쉬워요.`,
          `${SHAPE_POINTS.tiger.join("·")}: 돌 셋이 입을 벌린 모양을 **호구**라고 해요. 입 안 A(${SHAPE_POINTS.mouth})에 백이 들어오면 바로 단수가 되어 흑이 따내요. 그래서 A에 따로 잇지 않아도 이어진 것과 같아요.`,
        ],
        scene: {
          black: [
            ...SHAPE_POINTS.jump,
            ...SHAPE_POINTS.knight,
            ...SHAPE_POINTS.largeKnight,
            ...SHAPE_POINTS.tiger,
          ],
          white: [],
          marks: { [SHAPE_POINTS.mouth]: "A" },
        },
      },
      {
        kind: "explain",
        title: "익히는 문제",
        body: [
          "「수상전」 문제에서 백의 바깥 공배를 찾아 먼저 메워 봐요.",
          "패를 두고 서로 버티는 싸움은 「패로 버티기」 단원과 그 문제에서 익혀요.",
        ],
      },
      {
        kind: "quiz",
        question:
          "흑 무리와 백 무리가 공배가 둘씩인 수상전이에요. 흑이 먼저 메울 곳은?",
        options: [
          "백 무리에만 붙은 바깥 공배",
          "두 무리가 함께 쓰는 공동 공배",
        ],
        answer: 0,
        explain:
          "공동 공배를 메우면 흑 공배도 함께 줄어요. 바깥 공배를 메워야 백 공배만 줄어 흑이 먼저 따내요.",
      },
      {
        kind: "quiz",
        question: "흑 호구의 입 안에 백이 들어오면 어떻게 될까요?",
        options: ["백 돌이 바로 단수가 된다", "흑 돌이 끊긴다"],
        answer: 0,
        explain:
          "입 안은 세 쪽이 흑 돌이라 들어온 백 돌은 활로가 하나뿐이에요. 흑이 그 활로에 두면 따내요.",
      },
    ],
  },
  {
    id: "lesson-race-eyes",
    title: "수상전: 유가무가와 큰 눈",
    summary:
      "한쪽에만 눈이 있는 수상전과, 칸이 많은 눈이 있는 수상전의 수를 세요.",
    steps: [
      {
        kind: "explain",
        title: "수상전 수 세기",
        body: [
          "활로에 돌을 놓아 활로를 없애는 것을 메운다고 해요. 흑 무리와 백 무리가 맞붙어 서로 상대 무리의 활로를 먼저 메워 따내려는 싸움을 **수상전**이라고 해요. 수상전에서는 무리의 활로를 **공배**라고 불러요.",
          "한 무리에만 붙은 공배 가운데 눈이 아닌 것을 **바깥 공배**라고 하고, 두 무리에 함께 붙은 공배를 **공동 공배**라고 해요.",
          "누가 먼저 따내는지 견주려고 무리마다 세는 값을 그 무리의 수라고 하고, 「흑 세 수」처럼 말해요. 두 무리 모두 눈이 없으면 바깥 공배와 공동 공배를 더한 것이 그 무리의 수예요.",
          "차례인 쪽의 수가 상대 수보다 적지 않으면 차례인 쪽이 먼저 따내요. 다만 두 무리 모두 눈이 없고 공동 공배가 둘 이상이면 서로 못 잡고 두 무리 모두 끝까지 따이지 않는 빅이 될 수도 있어요. 끝까지 따이지 않는 것을 산다고 해요.",
          "규칙 배우기에서는 한 칸짜리 눈을 봤어요. 이번에는 한쪽에만 눈이 있는 수상전과, 칸이 여럿인 눈이 있는 수상전을 세어 봐요.",
        ],
      },
      {
        kind: "explain",
        title: "유가무가",
        body: [
          "사방이 한 무리의 돌로만 둘러싸인 빈 자리를 눈이라고 해요. 빈 칸이 여럿 이어져 있어도 한 덩이면 눈 하나예요. 눈이 둘이면 살지만, 눈이 하나뿐이면 혼자서는 살 수 없어 눈이 있어도 수상전을 해요.",
          `그림의 □ 흑 무리에는 ${subj(`눈 A(${names(EYES_YUGA.libs.black.eye)})`)} 있고, △ 백 무리에는 눈이 없어요. C는 백의 바깥 공배예요.`,
          "공배가 남은 무리의 한 칸 눈에는 상대가 돌을 놓을 수 없어요. 놓은 돌의 활로가 없기 때문이에요. 그래서 한 칸 눈은 다른 공배를 다 메운 뒤 마지막에 메워요.",
          `${topic(`B(${names(EYES_YUGA.libs.shared)})`)} 공동 공배예요. 백이 흑을 따내려면 B도 메운 뒤 마지막에 눈 A를 메워야 해요. 그런데 백이 B를 메우면 백 공배도 함께 줄어요. 흑은 B를 메워도 눈 A가 남아 있어 괜찮아요.`,
          "이렇게 한쪽에만 눈이 있는 수상전을 **유가무가**라고 해요. 유가무가에서는 공동 공배가 눈 있는 쪽에만 도움이 되니, 공동 공배는 눈 있는 쪽 수로만 세고 눈 없는 쪽 수는 바깥 공배만 세요. 눈 있는 쪽 수에는 눈도 더하고, 한 칸 눈은 한 수예요.",
          `흑은 ${tallyWords(EYES_YUGA, 1)}, 백은 ${copula(tallyWords(EYES_YUGA, 2))}. 흑이 먼저 두면 흑 수가 백 수보다 적지 않아 흑이 먼저 따내요.`,
          `유가무가를 모르고 공동 공배 B를 백 수에도 세면 백 ${ro(movesWord(EYES_YUGA_NAIVE.white))} 세게 되어, 흑이 먼저 두어도 진다고 잘못 보게 돼요.`,
        ],
        scene: sceneOf(EYES_YUGA_PUZZLE, {
          [EYES_YUGA_PUZZLE.target]: "△",
          [EYES_YUGA_PUZZLE.mine]: "□",
          ...marksOf([
            [EYES_YUGA.libs.black.eye, "A"],
            [EYES_YUGA.libs.shared, "B"],
            [EYES_YUGA.libs.white.outside, "C"],
          ]),
        }),
      },
      {
        kind: "explain",
        title: "큰 눈",
        body: [
          `칸이 여럿인 눈도 있어요. 그림의 □ 흑 무리에는 네모 모양으로 이어진 빈 칸 D ${EYE_WORDS[EYES_BIG.libs.black.eye.length]} 칸이 눈 하나예요.`,
          "네모 모양 네 칸은 흑이 안에 한 점을 두어도 빈 칸이 둘로 갈라지지 않아, 두 눈이 될 수 없는 눈 하나예요. 이 눈은 칸 수보다 많은 다섯 수로 세요. 이 단원 문제는 모두 끝까지 두어 보면 다섯 수로 센 결과와 같아요.",
          "이 단원에서는 이 네모 모양 네 칸 눈을 **큰 눈**이라고 불러요. 한 칸 눈은 한 수예요.",
          `흑은 ${tallyWords(EYES_BIG, 1)}, 백은 ${copula(tallyWords(EYES_BIG, 2))}. 흑이 먼저 두면 흑 수가 백 수보다 적지 않아 흑이 먼저 따내요.`,
          `큰 눈을 모르고 네 칸 눈을 칸 수대로 세면 흑 ${movesWord(EYES_BIG_NAIVE.black)} 대 백 ${ra(movesWord(EYES_BIG_NAIVE.white))}, 흑이 먼저 두어도 진다고 잘못 보게 돼요.`,
        ],
        scene: sceneOf(EYES_BIG_PUZZLE, {
          [EYES_BIG_PUZZLE.target]: "△",
          [EYES_BIG_PUZZLE.mine]: "□",
          ...marksOf([
            [EYES_BIG.libs.black.eye, "D"],
            [EYES_BIG.libs.white.outside, "E"],
          ]),
        }),
      },
      {
        kind: "explain",
        title: "세어서 판단하는 법",
        body: [
          "① 두 무리의 공배를 바깥 공배, 공동 공배, 눈으로 나눠요.",
          "② 한쪽에만 눈이 있으면 공동 공배는 눈 있는 쪽 수에만 더해요. 두 무리 모두 눈이 없으면 두 무리 수에 모두 더해요. 두 무리 모두 눈이 있는 수상전은 이 단원에서 다루지 않아요.",
          "③ 눈은 한 칸이면 한 수, 네모 모양 네 칸이면 다섯 수로 더해요.",
          "④ 흑이 먼저 두면 흑 수가 백 수보다 적지 않을 때 흑이 먼저 따내요. 흑 수가 적으면 백이 먼저 따내요. 두 무리 모두 눈이 없고 공동 공배가 둘 이상이면 빅이 될 수도 있어요.",
          "「유가무가·큰 눈」 문제에서 먼저 두 무리의 수와 누가 따낼지 골라요. 흑이 따내는 판이면 이어서 끝까지 두어 따내요. 흑이 제 눈을 메우면 흑 수가 줄어, 이 단원 문제에서는 모두 백이 먼저 따내요. 눈은 메우지 않아요.",
        ],
      },
      {
        kind: "quiz",
        question: "흑에만 눈이 있어요. 공동 공배는 누구 수로 세나요?",
        options: ["두 무리 모두", "백 수로만", "흑 수로만"],
        answer: 2,
        explain:
          "공동 공배를 메우면 두 무리 공배가 함께 줄지만, 흑은 눈이 남아 있어 괜찮고 눈 없는 백만 손해예요. 그래서 공동 공배는 눈 있는 흑 수로만 세요.",
      },
      ...EYE_COUNT_QUIZZES.map(eyeQuizStep),
    ],
  },
];

/** 「공동 공배 A9·D7, 눈 B7 한 칸, 모두 세 수」(해설과 같은 꼴, study-explain.ts `raceTallyWords`) */
function tallyWords(t: RaceTally, side: 1 | 2): string {
  return raceTallyWords(t, side);
}
