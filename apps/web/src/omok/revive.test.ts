// 「되살아나는 셋」의 정답과 해설이 말하는 사실을 판에서 다시 센다. 금지는 엔진 판정으로, 셋·사는 따로 센 꼴
// (`forbidden-shape-suite.ts`)로 본다. 문제가 개념 하나로 풀리는지와 지름길도 여기서 본다.
import {
  fivePoints,
  pointAt,
  pointName,
  winningFirstMoves,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { allPaths } from "@/study/line";
import { toneProblems } from "@/study/tone";

import {
  BLACK,
  DIRS,
  type Dir,
  fourCount,
  openFourSpots,
  reasonAt,
  shapeAt,
  step,
  withStone,
} from "./forbidden-shape-suite";
import { blackBans, pointFacts } from "./point-shortcut-suite";
import { OMOK_PUZZLE_SETS } from "./puzzles";
import {
  choicesOf,
  reviveApply,
  reviveBoard,
  reviveChoices,
  reviveExplain,
  reviveHint,
  revivePrompt,
  reviveSolved,
  reviveStart,
  reviveWrong,
} from "./revive";
import {
  type NamedLine,
  REVIVE_IDS,
  REVIVE_LINE,
  REVIVE_LINE_SCENE,
  REVIVE_PUZZLES,
  REVIVE_SET,
  type Release,
  type RevivePuzzle,
} from "./revive-puzzles";

type Board = ReturnType<typeof reviveBoard>;
type Ask<K extends RevivePuzzle["ask"]> = Extract<RevivePuzzle, { ask: K }>;
const of = <K extends RevivePuzzle["ask"]>(ask: K) =>
  REVIVE_PUZZLES.filter((p): p is Ask<K> => p.ask === ask).map(
    (p) => [p.id, p] as const,
  );

/** 줄의 흑 돌과 `target`이 함께 놓인 방향. 방향 이름이 글과 다르거나 흑 돌이 아니면 실패 */
function dirOf(board: Board, line: NamedLine, target: string): Dir {
  const at = pointAt(target);
  const dir = (Object.keys(DIRS) as Dir[]).find((d) => {
    const names = [-4, -3, -2, -1, 1, 2, 3, 4].map((k) => {
      const q = step(at, d, k);
      return q === null ? "" : pointName(q);
    });
    return line.stones.every((s) => names.includes(s));
  });
  if (!dir) throw new Error(`${target}과 한 줄이 아니다: ${line.stones}`);
  expect(dir.startsWith(line.name)).toBe(true);
  for (const s of line.stones) expect(board[pointAt(s)]).toBe(BLACK);
  return dir;
}

/** `at`에 흑을 두면 `line`의 셋이 열린 넷이 되는가 */
function makesOpenFour(board: Board, line: NamedLine, at: string): boolean {
  const first = pointAt(line.stones[0] as string);
  return openFourSpots(board, first, dirOf(board, line, at)).includes(at);
}

/** 흑이 둔 `at`이 만든 것: 사, 셋(열린 셋), 없음 */
function madeBy(board: Board, at: string): "셋" | "사" | null {
  const shape = shapeAt(board, at);
  if (fourCount(shape) > 0) return "사";
  return shape.openThrees.length > 0 ? "셋" : null;
}

/** 흑 `made`의 열린 셋을 백이 막는 자리: 그 줄에서, 두면 흑이 둘 수 있는 열린 넷 자리가 없어지는 빈칸 */
function blocksOf(placed: Board, made: string): string[] {
  const at = pointAt(made);
  const dirs = shapeAt(withStone(placed, made, 0), made).openThrees;
  expect(dirs).toHaveLength(1);
  const dir = dirs[0] as Dir;
  return [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].flatMap((k) => {
    const q = step(at, dir, k);
    if (q === null || placed[q] !== 0) return [];
    const next = withStone(placed, pointName(q), 2);
    const left = openFourSpots(next, at, dir).filter(
      (e) => reasonAt(next, e) === null,
    );
    return left.length === 0 ? [pointName(q)] : [];
  });
}

/** 해설이 말한 까닭대로 금지가 풀렸는지. `before`는 풀리기 전, `after`는 풀린 뒤 판 */
function expectReleased(
  before: Board,
  after: Board,
  puzzle: { target: string; reason: string; open: NamedLine; release: Release },
) {
  const { target, release } = puzzle;
  const dir = dirOf(before, release.line, target);
  const was = shapeAt(before, target);
  const now = shapeAt(after, target);
  expect(reasonAt(before, target)).toBe(puzzle.reason);
  expect(reasonAt(after, target)).toBeNull();
  if (release.kind === "closed") {
    expect(was.openThrees).toHaveLength(2);
    expect(was.openThrees).toContain(dir);
    expect(now.openThrees).toEqual([dirOf(before, release.left, target)]);
    expect(now.openThrees).not.toContain(dir);
    // 백이 막은 돌이 이 줄의 끝에 닿아 있고, 다른 쪽으로 이어도 열린 넷이 되지 않는다
    const placed = withStone(after, target, BLACK);
    expect(openFourSpots(placed, pointAt(target), dir)).toEqual([]);
    const line = [...release.line.stones, target].map(pointAt);
    const ends = line.flatMap((at) =>
      [-1, 1].map((k) => step(at, dir, k)).filter((q) => q !== null),
    );
    const whites = ends.filter((q) => after[q] === 2 && before[q] === 0);
    expect(whites).toHaveLength(1);
  } else {
    expect(fourCount(was)).toBe(2);
    expect(was.fours[dir]).toEqual([release.spot]);
    expect(fourCount(now)).toBe(1);
    expect(now.fours[dir]).toBeUndefined();
    if (release.kind === "six") {
      const placed = withStone(after, target, BLACK);
      expect(shapeAt(placed, release.spot).longest).toBe(6);
      // 해설: 그 자리는 처음 판에서 ×지만, 정답을 두지 않은 판에서 금지 자리에 두고 나면 다섯이 되어 둘 수 있다
      expect(reasonAt(before, release.spot)).not.toBeNull();
      const plain = withStone(before, target, BLACK);
      expect(shapeAt(plain, release.spot).five).toEqual([dir]);
      expect(reasonAt(plain, release.spot)).toBeNull();
    } else expect(after[pointAt(release.spot)]).toBe(2);
  }
  // 백이 막으면서 사를 만들면 흑은 풀린 자리에 둘 틈이 없다
  expect(fivePoints(after, 2, "renju")).toEqual([]);
  expect(makesOpenFour(after, puzzle.open, target)).toBe(true);
}

describe("막힌 셋", () => {
  it.each([
    ...REVIVE_PUZZLES.map((p) => [p.id, reviveStart(p).board, p] as const),
    [
      REVIVE_LINE.id,
      reviveBoard(REVIVE_LINE_SCENE.black, REVIVE_LINE_SCENE.white),
      {
        target: REVIVE_LINE_SCENE.target,
        open: { name: "대각선", stones: ["E7", "F6", "H4"] } as NamedLine,
      },
    ] as const,
  ])(
    "%s: 셋이 열린 넷이 될 자리는 금지 자리 하나뿐이다(다른 끝으로 이을 수 있으면 막힌 셋이 아니다)",
    (_id, board, { target, open }) => {
      const stone = pointAt(open.stones[0] as string);
      const dir = dirOf(board, open, target);
      expect(openFourSpots(board, stone, dir)).toEqual([target]);
      expect(reasonAt(board, target)).not.toBeNull();
    },
  );
});

describe("막힌 셋 알아보기", () => {
  it.each(of("blocked"))("%s", (_id, p) => {
    const { board } = reviveStart(p);
    expect(reasonAt(board, p.target)).toBe(p.reason);
    expect(p.answer).toBe(p.target);
    expect(makesOpenFour(board, p.open, p.target)).toBe(true);
    const shape = shapeAt(board, p.target);
    const open = dirOf(board, p.open, p.target);
    const also = p.also.map((line) => dirOf(board, line, p.target)).sort();
    expect({
      fours: Object.keys(shape.fours).sort(),
      threes: [...shape.openThrees].sort(),
    }).toEqual(
      p.reason === "4·4"
        ? { fours: [open, ...also].sort(), threes: [] }
        : { fours: [open], threes: also },
    );
    // 오답: 금지를 보지 않아도 열린 넷이 되지 않는다
    for (const name of p.choices.filter((c) => c !== p.answer)) {
      expect(board[pointAt(name)]).toBe(0);
      const wrong = shapeAt(board, name);
      expect(wrong.five).toEqual([]);
      expect(
        Object.values(wrong.fours).filter((spots) => spots.length > 1),
      ).toEqual([]);
    }
  });
});

describe("풀리는 자리 고르기", () => {
  it.each(of("release"))("%s", (_id, p) => {
    const { board } = reviveStart(p);
    expect(reasonAt(board, p.target)).toBe(p.reason);
    for (const c of p.choices) {
      expect(reasonAt(board, c.at)).toBeNull();
      expect([c.at, madeBy(board, c.at)]).toEqual([c.at, c.made]);
      const placed = withStone(board, c.at, BLACK);
      const replies =
        c.made === null
          ? [p.target]
          : c.made === "사"
            ? fivePoints(placed, 1, "renju").map(pointName)
            : blocksOf(placed, c.at);
      expect(replies).toContain(c.reply);
      if (c.made === "사") expect(replies).toHaveLength(1);
      expect(c.fate === "taken").toBe(c.made !== null && c.reply === p.target);
      if (c.fate === "taken") continue;
      const line = dirOf(board, p.release.line, p.target);
      if (c.fate === "quiet") {
        // 해설: 금지는 풀리는데, 그 줄을 이으면 이 돌까지 여섯이 되기 때문이다
        expect(c.made).toBeNull();
        expect(reasonAt(placed, p.target)).toBeNull();
        const from = (sign: number) =>
          [0, 1, 2, 3, 4, 5].map((k) => step(pointAt(c.at), line, sign * k));
        // 이 돌을 끝으로 하는 여섯 칸에 금지 자리와 그 줄의 돌이 모두 들고, 백돌이 없다
        const six = [from(-1), from(1)].find((side) =>
          side.includes(pointAt(p.target)),
        );
        for (const s of p.release.line.stones)
          expect(six).toContain(pointAt(s));
        expect(six?.filter((q) => q === null || placed[q] === 2)).toEqual([]);
        // 3·3이면 그 줄의 다른 쪽도 막혔는지까지 말한다. 4·4는 다섯 자리가 하나라 여섯만으로 풀린다
        expect(c.shut === undefined).toBe(p.reason === "4·4");
        if (c.shut) {
          const { next, end, banned } = c.shut;
          const taken = withStone(placed, p.target, BLACK);
          const at = pointAt(p.target);
          expect(openFourSpots(taken, at, line)).toEqual([banned]);
          expect(reasonAt(taken, banned)).toBe("4·4");
          expect(
            openFourSpots(withStone(board, p.target, BLACK), at, line),
          ).toContain(next);
          // 그 셋에 바로 붙은 빈칸은 말한 두 자리뿐이다
          const near = [...p.release.line.stones, p.target].flatMap((s) =>
            [-1, 1].map((k) => step(pointAt(s), line, k)),
          );
          expect(
            near
              .filter((q) => q !== null && taken[q] === 0)
              .map((q) => pointName(q as number))
              .sort(),
          ).toEqual([next, banned].sort());
          const joined = withStone(taken, next, BLACK);
          expect(shapeAt(joined, end).longest).toBe(6);
        }
        continue;
      }
      if (c.fate === "still") {
        // 해설: 백이 막는 곳이 금지를 만드는 줄 밖이다
        const shape = shapeAt(board, p.target);
        const lines = [...shape.openThrees, ...Object.keys(shape.fours)];
        const near = lines.flatMap((d) =>
          [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((k) => {
            const q = step(pointAt(p.target), d as Dir, k);
            return q === null ? "" : pointName(q);
          }),
        );
        expect(replies.filter((r) => near.includes(r))).toEqual([]);
      }
      // 백이 어디로 막아도 정답은 풀리고, 「그대로 금지」는 풀리지 않는다. 금지 자리를 차지해서는 막지 못한다
      if (c.at === p.answer) expect(replies).not.toContain(p.target);
      expect(c.three !== undefined).toBe(c.at === p.answer && c.made === "셋");
      if (c.three) {
        // 해설: 백이 금지 자리를 차지하면 흑이 이 셋을 열린 넷으로 만든다
        const taken = withStone(placed, p.target, 2);
        expect(makesOpenFour(taken, c.three, c.reply)).toBe(true);
        expect(reasonAt(taken, c.reply)).toBeNull();
      }
      for (const r of replies) {
        const after = withStone(placed, r, 2);
        expect([c.at, r, reasonAt(after, p.target) === null]).toEqual([
          c.at,
          r,
          c.at === p.answer,
        ]);
        if (c.at === p.answer) expectReleased(board, after, p);
      }
    }
  });
});

describe("백이 막은 뒤", () => {
  it.each(of("block"))("%s", (_id, p) => {
    const { board } = reviveStart(p);
    const before = withStone(board, p.made, 0);
    expect(reasonAt(before, p.made)).toBeNull();
    expect(madeBy(before, p.made)).toBe("셋");
    // 물음이 말하는 셋이 방금 생긴 열린 셋이다
    const others = p.three.stones.filter((s) => s !== p.made);
    expect(others).toHaveLength(2);
    expect(shapeAt(before, p.made).openThrees).toEqual([
      dirOf(before, { ...p.three, stones: others }, p.made),
    ]);
    expect([...p.choices].sort()).toEqual(blocksOf(board, p.made).sort());
    for (const name of p.choices) {
      if (name === p.target) continue;
      const after = withStone(board, name, 2);
      expect([name, reasonAt(after, p.target) === null]).toEqual([
        name,
        name === p.answer,
      ]);
      if (name === p.answer) expectReleased(board, after, p);
      else {
        // 해설: 금지를 만들던 줄이 그대로다
        const shape = shapeAt(after, p.target);
        const dir = dirOf(board, p.release.line, p.target);
        if (p.release.kind === "closed") {
          expect(shape.openThrees).toHaveLength(2);
          expect(shape.openThrees).toContain(dir);
        } else expect(shape.fours[dir]).toEqual([p.release.spot]);
      }
    }
    // 백이 막지 않고 이기는 길이 있으면 해설이 그 수를 말한다
    const wins = winningFirstMoves(board, 2, "renju", 5).map(pointName);
    if (p.whiteWins === undefined) expect(wins).toEqual([]);
    else {
      const { at, line } = p.whiteWins;
      expect(wins).toContain(at);
      expect(line.stones.map((s) => board[pointAt(s)])).toEqual([2, 2, 2]);
      const four = withStone(board, at, 2);
      expect(fivePoints(board, 2, "renju")).toEqual([]);
      expect(fivePoints(four, 2, "renju")).toHaveLength(2);
      // 말한 셋이 그 넷을 이룬다: 돌 하나를 빼면 다섯 자리가 없다
      for (const s of line.stones)
        expect(fivePoints(withStone(four, s, 0), 2, "renju")).toEqual([]);
    }
  });
});

describe("따라 두는 장면", () => {
  it("사를 만들고 백이 막은 뒤 막힌 셋이 열린 넷이 되고, 어느 갈래도 다섯으로 끝난다", () => {
    const start = reviveBoard(REVIVE_LINE_SCENE.black, REVIVE_LINE_SCENE.white);
    const { target } = REVIVE_LINE_SCENE;
    const four: NamedLine = { name: "대각선", stones: ["H7", "I6", "J5"] };
    expect(shapeAt(start, "F9").fours).toEqual({
      [dirOf(start, four, "F9")]: ["G8"],
    });
    const blocked = withStone(withStone(start, "F9", BLACK), "G8", 2);
    expectReleased(start, blocked, {
      target,
      reason: "3·3",
      open: { name: "대각선", stones: ["E7", "F6", "H4"] },
      release: {
        kind: "closed",
        line: { name: "세로", stones: ["G6", "G7"] },
        left: { name: "대각선", stones: ["H6", "I7"] },
      },
    });
    const opened = withStone(blocked, target, BLACK);
    expect(fivePoints(opened, 1, "renju").map(pointName).sort()).toEqual([
      "D8",
      "I3",
    ]);
    expect(fivePoints(opened, 2, "renju")).toEqual([]);
    // 수마다 붙은 설명이 위에서 센 줄과 자리를 말한다
    const notes = REVIVE_LINE.moves.map((m) => m.note ?? "");
    expect(notes[0]).toContain("대각선 H7·I6·J5와");
    expect(notes[0]).toContain("G8 하나뿐");
    expect(notes[1]).toMatch(/^세로 G6·G7 줄은 G5에 .* 막은 G8이 /);
    expect(notes[1]).toContain("열린 셋은 대각선 H6·I7 줄 하나뿐");
    expect(notes[2]).toContain("D8과 I3 가운데");
    for (const path of allPaths(REVIVE_LINE)) {
      let board = start;
      expect(path).toHaveLength(5);
      path.forEach((node, i) => {
        expect(board[pointAt(node.move)]).toBe(0);
        if (i % 2 === 0) expect(reasonAt(board, node.move)).toBeNull();
        if (i === path.length - 1)
          expect(shapeAt(board, node.move).five).toHaveLength(1);
        board = withStone(board, node.move, i % 2 === 0 ? 1 : 2);
      });
    }
  });
});

describe("문제는 가르치는 개념으로 풀린다", () => {
  /** 풀이가 고른 보기들에서 정답을 맞힐 확률 */
  const chance = (p: RevivePuzzle, picked: readonly string[]) =>
    picked.includes(p.answer) ? 1 / picked.length : 0;

  it("금지 자리를 빼고 찾는 풀이는 막힌 셋을 찾지 못한다", () => {
    for (const [, p] of of("blocked")) {
      const { board } = reviveStart(p);
      const legal = p.choices.filter((c) => reasonAt(board, c) === null);
      expect(chance(p, legal)).toBe(0);
    }
  });

  it("셋이나 사가 되는 자리면 아무 데나 고르는 풀이는 셋에 하나만 맞힌다", () => {
    for (const [, p] of of("release")) {
      const threats = p.choices.filter((c) => c.made !== null);
      expect(
        chance(
          p,
          threats.map((c) => c.at),
        ),
      ).toBeCloseTo(1 / 3);
    }
  });

  it("백이 받는 돌을 놓아 보지 않는 풀이는 백 돌로 풀리는 문제에서 정답을 찾지 못한다", () => {
    const closed = of("release").filter(([, p]) => p.release.kind === "closed");
    expect(closed.length).toBeGreaterThan(0);
    for (const [, p] of closed) {
      const { board } = reviveStart(p);
      const freed = p.choices.filter(
        (c) => reasonAt(withStone(board, c.at, BLACK), p.target) === null,
      );
      expect(
        chance(
          p,
          freed.map((c) => c.at),
        ),
      ).toBe(0);
    }
  });

  it("금지 자리를 백이 차지하면 된다고 보는 풀이는 「백이 막은 뒤」를 맞히지 못한다", () => {
    for (const [, p] of of("block")) expect(p.answer).not.toBe(p.target);
  });

  it("자리 겉모습만 보는 지름길은 문제의 3분의 2를 넘게 맞히지 못한다", () => {
    const scenes = REVIVE_PUZZLES.map((p) => {
      const { board } = reviveStart(p);
      const names = choicesOf(p);
      const bans = blackBans(board);
      return {
        answer: names.indexOf(p.answer),
        facts: names.map((n) => pointFacts(board, pointAt(n), bans)),
      };
    });
    type Facts = ReturnType<typeof pointFacts>;
    const keys = Object.keys(scenes[0]?.facts[0] ?? {}) as (keyof Facts)[];
    const hits: Record<string, number> = {};
    for (const key of keys)
      for (const want of ["min", "max"] as const)
        hits[`${key} ${want}`] = scenes.reduce((sum, s) => {
          const values = s.facts.map((f) => Number(f[key] ?? 0));
          const best = Math[want](...values);
          const picked = values.flatMap((v, i) => (v === best ? [i] : []));
          return sum + (picked.includes(s.answer) ? 1 / picked.length : 0);
        }, 0);
    // 늘 같은 차례의 보기(자리 이름 차례)
    for (let i = 0; i < 4; i++)
      hits[`${i + 1}번째 보기`] = scenes.filter((s) => s.answer === i).length;
    const limit = (scenes.length * 2) / 3;
    expect(Object.entries(hits).filter(([, n]) => n > limit)).toEqual([]);
  });
});

describe("화면 글", () => {
  it("묶음 소개·물음·해설·따라 두기 설명은 해요체 마침표로 끝난다", () => {
    const texts = [
      REVIVE_SET.summary,
      REVIVE_LINE.summary,
      ...allPaths(REVIVE_LINE).flatMap((p) => p.map((n) => n.note)),
      ...REVIVE_PUZZLES.flatMap((p) => [
        revivePrompt(p),
        reviveHint(p),
        reviveSolved(p),
        ...reviveExplain(p),
      ]),
    ];
    expect(toneProblems(texts)).toEqual([]);
  });

  it.each([
    [
      "revive-1",
      [
        "금지가 없다면 대각선 I4·K6·L7의 셋은 J5에서 열린 넷이 돼요.",
        "하지만 J5에 두면 가로 I5·K5·L5 줄도 함께 사가 되어 4·4 금지예요. 그래서 이 셋은 막힌 셋이에요.",
        "G7은 지금도 둘 수 있는 자리이고, 두어도 열린 넷은 되지 않아요. 넷이 되어도 다섯이 될 자리가 H6 하나뿐이에요.",
        "M8은 지금도 둘 수 있는 자리이고, 두어도 열린 넷은 되지 않아요. 넷이 되어도 다섯이 될 자리가 J5 하나뿐이에요.",
        "N5는 금지가 없어도 열린 넷이 되지 않는 자리예요. 여기에 두면 넷이 하나도 생기지 않아요.",
      ],
    ],
    [
      "revive-2",
      [
        "하지만 G5에 두면 대각선 H6·I7 줄과 대각선 E7·F6 줄도 함께 열린 셋이 되어 3·3 금지예요. 그래서 이 셋은 막힌 셋이에요.",
      ],
    ],
    [
      "revive-3",
      [
        "L8에 두면 사가 되고, 백이 막을 곳은 L7 하나뿐이에요.",
        "대각선 I4·J5 줄은 K6에 두면 열린 셋이 될 줄인데, 백이 막은 L7이 이 줄의 끝도 막았어요. 한쪽 끝이 막히면 열린 넷이 될 수 없어요.",
        "이제 K6에 두면 열린 셋은 가로 J6·L6 줄 하나뿐이라 3·3이 아니에요.",
        "그래서 대각선 J7·L5·M4의 셋을 K6에서 열린 넷으로 이을 수 있어요.",
        "F1에 두면 K6의 금지는 풀리지만, 셋도 사도 생기지 않아 백이 먼저 K6을 차지해요. 금지가 풀리는 까닭은 이래요. 흑이 K6에 둔다고 하면 대각선 I4·J5·K6 셋이 생겨요. 이 셋에 바로 이어 둘 자리는 H3과 L7이에요. H3에 두면 한쪽 끝 G2가 F1까지 여섯이 되는 자리라 열린 넷이 아니고, L7은 4·4 금지라 둘 수 없어요. 그래서 이 셋은 열린 셋이 아니에요.",
        "I8에 두면 사가 되지만, 백이 막을 자리가 바로 K6이에요.",
        "M7에 두면 사가 되지만, 백이 막은 뒤에도 K6은 금지예요. 백이 막는 곳이 K6의 금지를 만드는 줄 밖이에요.",
      ],
    ],
    [
      "revive-4",
      [
        "D12에 두면 대각선 D12·E11·F10이 열린 셋이 되어 백이 막아야 해요. 백이 H8을 차지하면 흑이 C13에 두어 열린 넷을 만들고, 백이 이 셋을 막으면 어디로 막아도 H8에 둘 수 있어요.",
        "D12에 두기 전에는 이 줄도 사로 셌어요. G9는 ×로 보이지만, H8에 둔 뒤에는 다섯이 되는 자리라 둘 수 있기 때문이에요.",
        "대각선 E11·F10·I7 줄은 H8에 이어 G9까지 두면, 새로 둔 D12 때문에 여섯이 돼요. 여섯은 다섯이 아니라서 이 줄은 사가 아니에요.",
        "H8에 두면 사가 하나만 생겨 4·4가 아니에요.",
      ],
    ],
    [
      "revive-5",
      [
        "대각선 F5·G6·I8 줄이 J9에 이어 다섯이 되려면 H7이 필요한데, 백이 그 자리를 차지했어요. 그래서 이 줄은 사가 아니에요.",
        "백이 E4에 막으면 J9는 그대로 금지예요. H7이 비어 있어, J9에 두면 대각선 F5·G6·I8 줄도 사가 돼요.",
        "백이 J9를 차지하면 흑은 J9에 둘 수 없어요.",
        "덧붙여, 이 판의 백은 막지 않고 H12에 두어 대각선 E9·F10·G11의 셋을 열린 넷으로 만들면 이기니, 셋을 만들기 전에 백에게 열린 셋이 있는지 먼저 봐요.",
      ],
    ],
    [
      "revive-6",
      [
        "백이 F8에 막으면 I6은 그대로 금지예요. 세로 I7·I8 줄이 그대로라, I6에 두면 열린 셋이 두 개 생겨요.",
      ],
    ],
  ])("%s의 해설은 판에서 센 사실을 그대로 말한다", (id, sentences) => {
    const puzzle = REVIVE_PUZZLES.find((p) => p.id === id) as RevivePuzzle;
    const explain = reviveExplain(puzzle);
    for (const sentence of sentences) expect(explain).toContain(sentence);
  });

  it("「백이 막은 뒤」의 물음은 막힌 셋과 방금 만든 셋을 따로 짚는다", () => {
    expect(of("block").map(([, p]) => revivePrompt(p))).toEqual([
      "가로 셋 G9·H9·I9는 J9가 금지라 막혀 있어요. 흑이 방금 F5에 두어 대각선 F5·G6·I8의 셋도 만들었어요. 백이 E4·H7·J9 가운데 어디에 막으면 흑이 J9에 둘 수 있게 될까요?",
      "가로 셋 G6·H6·J6은 I6이 금지라 막혀 있어요. 흑이 방금 E9에 두어 대각선 E9·G7·H6의 셋도 만들었어요. 백이 D10·F8·I5 가운데 어디에 막으면 흑이 I6에 둘 수 있게 될까요?",
    ]);
  });

  it("틀렸을 때 다시 볼 곳은 물음마다 다르다: 넷이 생기는 줄, 백이 막은 뒤의 판, 막는 자리마다의 판", () => {
    const hintOf = (id: string) =>
      reviveHint(REVIVE_PUZZLES.find((p) => p.id === id) as RevivePuzzle);
    expect(["revive-2", "revive-3", "revive-5"].map(hintOf)).toEqual([
      "고를 자리마다 거기에 두면 어느 줄에 넷이 생기는지, 그 넷의 양쪽 끝이 다 비었는지 하나씩 세어 봐요.",
      "먼저 백이 꼭 막아야 하는 수인지 봐요. 그다음 백이 막는 돌까지 놓았다고 보고, K6에 두면 생기는 셋과 사를 다시 세어 봐요.",
      "막는 자리마다 백돌을 놓았다고 보고, J9에 두면 생기는 셋과 사를 다시 세어 봐요.",
    ]);
  });

  it("소개가 말한 두 까닭이 정답에 모두 나오고, 그 밖의 까닭은 없다", () => {
    expect(REVIVE_SET.summary).toContain("금지가 풀리는 까닭은 두 가지예요.");
    // closed·filled는 백이 막은 돌이 한 줄까지 막은 것, six는 새로 둔 돌 때문에 여섯이 된 것
    // (까닭이 판에서 맞는지는 expectReleased가 본다)
    const why = REVIVE_PUZZLES.flatMap((p) =>
      p.ask === "blocked" ? [] : [p.release.kind === "six" ? "여섯" : "백돌"],
    );
    expect(new Set(why)).toEqual(new Set(["백돌", "여섯"]));
  });

  it("소개는 열린 셋과 사를 함께 말한다: 열린 셋이 하나만 남아도 사가 둘이면 금지다", () => {
    expect(REVIVE_SET.summary).toContain(
      "열린 셋도 사도 둘 이상 생기지 않게 되면 3·3과 4·4 금지가 풀려요.",
    );
    // 5번 판의 J9: F5를 두기 전에는 3·3, 둔 뒤에는 열린 셋이 하나로 줄지만 사가 둘이라 4·4다
    const after = reviveStart(REVIVE_PUZZLES[4] as RevivePuzzle).board;
    const before = [...after];
    before[pointAt("F5")] = 0;
    expect(reasonAt(before, "J9")).toBe("3·3");
    expect(shapeAt(after, "J9").openThrees).toHaveLength(1);
    expect(reasonAt(after, "J9")).toBe("4·4");
  });

  it("정답이 아닌 보기마다 까닭이 있고, 물음·힌트는 정답 자리를 따로 말하지 않는다", () => {
    for (const p of REVIVE_PUZZLES) {
      expect(reviveWrong(p, p.answer)).toBeNull();
      for (const c of choicesOf(p).filter((name) => name !== p.answer))
        expect(reviveWrong(p, c)).toContain(c);
      // 물음에는 보기를 모두 자리 이름 차례로 적고, 그 밖에는 정답 자리가 없다
      const names = [...choicesOf(p)];
      expect(names).toEqual([...names].sort());
      expect(revivePrompt(p)).toContain(`${names.join("·")} 가운데`);
      expect(revivePrompt(p).replace(names.join("·"), "")).not.toContain(
        p.answer,
      );
      expect(reviveHint(p)).not.toContain(p.answer);
      expect(reviveChoices(p)).toMatch(
        new RegExp(`^고를 수 있는 자리는 ${names.join("·")}(이에요|예요)\\.$`),
      );
    }
  });

  it("고른 자리에 둔 판: 알아보기는 그대로, 고르기는 흑과 백이 받은 돌, 막은 뒤는 백 돌", () => {
    for (const p of REVIVE_PUZZLES) {
      const start = reviveStart(p);
      const done = reviveApply(p, start, pointAt(p.answer));
      const added = (done?.board ?? []).flatMap((c, i) =>
        c === start.board[i] ? [] : [`${c}${pointName(i)}`],
      );
      const reply =
        p.ask === "release"
          ? p.choices.find((c) => c.at === p.answer)?.reply
          : undefined;
      const expected = {
        blocked: [],
        block: [`2${p.answer}`],
        release: [`1${p.answer}`, `2${reply}`],
      }[p.ask];
      expect(added.sort()).toEqual(expected.sort());
      // 마지막 돌 표시는 백이 막은 돌에 있다
      expect(done?.last ?? null).toBe(
        p.ask === "blocked" ? null : pointAt(reply ?? p.answer),
      );
      expect(reviveApply(p, start, pointAt("A1"))).toBeNull();
    }
  });

  it("문제 번호는 다른 묶음과 겹치지 않고, 장면은 서로 다른 판에서 나왔다", () => {
    const others = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles.map((p) => p.id));
    expect(new Set([...others, ...REVIVE_IDS]).size).toBe(
      others.length + REVIVE_IDS.length,
    );
    const games = REVIVE_PUZZLES.map((p) =>
      p.from.split("/").slice(0, 3).join("/"),
    );
    expect(new Set([...games, "2-2/6/195"]).size).toBe(games.length + 1);
  });
});
