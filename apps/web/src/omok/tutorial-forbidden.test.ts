// 금지 수 단원(docs/60-curriculum-omok.md 3-1 「금지 수 가리기」)의 장면·퀴즈를 엔진과 판으로 확인한다.
// 판정(금지인지, 어떤 금지인지)은 엔진 forbiddenReason이 정하고, 해설이 말하는 줄(어느 줄이 사·열린 셋인지,
// 다섯 자리가 어디인지)은 여기서 판을 직접 세어 본다. 그래서 「한 줄 안의 4·4」가 실은 두 줄 4·4이거나,
// 「거짓 금지」가 다른 까닭으로 둘 수 있는 장면이면 실패한다.
import {
  type Board,
  type Cell,
  createOmokScenario,
  type Forbidden,
  forbiddenReason,
  indexOf,
  pointAt,
  pointName,
  SIZE,
  viewOf,
  xyOf,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_CASES,
  FORBIDDEN_QUIZ_SCENES,
  FORBIDDEN_SCENES,
  type ForbiddenCase,
  type ForbiddenExample,
  forbiddenScene,
  OMOK_LESSONS,
  OMOK_TUTORIAL_RULES,
} from "./tutorial";

const BLACK = 1;
const DIRS = {
  가로: [1, 0],
  세로: [0, 1],
  "대각선 ↗": [1, -1],
  "대각선 ↘": [1, 1],
} as const;
type Dir = keyof typeof DIRS;

const boardOf = (ex: ForbiddenExample) =>
  createOmokScenario({ rules: OMOK_TUTORIAL_RULES, ...ex.scene }).board;
const withStone = (board: Board, name: string, cell: Cell): Cell[] => {
  const next = [...board];
  next[pointAt(name)] = cell;
  return next;
};
const reasonAt = (board: Board, name: string) =>
  forbiddenReason(board, pointAt(name), BLACK, "renju");

/** `at`에서 `dir`로 k칸 간 자리(판 밖이면 null) */
function step(at: number, dir: Dir, k: number): number | null {
  const [x, y] = xyOf(at);
  const [dx, dy] = DIRS[dir];
  const nx = x + dx * k;
  const ny = y + dy * k;
  return nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE ? indexOf(nx, ny) : null;
}

/** `at`을 지나는 흑 연속 줄의 양 끝(k) */
function runAround(board: Board, at: number, dir: Dir): [number, number] {
  const black = (k: number) => {
    const p = step(at, dir, k);
    return p !== null && board[p] === BLACK;
  };
  let from = 0;
  while (black(from - 1)) from--;
  let to = 0;
  while (black(to + 1)) to++;
  return [from, to];
}

/** 흑이 놓인 `at`에서, 한 수 더 두면 `at`과 `must`를 품은 정확히 다섯이 되는 자리(k) */
function fiveSpots(board: Board, at: number, dir: Dir, must = 0): number[] {
  const spots: number[] = [];
  for (let k = -4; k <= 4; k++) {
    const q = step(at, dir, k);
    if (k === 0 || q === null || board[q] !== 0) continue;
    const next = [...board];
    next[q] = BLACK;
    const [from, to] = runAround(next, at, dir);
    if (to - from === 4 && k >= from && k <= to && must >= from && must <= to)
      spots.push(k);
  }
  return spots;
}

/** 다섯 자리 둘이 다섯 칸 떨어진 넷(양 끝이 빈 열린 넷) */
const isOpenFour = (spots: number[]) =>
  spots.length === 2 && Math.abs((spots[0] ?? 0) - (spots[1] ?? 0)) === 5;

/** 흑이 놓인 `at`의 한 줄에서, 한 수 더 두면 `at`을 품은 열린 넷이 되는 자리 */
function openFourSpots(board: Board, at: number, dir: Dir): string[] {
  const found: string[] = [];
  for (let k = -4; k <= 4; k++) {
    const e = step(at, dir, k);
    if (k === 0 || e === null || board[e] !== 0) continue;
    const next = [...board];
    next[e] = BLACK;
    if (isOpenFour(fiveSpots(next, at, dir, k))) found.push(pointName(e));
  }
  return found;
}

interface Shape {
  /** 가장 긴 흑 줄 길이 */
  longest: number;
  /** 정확히 다섯이 된 줄 */
  five: Dir[];
  /** 사가 생긴 줄과 그 다섯 자리 */
  fours: Partial<Record<Dir, string[]>>;
  /** 열린 넷이 될 자리가 있는 셋(그 자리가 금지인지는 묻지 않음) */
  looksThree: Dir[];
  /** 열린 넷이 될 자리 가운데 흑이 둘 수 있는 자리가 있는 셋 */
  openThrees: Dir[];
}

