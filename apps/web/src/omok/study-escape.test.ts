// 「금지에서 빠져나오기(흑)」 문제(docs/60-curriculum-omok.md 3-3)를 본다.
// 무거운 증명(흑의 모든 첫 수를 양쪽 모든 수 읽기로 가르기, 자유 규칙과 견주기)은 bench(escape.strength.ts)가 돌려
// escape-proof.json에 남긴다. 여기서는 그 기록이 지금 문제·지금 소스로 만든 것인지와, 해설이 말하는 사실(어느 자리가 무슨
// 금지인지, 정답 뒤 그 자리가 4·3인지·거짓 금지인지)을 판에서 다시 센다. 틀린 생각(개념 짝)과 지름길도 본다.
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  pointAt,
  pointName,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { obj, topic } from "@/lib/josa";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { answersByWay, ESCAPE_WAYS, escapeScene, escapeWaysOf } from "./escape";
import { escapeSourceCount, escapeSourceHash } from "./escape-hash-suite";
import PROOF from "./escape-proof.json";
import { escapeKey } from "./escape-proof-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import {
  POINT_SHORTCUTS,
  POINT_TABLE,
  pointProblem,
  worstPointShortcut,
} from "./point-shortcut-suite";
import { ESCAPE_PUZZLES, OMOK_PUZZLE_SETS } from "./puzzles";
import { explainSolved, judgeMove, puzzleState } from "./study";

type Escape = (typeof ESCAPE_PUZZLES)[number];

const rows = ESCAPE_PUZZLES.map((p) => [p.id, p] as const);
const boardOf = (p: Escape): Cell[] => [...puzzleState(p).board];
const recordOf = (p: Escape) =>
  PROOF.puzzles.find((r) => r.key === escapeKey(escapeScene(p)));
const placed = (board: readonly Cell[], at: number, s: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = s;
  return next;
};

/**
 * 판에서 센 노림: 흑이 손을 빼면 백이 넷을 만들 자리(증명 기록의 `whiteFirsts`)와, 그 넷의 다섯 자리 가운데 백이 둔 판에서
 * 흑에게 금지인 자리. 정답을 보지 않고 정한다
 */
function aimsAndTargets(p: Escape): { aims: number[]; targets: number[] } {
  const board = boardOf(p);
  const aims = (recordOf(p)?.whiteFirsts ?? []).map(pointAt);
  const targets = [
    ...new Set(
      aims.flatMap((m) => {
        const after = placed(board, m, 2);
        return fivePoints(after, 2, "renju").filter(
          (x) => forbiddenReason(after, x, 1, "renju") !== null,
        );
      }),
    ),
  ];
  return { aims, targets };
}

/** 판 모양 열쇠: 돌의 자리를 여덟 대칭(돌리기·뒤집기)과 평행 이동으로 맞춘 것 가운데 가장 작은 글 */
function shapeKey(black: readonly string[], white: readonly string[]): string {
  const xy = (n: string) => {
    const at = pointAt(n);
    return [at % 15, Math.floor(at / 15)] as const;
  };
  const maps: ((x: number, y: number) => [number, number])[] = [
    (x, y) => [x, y],
    (x, y) => [-x, y],
    (x, y) => [x, -y],
    (x, y) => [-x, -y],
    (x, y) => [y, x],
    (x, y) => [-y, x],
    (x, y) => [y, -x],
    (x, y) => [-y, -x],
  ];
  return maps
    .map((f) => {
      const stones = [
        ...black.map((n) => [...f(...xy(n)), 1] as const),
        ...white.map((n) => [...f(...xy(n)), 2] as const),
      ];
      const mx = Math.min(...stones.map((s) => s[0]));
      const my = Math.min(...stones.map((s) => s[1]));
      return stones
        .map(([x, y, c]) => `${x - mx},${y - my},${c}`)
        .sort()
        .join(";");
    })
    .sort()[0] as string;
}

