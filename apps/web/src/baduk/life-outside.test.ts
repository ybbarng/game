// @vitest-environment node
/*
 * 사활 문제의 답이 정한 자리 밖까지 넣어도 하나인지 본다(docs/25 7절 「정한 자리 밖의 단수」).
 * 벽이 든든하면 안쪽만 읽은 life.test.ts의 판정이 판 전체에서도 맞다. 그렇지 않은 문제는 판 전체의 첫 수를 밖까지 읽는다.
 */
import { legalPoints, pointAt, pointName } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { type Fate, firmWalls, type Life, surely } from "./life-outside-suite";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { PUZZLE_SIZE, puzzleState, solutionOf } from "./study";

const lives = BADUK_PUZZLE_SETS.flatMap(
  (s): readonly BadukPuzzle[] => s.puzzles,
).filter((p): p is Life => p.kind === "life");
const lifeOf = (id: string) => {
  const found = lives.find((p) => p.id === id);
  if (!found) throw new Error(`${id} 문제가 없다`);
  return found;
};
const at = (name: string) => pointAt(name, PUZZLE_SIZE);

/**
 * 벽이 든든하지 않거나 떨어진 같은 편 돌이 밖에 있어(옥집 여덟) 밖까지 읽는 문제. 읽어 보니 모두 답이 하나다.
 * 차례는 문제 목록 차례다
 */
const READ_OUTSIDE = [
  ...["live-4", "live-5", "kill-1", "kill-7", "kill-8"],
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `false-eye-${n}`),
];
const DEPTH = 11;

describe("사활 문제의 정한 자리 밖", () => {
  it("벽이 든든하지 않은 문제는 아래에서 밖까지 읽는 문제뿐이다", () => {
    expect(lives.filter((p) => !firmWalls(p)).map((p) => p.id)).toEqual(
      READ_OUTSIDE,
    );
  });

  it.each(READ_OUTSIDE)(
    "%s: 판 전체의 첫 수를 밖까지 읽어도 정답만 목표를 이루고 다른 수는 모두 반대 결과다",
    (id) => {
      const p = lifeOf(id);
      const [right, wrong]: [Fate, Fate] =
        p.goal === "live" ? ["lives", "dies"] : ["dies", "lives"];
      const unproved = legalPoints(puzzleState(p)).filter(
        (first) =>
          !surely(p, first, first === solutionOf(p) ? right : wrong, DEPTH),
      );
      expect(unproved.map((l) => pointName(l, PUZZLE_SIZE))).toEqual([]);
    },
  );
});

/** 2027-01-02에 벽을 이으려고 더한 돌. 빼면 벽이 끊긴 예전 판이 된다 */
const LINKS: Record<string, readonly string[]> = {
  "live-9": ["B6", "G6", "H7"],
  "live-10": ["D6", "E7"],
  "live-11": ["E6"],
  "live-12": ["C6", "G6", "H7"],
  "live-13": ["E7"],
  "live-14": ["F6"],
  "kill-9": ["B7", "C6", "G6", "J7"],
  "kill-10": ["B7", "C6", "G6"],
  "kill-11": ["C6", "D7"],
};
const broken = (id: string, links = LINKS[id] ?? []): Life => {
  const p = lifeOf(id);
  const keep = (stones: readonly string[]) =>
    stones.filter((s) => !links.includes(s));
  return { ...p, black: keep(p.black), white: keep(p.white) };
};

describe("벽이 끊긴 예전 판", () => {
  it.each(Object.keys(LINKS))("%s: 이은 돌을 빼면 벽이 든든하지 않다", (id) => {
    expect(firmWalls(broken(id))).toBe(false);
  });

  it("두 눈 만들기 6번은 밖의 H7로 벽을 단수로 몰고, 백이 G6에 이으면 정답 자리를 차지해 살았다", () => {
    const old = broken("live-12", ["C6", "H7"]);
    const pushed = { ...old, black: [...old.black, "H7"] };
    expect(surely(pushed, at("E9"), "lives", 2)).toBe(true);
  });

  it("눈 빼앗기 4번은 정답을 둬도 잡는 길을 찾지 못했고, 벽을 이으면 찾는다", () => {
    const answer = at("A9");
    expect(surely(broken("kill-11"), answer, "dies", 8)).toBe(false);
    expect(surely(lifeOf("kill-11"), answer, "dies", 8)).toBe(true);
  });
});