/** 빈칸 `name`에 흑을 둔 뒤 그 자리를 지나는 네 줄을 판에서 직접 센다 */
function shapeAt(board: Board, name: string): Shape {
  const placed = withStone(board, name, BLACK);
  const at = pointAt(name);
  const shape: Shape = {
    longest: 0,
    five: [],
    fours: {},
    looksThree: [],
    openThrees: [],
  };
  for (const dir of Object.keys(DIRS) as Dir[]) {
    const [from, to] = runAround(placed, at, dir);
    shape.longest = Math.max(shape.longest, to - from + 1);
    if (to - from === 4) shape.five.push(dir);
    const spots = fiveSpots(placed, at, dir);
    if (spots.length > 0)
      shape.fours[dir] = spots.map((k) => pointName(step(at, dir, k) ?? -1));
    const ends = openFourSpots(placed, at, dir);
    if (ends.length > 0) shape.looksThree.push(dir);
    if (ends.some((e) => reasonAt(placed, e) === null))
      shape.openThrees.push(dir);
  }
  return shape;
}

/** 경우마다 엔진이 내야 할 판정 */
const REASON: Record<ForbiddenCase, Forbidden | null> = {
  "3·3": "3·3",
  "두 줄 4·4": "4·4",
  "한 줄 4·4": "4·4",
  장목: "장목",
  "다섯 예외": null,
  "거짓 금지": null,
};

/** 해설이 말하는 줄. 판에서 센 모양과 그대로 같아야 한다 */
const NO_LINE = { five: [], fours: {}, looksThree: [], openThrees: [] };
const SHAPES: Record<"scene" | "quiz", Record<ForbiddenCase, Shape>> = {
  scene: {
    "3·3": {
      ...NO_LINE,
      longest: 3,
      looksThree: ["가로", "세로"],
      openThrees: ["가로", "세로"],
    },
    "두 줄 4·4": {
      ...NO_LINE,
      longest: 4,
      fours: { 가로: ["I8"], 세로: ["H7"] },
    },
    // I8은 양쪽 셋과 빈칸을 하나씩 두고 떨어져 있다
    "한 줄 4·4": { ...NO_LINE, longest: 1, fours: { 가로: ["H8", "J8"] } },
    장목: { ...NO_LINE, longest: 6 },
    "다섯 예외": {
      ...NO_LINE,
      longest: 5,
      five: ["가로"],
      fours: { 세로: ["I7"], "대각선 ↘": ["H9"] },
    },
    "거짓 금지": {
      ...NO_LINE,
      longest: 3,
      looksThree: ["가로", "세로"],
      openThrees: ["세로"],
    },
  },
  quiz: {
    "3·3": {
      ...NO_LINE,
      longest: 3,
      looksThree: ["가로", "대각선 ↗"],
      openThrees: ["가로", "대각선 ↗"],
    },
    "두 줄 4·4": {
      ...NO_LINE,
      longest: 4,
      fours: { 세로: ["E8"], "대각선 ↗": ["D6"] },
    },
    "한 줄 4·4": { ...NO_LINE, longest: 3, fours: { 가로: ["F8", "J8"] } },
    장목: { ...NO_LINE, longest: 6 },
    "다섯 예외": {
      ...NO_LINE,
      longest: 5,
      five: ["가로"],
      looksThree: ["세로", "대각선 ↗"],
      openThrees: ["세로", "대각선 ↗"],
    },
    "거짓 금지": {
      ...NO_LINE,
      longest: 3,
      looksThree: ["가로", "세로"],
      openThrees: ["세로"],
    },
  },
};

/** 다섯 예외: 다섯 줄의 다른 돌을 치우면 같은 자리가 이 금지가 된다(다섯이 아니었다면 금지) */
const HIDDEN_BY_FIVE: Record<"scene" | "quiz", Forbidden> = {
  scene: "4·4",
  quiz: "3·3",
};

/** 거짓 금지: 열린 넷이 될 수 없는 셋과, 그 열린 넷 자리를 금지로 만든 돌 */
const FALSE_FOUL: Record<
  "scene" | "quiz",
  { dir: Dir; end: string; reason: Forbidden; makers: string[] }