describe("문제 묶음", () => {
  it("6~10문제이고 모두 수 배우기 묶음에 있으며, 흑 차례이고 아무도 바로 다섯을 만들 수 없다", () => {
    expect(ESCAPE_PUZZLES.length).toBeGreaterThanOrEqual(6);
    expect(ESCAPE_PUZZLES.length).toBeLessThanOrEqual(10);
    const ids = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles.map((p) => p.id));
    for (const p of ESCAPE_PUZZLES) {
      expect(ids).toContain(p.id);
      const state = puzzleState(p);
      expect(state.board.filter((c) => c === 1).length).toBe(
        state.board.filter((c) => c === 2).length,
      );
      expect(fivePoints(state.board, 1, "renju")).toEqual([]);
      expect(fivePoints(state.board, 2, "renju")).toEqual([]);
    }
  });

  it("돌리기·뒤집기·옮기기로 같은 판은 묶음에 하나만 있다", () => {
    const keys = ESCAPE_PUZZLES.map((p) => shapeKey(p.black, p.white));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("빠져나오는 방법 셋(노린 자리 차지·꼴 바꾸기·거짓 금지)이 저마다 여러 문제의 정답에 나온다", () => {
    for (const way of ESCAPE_WAYS) {
      const count = ESCAPE_PUZZLES.filter(
        (p) => answersByWay(p, boardOf(p))[way].length > 0,
      ).length;
      expect(count, way).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("증명 기록(bench)", () => {
  it("기록이 지금 소스로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(escapeSourceCount()).toBe(4);
    expect(PROOF.source).toBe(escapeSourceHash());
  });

  it("기록이 지금 문제 모두를 차례대로 덮고, 어느 문제에도 걸림이 없다", () => {
    expect(PROOF.puzzles.map((r) => r.key)).toEqual(
      ESCAPE_PUZZLES.map((p) => escapeKey(escapeScene(p))),
    );
    expect(PROOF.puzzles.filter((r) => r.problems.length > 0)).toEqual([]);
  });

  it.each(rows)(
    "%s: 흑이 쉬면 렌주에서는 백이 두 수 안에, 자유 규칙에서는 정한 수 안에도 못 이기고, 지지 않는 수는 정답들뿐이며 나머지는 모두 진다",
    (_id, p) => {
      const r = recordOf(p);
      expect(r?.passWins).toBe(true);
      expect(r?.passWinsFree).toBe(false);
      expect(r?.renju.wins).toEqual([]);
      expect([...(r?.renju.holds ?? [])].sort()).toEqual([...p.answers].sort());
      expect(r?.renju.complete).toBe(true);
      expect(r?.renju.loses).toBe((r?.legal ?? 0) - p.answers.length);
    },
  );

  it.each(rows)(
    "%s: 문제의 노린 자리·금지 자리는 판에서 센 것 하나씩과 같다",
    (_id, p) => {
      const { aims, targets } = aimsAndTargets(p);
      expect(aims.map(pointName)).toEqual([p.aim]);
      expect(targets.map(pointName)).toEqual([p.target]);
    },
  );
});

describe("해설이 말하는 사실", () => {
  it.each(rows)(
    "%s: 백이 노린 자리에 두면 사가 되고, 그 다섯 자리는 흑에게 금지이며, 해설이 그 금지 이름을 말한다",
    (_id, p) => {
      const afterAim = placed(boardOf(p), pointAt(p.aim), 2);
      expect(fivePoints(afterAim, 2, "renju")).toEqual([pointAt(p.target)]);
      const reason = forbiddenReason(afterAim, pointAt(p.target), 1, "renju");
      expect(reason).not.toBeNull();
      expect(explainSolved(p)[0]).toContain(
        `${p.aim}에 두어 사를 만들어요. 그 사가 다섯이 되는 ${topic(p.target)} 흑에게 ${reason} 금지`,
      );
    },
  );

  it.each(rows)(
    "%s: 꼴 바꾸기 정답 뒤 금지 자리는 사 하나와 열린 셋(4·3), 거짓 금지 정답 뒤는 사 없이 열린 셋이 하나 이하다",
    (_id, p) => {
      const board = boardOf(p);
      const groups = answersByWay(p, board);
      expect(shapeAt(board, p.target).openThrees.length).toBeGreaterThanOrEqual(
        2,
      );
      for (const name of groups.reshape) {
        const shape = shapeAt(placed(board, pointAt(name), 1), p.target);
        expect(fourCount(shape), name).toBe(1);
        expect(shape.openThrees.length, name).toBeGreaterThanOrEqual(1);
      }
      for (const name of groups.pseudo) {
        const shape = shapeAt(placed(board, pointAt(name), 1), p.target);
        expect(fourCount(shape), name).toBe(0);
        expect(shape.openThrees.length, name).toBeLessThanOrEqual(1);
      }
      expect(groups.take).toEqual(p.answers.includes(p.aim) ? [p.aim] : []);
    },
  );

  it.each(rows)(
    "%s: 해설은 정답마다 그 방법 줄에 이름을 적고, 정답이 아닌 자리는 방법 줄에 적지 않는다",
    (_id, p) => {
      const text = explainSolved(p);
      const groups = answersByWay(p, boardOf(p));
      for (const way of ESCAPE_WAYS) {
        if (groups[way].length === 0) continue;
        expect(
          text.some((l) => l.startsWith(`${groups[way].join("·")}:`)),
        ).toBe(true);
      }
      const named = text
        .filter((l) => /^[A-O]\d+(·[A-O]\d+)*:/.test(l))
        .flatMap((l) => (l.split(":")[0] ?? "").split("·"));
      expect([...named].sort()).toEqual([...p.answers].sort());
    },
  );

  it.each(rows)(
    "%s: 노린 자리를 차지하는 수가 정답이 아니면, 그 수도 진다는 증명 기록이 있고 해설이 그것을 말한다",
    (_id, p) => {
      const text = explainSolved(p).join("\n");
      const said = text.includes(
        `${obj(p.aim)} 흑이 먼저 차지하는 첫째 방법은 이 판에서 통하지 않아요.`,
      );
      expect(said).toBe(!p.answers.includes(p.aim));
      if (said) expect(recordOf(p)?.renju.holds).not.toContain(p.aim);
    },
  );
});

describe("틀린 생각: 정답과 상관없이 정한 풀이는 정답을 고르지 못한다", () => {
  // 금지를 모르는 풀이: 흑에게 금지가 없는 규칙(자유)으로 생각한다. 그 규칙에서 이기는 수가 있으면 그 가운데, 없으면 버티는 수
  // 가운데 아무거나 고른다. 버티는 수는 정답들과 하나 더 찾을 때까지만 셌으니 맞힐 확률은 그보다 작거나 같다.
  const freeChance = (p: Escape): number => {
    const r = recordOf(p);
    const best = (r?.free.wins.length ?? 0) > 0 ? r?.free.wins : r?.free.holds;
    const hits = (best ?? []).filter((n) => p.answers.includes(n)).length;
    return best && best.length > 0 ? hits / best.length : 0;
  };

  it.each(rows)(
    "%s: 금지를 모르는 풀이는 정답을 늘 고르지는 못한다",
    (_id, p) => {
      expect(freeChance(p)).toBeLessThan(1);
    },
  );

  it("금지를 모르는 풀이는 묶음 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const hits = ESCAPE_PUZZLES.reduce((s, p) => s + freeChance(p), 0);
    expect(guessMissesEnough(hits, ESCAPE_PUZZLES.length)).toBe(true);
  });

  // 빠져나오는 방법을 모르는 풀이: 백의 노림은 보지만 세 방법 어느 것도 모른다. 방법 술어(`escapeWaysOf`)에 걸리지 않는 수만
  // 둔다. 정답은 모두 어느 한 방법에 걸리니, 이 풀이는 지는 수만 고른다.
  it.each(rows)(
    "%s: 정답은 모두 세 방법 가운데 하나 이상에 걸린다(방법을 모르면 못 푼다)",
    (_id, p) => {
      const { aims, targets } = aimsAndTargets(p);
      for (const name of p.answers)
        expect(
          escapeWaysOf(boardOf(p), pointAt(name), aims, targets).length,
          name,
        ).toBeGreaterThan(0);
    },
  );
});

describe("지름길", () => {
  it("정답 여럿을 세는 표는 공용 표와 이름이 같고, 정답이 하나면 공용 표와 같은 값을 낸다(두 정답이면 둘을 더한 값)", () => {
    expect(POINT_TABLE.names).toEqual(POINT_SHORTCUTS.names);
    const p = ESCAPE_PUZZLES[ESCAPE_PUZZLES.length - 1] as Escape;
    const problem = pointProblem(boardOf(p), p.answers.map(pointAt));
    const [a, b] = [0, problem.facts.length - 1];
    const one = POINT_SHORTCUTS.chances(problem.facts, a);
    expect([...POINT_TABLE.chances(problem.facts, [a])]).toEqual([...one]);
    const two = POINT_SHORTCUTS.chances(problem.facts, b);
    const both = POINT_TABLE.chances(problem.facts, [a, b]);
    for (let i = 0; i < both.length; i++)
      expect(both[i]).toBeCloseTo((one[i] as number) + (two[i] as number), 9);
  });

  it("자리 겉모습 지름길(빼기 두 번까지)과 같은 자리 이름은 묶음 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const problems = ESCAPE_PUZZLES.map((p) =>
      pointProblem(boardOf(p), p.answers.map(pointAt)),
    );
    const worst = worstPointShortcut(problems);
    expect(
      guessMissesEnough(worst.hits, problems.length),
      `${worst.name} ${worst.hits}`,
    ).toBe(true);
  });
});

describe("연습 판정", () => {
  it.each(rows)(
    "%s: 정답은 푼 것, 금지 자리 둘레의 지는 수는 틀린 것이다",
    (_id, p) => {
      const board = boardOf(p);
      for (const name of p.answers)
        expect(judgeMove(p, board, pointAt(name), 0)).toBe("solved");
      const near = fivePoints(placed(board, pointAt(p.aim), 2), 2, "renju");
      const asked = [
        ...near.flatMap((t) => {
          const [x, y] = [t % 15, Math.floor(t / 15)];
          return [-1, 0, 1].flatMap((dx) =>
            [-1, 0, 1].map((dy) => (y + dy) * 15 + x + dx),
          );
        }),
      ].filter(
        (at) =>
          at >= 0 &&
          at < 225 &&
          board[at] === 0 &&
          !p.answers.includes(pointName(at)) &&
          forbiddenReason(board, at, 1, "renju") === null,
      );
      expect(asked.length).toBeGreaterThan(0);
      for (const at of asked) expect(judgeMove(p, board, at, 0)).toBe("wrong");
    },
  );
});