> = {
  scene: {
    dir: "가로",
    end: "J8",
    reason: "장목",
    makers: ["J6", "J7", "J9", "J10", "J11"],
  },
  quiz: { dir: "가로", end: "F8", reason: "4·4", makers: ["F5", "F6", "F7"] },
};

const SOURCES = { scene: FORBIDDEN_SCENES, quiz: FORBIDDEN_QUIZ_SCENES };
const examples = (["scene", "quiz"] as const).flatMap((source) =>
  FORBIDDEN_CASES.map(
    (c) => [`${source} ${c}`, source, SOURCES[source][c]] as const,
  ),
);

const lesson = OMOK_LESSONS.find((l) => l.id === "forbidden");
const steps = lesson?.steps ?? [];
/** 이 장면을 쓰는 단원 단계(설명이나 퀴즈) */
const stepOf = (ex: ForbiddenExample) =>
  steps.find((s) => s.kind !== "mission" && s.scene?.black === ex.scene.black);
const stepText = (ex: ForbiddenExample) => {
  const s = stepOf(ex);
  if (!s || s.kind === "mission") return "";
  return s.kind === "explain"
    ? s.body.join("\n")
    : [s.question, s.explain].join("\n");
};

describe("금지 수 장면: 엔진 판정", () => {
  it.each(examples)("%s: 이름과 같은 판정", (_name, _source, ex) => {
    expect(reasonAt(boardOf(ex), ex.at)).toBe(REASON[ex.case]);
  });

  it.each(FORBIDDEN_CASES.map((c) => [c, FORBIDDEN_SCENES[c]] as const))(
    "설명 %s: 판의 × 자리는 금지 자리 그대로다",
    (_c, ex) => {
      const shown = viewOf(
        createOmokScenario({ rules: OMOK_TUTORIAL_RULES, ...ex.scene }),
        0,
      ).forbidden.map((f) => pointName(f.at));
      const expected: Record<ForbiddenCase, string[]> = {
        "3·3": ["H8"],
        "두 줄 4·4": ["H8"],
        "한 줄 4·4": ["I8"],
        장목: ["H8"],
        "다섯 예외": [],
        // 둘 수 있는 H8 대신, 가로 셋이 열린 넷이 되지 못하게 막는 장목 자리
        "거짓 금지": ["J8"],
      };
      expect(shown).toEqual(expected[ex.case]);
      expect(ex.scene.forbidden).toBe(true);
      // 금지가 아닌 자리는 ×가 없으니 고리로 짚는다
      if (REASON[ex.case] === null)
        expect(ex.scene.marks?.main).toEqual([ex.at]);
    },
  );
});

describe("금지 수 장면: 해설이 말하는 줄을 판에서 다시 센다", () => {
  it.each(examples)("%s: 사·열린 셋·다섯이 해설 그대로", (_n, source, ex) => {
    expect(shapeAt(boardOf(ex), ex.at)).toEqual(SHAPES[source][ex.case]);
  });

  it.each(examples)("%s: 해설이 그 자리와 줄을 짚는다", (_n, source, ex) => {
    const text = stepText(ex);
    const shape = SHAPES[source][ex.case];
    expect(text).toContain(ex.at);
    for (const spot of Object.values(shape.fours).flat())
      expect(text).toContain(spot);
    const dirs = [
      ...shape.five,
      ...(Object.keys(shape.fours) as Dir[]),
      ...shape.looksThree,
    ];
    for (const dir of dirs) expect(text).toContain(dir.split(" ")[0]);
  });

  it.each(["scene", "quiz"] as const)(
    "다섯 예외(%s): 다섯 줄의 다른 돌을 치우면 같은 자리가 금지다",
    (source) => {
      const ex = SOURCES[source]["다섯 예외"];
      const at = pointAt(ex.at);
      let board: Cell[] = withStone(boardOf(ex), ex.at, BLACK);
      const [from, to] = runAround(board, at, "가로");
      for (let k = from; k <= to; k++) {
        const p = step(at, "가로", k);
        if (k !== 0 && p !== null) board[p] = 0;
      }
      board = withStone(board, ex.at, 0);
      expect(reasonAt(board, ex.at)).toBe(HIDDEN_BY_FIVE[source]);
    },
  );

  it.each(["scene", "quiz"] as const)(
    "거짓 금지(%s): 열린 넷 자리가 금지라 셋 하나가 열린 셋이 아니고, 그 금지를 만든 돌을 치우면 3·3이다",
    (source) => {
      const ex = SOURCES[source]["거짓 금지"];
      const { dir, end, reason, makers } = FALSE_FOUL[source];
      const board = boardOf(ex);
      const placed = withStone(board, ex.at, BLACK);
      expect(openFourSpots(placed, pointAt(ex.at), dir)).toEqual([end]);
      expect(reasonAt(placed, end)).toBe(reason);
      const cleared = makers.reduce<Cell[]>(
        (b, name) => withStone(b, name, 0),
        [...board],
      );
      expect(makers.every((m) => board[pointAt(m)] === BLACK)).toBe(true);
      expect(reasonAt(cleared, ex.at)).toBe("3·3");
    },
  );
});

describe("첫 쪽이 말하는 다섯 예외", () => {
  it("다섯이 되는 수는 다른 줄에 장목이 함께 생겨도 둘 수 있다", () => {
    // I8: 가로 E8~K8 일곱(장목), 세로 I8~I12 다섯(I13 백). 장목 줄을 다섯 줄보다 먼저 읽는 꼴이다
    const ex: ForbiddenExample = {
      case: "다섯 예외",
      scene: forbiddenScene(
        ["E8", "F8", "G8", "H8", "J8", "K8", "I9", "I10", "I11", "I12"],
        ["I13"],
      ),
      at: "I8",
    };
    const board = boardOf(ex);
    expect(shapeAt(board, "I8")).toMatchObject({ longest: 7, five: ["세로"] });
    expect(reasonAt(board, "I8")).toBeNull();
    // 다섯 줄의 다른 돌을 치우면 장목 금지다
    const noFive = ["I9", "I10", "I11", "I12"].reduce<Cell[]>(
      (b, name) => withStone(b, name, 0),
      [...board],
    );
    expect(reasonAt(noFive, "I8")).toBe("장목");
  });
});

describe("금지 수 장면 만들기", () => {
  it("모자란 백은 채움 백으로 맞추고, 꼭 있어야 할 백이 흑보다 많으면 오류다", () => {
    expect(forbiddenScene(["H8", "H9"], ["D8"]).white).toEqual(["D8", "B2"]);
    expect(() => forbiddenScene(["H8"], ["D8", "E8"])).toThrow(
      "백 2개가 흑 1개보다 많다",
    );
  });
});

describe("금지 수 퀴즈", () => {
  const label = (reason: Forbidden | null) =>
    reason ? `둘 수 없다(${reason} 금지)` : "둘 수 있다";

  it.each(FORBIDDEN_CASES.map((c) => [c, FORBIDDEN_QUIZ_SCENES[c]] as const))(
    "%s: 정답 보기가 엔진 판정과 같고, 같은 판정의 보기는 하나뿐이다",
    (_c, ex) => {
      const step = stepOf(ex);
      if (step?.kind !== "quiz") throw new Error("퀴즈 없음");
      const want = label(reasonAt(boardOf(ex), ex.at));
      expect(step.options[step.answer]?.startsWith(want)).toBe(true);
      expect(step.options.filter((o) => o.startsWith(want))).toHaveLength(1);
      expect(step.scene?.marks?.main).toEqual([ex.at]);
      expect(step.scene?.forbidden).toBeUndefined();
    },
  );

  it("퀴즈 장면은 설명 장면과 다른 판이다", () => {
    for (const c of FORBIDDEN_CASES)
      expect(FORBIDDEN_QUIZ_SCENES[c].scene.black).not.toEqual(
        FORBIDDEN_SCENES[c].scene.black,
      );
  });

  it("퀴즈 보기를 모으면 경우 여섯을 빠짐없이 덮는다", () => {
    const covered = steps
      .filter((s) => s.kind === "quiz")
      .flatMap((s) =>
        FORBIDDEN_CASES.filter(
          (c) => s.scene?.black === FORBIDDEN_QUIZ_SCENES[c].scene.black,
        ),
      );
    expect(covered).toEqual([...FORBIDDEN_CASES]);
  });

  it("설명 장면도 경우 여섯을 차례대로 보인다", () => {
    const covered = steps
      .filter((s) => s.kind === "explain")
      .flatMap((s) =>
        FORBIDDEN_CASES.filter(
          (c) => s.scene?.black === FORBIDDEN_SCENES[c].scene.black,
        ),
      );
    expect(covered).toEqual([...FORBIDDEN_CASES]);
  });
});
