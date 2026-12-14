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

import {
  answersByWay,
  countWord,
  ESCAPE_WAYS,
  type EscapeWay,
  escapeScene,
  escapeWaysOf,
  escapeWrongText,
  targetReason,
} from "./escape";
import {
  escapeSourceCount,
  escapeSourceHash,
  trapSourceCount,
  trapSourceHash,
} from "./escape-hash-suite";
import PROOF from "./escape-proof.json";
import { AIM_MOVES, escapeKey, whiteFirstMoves } from "./escape-proof-suite";
import TRAP_PROOF from "./escape-trap-proof.json";
import { trapKey } from "./escape-trap-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import { playable } from "./forced-win-suite";
import {
  POINT_SHORTCUTS,
  POINT_TABLE,
  pointProblem,
  worstPointShortcut,
} from "./point-shortcut-suite";
import { ESCAPE_PUZZLES, OMOK_PUZZLE_SETS } from "./puzzles";
import { explainSolved, judgeMove, puzzleState, solutionOf } from "./study";

type Escape = (typeof ESCAPE_PUZZLES)[number];

const rows = ESCAPE_PUZZLES.map((p) => [p.id, p] as const);
const byId = (id: string): Escape => {
  const p = ESCAPE_PUZZLES.find((x) => x.id === id);
  if (!p) throw new Error(`${id} 문제가 없다`);
  return p;
};
const boardOf = (p: Escape): Cell[] => [...puzzleState(p).board];
const recordOf = (p: Escape) =>
  PROOF.puzzles.find((r) => r.key === escapeKey(escapeScene(p)));
const placed = (board: readonly Cell[], at: number, s: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = s;
  return next;
};

/**
 * 판에서 센 노림: 흑이 손을 빼면 백이 넷을 만들 자리(두 수 읽기로 판에서 센다. 증명 기록의 `whiteFirsts`와 같은지 아래에서 본다)와, 그 넷의 다섯 자리 가운데 백이 둔 판에서
 * 흑에게 금지인 자리. 정답을 보지 않고 정한다
 */
function aimsAndTargets(p: Escape): { aims: number[]; targets: number[] } {
  const board = boardOf(p);
  const aims = whiteFirstMoves(board, AIM_MOVES);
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

  it("목표 글은 증명한 수(백이 두는 횟수)만큼만 말한다", () => {
    const set = OMOK_PUZZLE_SETS.find((s) => s.id === "forbidden-escape");
    for (const p of ESCAPE_PUZZLES)
      expect(set?.prompt).toContain(
        `백이 ${countWord(p.within)} 번 두는 동안 다섯을 만들지 못하게`,
      );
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
    expect(trapSourceCount()).toBe(4);
    expect(TRAP_PROOF.source).toBe(trapSourceHash());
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
      expect(recordOf(p)?.whiteFirsts).toEqual([p.aim]);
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

  it.each(rows.filter(([, p]) => targetReason(p, boardOf(p)) === "3·3"))(
    "%s: 금지 자리가 3·3이면 꼴 바꾸기 정답 뒤 그 자리는 사 하나와 열린 셋(4·3), 거짓 금지 정답 뒤는 사 없이 열린 셋이 하나 이하다",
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

  it.each(rows.filter(([, p]) => targetReason(p, boardOf(p)) === "장목"))(
    "%s: 금지 자리가 장목이면 흑이 둘 수 있는 어느 수 뒤에도 흑 줄이 여섯 이상으로 남고, 정답은 노린 자리 차지뿐이며 해설이 그 까닭을 말한다",
    (_id, p) => {
      const board = boardOf(p);
      for (const r of playable(board, 1, "renju")) {
        if (r === pointAt(p.target)) continue;
        const shape = shapeAt(placed(board, r, 1), p.target);
        expect(shape.longest, pointName(r)).toBeGreaterThanOrEqual(6);
        expect(shape.five, pointName(r)).toEqual([]);
      }
      expect(p.answers).toEqual([p.aim]);
      expect(explainSolved(p)[1]).toContain(
        `흑이 어디에 두어도 ${p.target}의 금지는 풀리지 않아요.`,
      );
    },
  );

  it("묶음에 금지 자리가 3·3이 아닌 문제(장목)가 있다", () => {
    const reasons = ESCAPE_PUZZLES.map((p) => targetReason(p, boardOf(p)));
    expect(reasons).toContain("장목");
  });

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
    "%s: 함정(방법에 맞는데 지는 수)은 방법 술어가 붙은 수 가운데 정답이 아닌 것 모두이고, 증명 기록에서 모두 진다",
    (_id, p) => {
      const board = boardOf(p);
      const { aims, targets } = aimsAndTargets(p);
      const misled = playable(board, 1, "renju")
        .filter((at) => escapeWaysOf(board, at, aims, targets).length > 0)
        .map(pointName)
        .filter((n) => !p.answers.includes(n));
      expect(p.traps.map((t) => t.at).sort()).toEqual(misled.sort());
      for (const t of p.traps)
        expect(recordOf(p)?.renju.holds).not.toContain(t.at);
    },
  );

  it.each(rows)(
    "%s: 함정 증명 기록이 지금 문제·지금 소스로 만든 것이고, 함정마다 백이 적어 둔 첫 수로 적어 둔 수 안에 반드시 이긴다",
    (_id, p) => {
      const r = TRAP_PROOF.puzzles.find(
        (x) =>
          x.key ===
          trapKey({
            id: p.id,
            black: p.black,
            white: p.white,
            within: p.within,
            traps: p.traps,
          }),
      );
      expect(r?.problems).toEqual([]);
      expect(r?.traps).toEqual(p.traps.map((t) => ({ ...t })));
      for (const t of p.traps) {
        expect(t.within).toBeGreaterThanOrEqual(2);
        expect(t.within).toBeLessThanOrEqual(p.within);
      }
    },
  );

  it.each(rows.filter(([, p]) => p.traps.length > 0))(
    "%s: 해설은 함정을 모두 적고, 대표 함정 뒤 백의 첫 수와 그 수가 만드는 사의 다섯 자리를 말한다",
    (_id, p) => {
      const [rep] = p.traps;
      const line = explainSolved(p).find((l) =>
        l.includes("빠져나오는 방법에 맞지만 져요"),
      );
      expect(line).toContain(p.traps.map((t) => t.at).join("·"));
      expect(line).toContain(`흑이 ${rep?.at}에 두면`);
      expect(line).toContain(`백이 ${rep?.white}에 두면`);
      const after = placed(
        placed(boardOf(p), pointAt(rep?.at ?? ""), 1),
        pointAt(rep?.white ?? ""),
        2,
      );
      const fives = fivePoints(after, 2, "renju").map(pointName);
      if (fives.length === 1)
        expect(line).toContain(`흑은 ${obj(fives[0] ?? "")} 막아야`);
      if (fives.length === 0) expect(line).toContain("흑이 어떻게 받아도");
      expect(line).toContain(`많아야 ${countWord(rep?.within ?? 0)} 번`);
    },
  );

  it.each(rows)(
    "%s: 함정을 두면 틀림 글이 백의 이기는 첫 수를 짚고, 다른 지는 수는 짚지 않는다",
    (_id, p) => {
      for (const t of p.traps)
        expect(escapeWrongText(p, pointAt(t.at))).toBe(
          `빠져나오는 방법에 맞는 수지만, 백이 ${t.white}에 두면 ${countWord(t.within)} 번 안에 다섯을 만들어요.`,
        );
      const other = playable(boardOf(p), 1, "renju")
        .map(pointName)
        .find(
          (n) => !p.answers.includes(n) && !p.traps.some((t) => t.at === n),
        );
      expect(escapeWrongText(p, pointAt(other ?? ""))).toBe(
        `그 수를 두면 백이 ${countWord(p.within)} 번 안에 다섯을 만들어요.`,
      );
    },
  );

  it("묶음 소개 글은 방법에 맞아도 백이 다른 곳에 새 사를 만들 수 있으니 백의 다음 수까지 읽으라고 말한다", () => {
    const set = OMOK_PUZZLE_SETS.find((s) => s.id === "forbidden-escape");
    expect(set?.summary).toContain(
      "방법에 맞는 수라도 백이 다른 곳에 새 사를 만들어 이길 수 있어요. 그 수 뒤에 백이 어디에 둘지까지 읽어 봐요.",
    );
    expect(ESCAPE_PUZZLES.some((p) => p.traps.length > 0)).toBe(true);
  });
});

describe("틀린 생각: 정답과 상관없이 정한 풀이는 정답을 고르지 못한다", () => {
  // 금지를 모르는 풀이: 흑에게 금지가 없는 규칙(자유)으로 생각한다. 그 규칙에서 이기는 수가 있으면 그 가운데, 없으면 버티는 수
  // 가운데 아무거나 고른다. 이기는 수는 기록에 모두 있다. 버티는 수는 기록이 정답들과 하나 더까지만 세었으니(나머지를 다 세면
  // 수 시간이 든다), 버티는 수 가운데 고르는 문제는 맞힐 확률의 위쪽 끝(정답 수 ÷ 센 버티는 수)으로 센다. 그 위쪽 끝으로도
  // 기준을 지키면 다 세어도 결론은 같다.
  const freeChance = (p: Escape): number => {
    const r = recordOf(p);
    const best = (r?.free.wins.length ?? 0) > 0 ? r?.free.wins : r?.free.holds;
    const hits = (best ?? []).filter((n) => p.answers.includes(n)).length;
    return best && best.length > 0 ? hits / best.length : 0;
  };

  it.each(rows.filter(([, p]) => (recordOf(p)?.free.wins.length ?? 0) > 0))(
    "%s: 자유 규칙에서 이기는 수가 있는 문제: 금지를 모르는 풀이가 고르는 이기는 수가 모두 정답은 아니다",
    (_id, p) => {
      expect(freeChance(p)).toBeLessThan(1);
    },
  );

  it("금지를 모르는 풀이는 버티는 수를 다 세지 않은 위쪽 끝으로 세어도 묶음 문제의 3분의 2 넘게 맞히지 못한다", () => {
    const hits = ESCAPE_PUZZLES.reduce((s, p) => s + freeChance(p), 0);
    expect(guessMissesEnough(hits, ESCAPE_PUZZLES.length)).toBe(true);
  });

  // 아래 풀이는 모두 무엇을 고르는지 정해져 있고, 정답을 묶는 술어(`escapeWaysOf`)와 따로 짠 술어로 고른다. 판의 둘 수 있는
  // 수마다 돌 모양을 직접 세는 도우미(`shapeAt`)로 방법을 붙인다.
  // - 노린 자리 차지: 두 수 읽기로 센 백의 사 자리에 둔다
  // - 꼴 바꾸기: 그 수 뒤 금지 자리가 금지가 아니고, 거기 흑을 두면 사가 하나 이상 생긴다
  // - 거짓 금지: 그 수 뒤 금지 자리가 금지가 아니고, 거기 흑을 두어도 사가 생기지 않는다
  const labelled = (p: Escape) => {
    const board = boardOf(p);
    const { aims } = aimsAndTargets(p);
    const target = pointAt(p.target);
    return playable(board, 1, "renju").map((at) => {
      const ways: EscapeWay[] = [];
      if (aims.includes(at)) ways.push("take");
      const after = placed(board, at, 1);
      if (at !== target && forbiddenReason(after, target, 1, "renju") === null)
        ways.push(
          fourCount(shapeAt(after, p.target)) >= 1 ? "reshape" : "pseudo",
        );
      return { at: pointName(at), ways };
    });
  };
  const chanceOf = (picks: readonly string[], p: Escape) =>
    picks.length === 0
      ? 0
      : picks.filter((n) => p.answers.includes(n)).length / picks.length;
  /** 방법을 다 아는 풀이: 세 방법 가운데 하나에 걸리는 수 가운데 아무거나 */
  const knowsAll = (p: Escape) =>
    chanceOf(
      labelled(p)
        .filter((m) => m.ways.length > 0)
        .map((m) => m.at),
      p,
    );
  /** 방법 `way`만 모르는 풀이: 다른 방법에 걸리는 수 가운데 아무거나(그런 수가 없으면 고를 것이 없어 못 맞힌다) */
  const missesOnly = (p: Escape, way: EscapeWay) =>
    chanceOf(
      labelled(p)
        .filter((m) => m.ways.some((w) => w !== way))
        .map((m) => m.at),
      p,
    );
  /**
   * 「백 사의 줄을 미리 막는다」: 금지 자리를 막을 수 없으니, 백이 다섯을 만들 줄을 미리 막는다. 노린 자리와 금지 자리를 지나는
   * 줄에서 그 둘을 품고 흑 돌이 없는 다섯 칸(백이 다섯을 만들 수 있는 칸)의 빈칸 가운데 흑이 둘 수 있는 자리 아무거나에 둔다.
   * 노린 자리도 들어간다
   */
  const lineCells = (p: Escape): string[] => {
    const board = boardOf(p);
    const [ax, ay] = [pointAt(p.aim) % 15, Math.floor(pointAt(p.aim) / 15)];
    const [tx, ty] = [
      pointAt(p.target) % 15,
      Math.floor(pointAt(p.target) / 15),
    ];
    const [dx, dy] = [Math.sign(tx - ax), Math.sign(ty - ay)];
    const at = (k: number) => {
      const [x, y] = [ax + k * dx, ay + k * dy];
      return x < 0 || x > 14 || y < 0 || y > 14 ? -1 : y * 15 + x;
    };
    const t = [...Array(9).keys()]
      .map((i) => i - 4)
      .find((k) => at(k) === pointAt(p.target)) as number;
    const legal = playable(board, 1, "renju");
    const cells = new Set<string>();
    for (let s = -4; s <= 0; s++) {
      const window = [0, 1, 2, 3, 4].map((i) => at(s + i));
      if (!window.includes(pointAt(p.aim)) || !window.includes(at(t))) continue;
      if (window.some((q) => q < 0 || board[q] === 1)) continue;
      for (const q of window)
        if (board[q] === 0 && legal.includes(q)) cells.add(pointName(q));
    }
    return [...cells];
  };
  const blocksLine = (p: Escape) => chanceOf(lineCells(p), p);

  it("방법을 다 아는 풀이도 정답을 늘 고르지는 못한다: 방법에 걸리는데 지는 수가 있다(8번의 노린 자리 L5 등)", () => {
    const chances = ESCAPE_PUZZLES.map(knowsAll);
    expect(chances.map((c) => Math.round(c * 1000) / 1000)).toEqual(
      KNOWS_ALL_CHANCES,
    );
    const eighth = byId("forbidden-escape-8");
    expect(labelled(eighth).find((m) => m.at === eighth.aim)?.ways).toEqual([
      "take",
    ]);
    expect(eighth.answers).not.toContain(eighth.aim);
  });

  it.each(
    ESCAPE_WAYS.flatMap((way) => rows.map(([id, p]) => [id, way, p] as const)),
  )(
    "%s: %s 방법만 모르는 풀이는, 정답에 다른 방법이 있으면 맞힐 수 있고 정답이 모두 그 방법이면 못 맞힌다",
    (_id, way, p) => {
      const groups = answersByWay(p, boardOf(p));
      const others = ESCAPE_WAYS.filter(
        (w) => w !== way && groups[w].length > 0,
      );
      if (others.length > 0) expect(missesOnly(p, way)).toBeGreaterThan(0);
      else expect(missesOnly(p, way)).toBe(0);
    },
  );

  it.each(rows)(
    "%s: 따로 짠 술어(돌 모양을 직접 셈)가 정답마다 매긴 방법이 해설의 묶음(escapeWaysOf)과 같다",
    (_id, p) => {
      const g = answersByWay(p, boardOf(p));
      const byShape = labelled(p);
      for (const name of p.answers)
        expect(byShape.find((m) => m.at === name)?.ways, name).toEqual(
          ESCAPE_WAYS.filter((w) => g[w].includes(name)),
        );
    },
  );

  it("정답이 모두 한 방법뿐이라 그 방법만 모르면 못 푸는 문제가 있다(8번, 꼴 바꾸기)", () => {
    const eighth = byId("forbidden-escape-8");
    expect(missesOnly(eighth, "reshape")).toBe(0);
    expect(missesOnly(eighth, "take")).toBeGreaterThan(0);
  });

  it("「백 사의 줄을 미리 막는다」는 풀이(노린 자리 포함)는 묶음 문제의 3분의 2 넘게 맞히지 못한다", () => {
    // 9번(장목)은 백 줄의 빈칸이 노린 자리뿐이라 이 풀이가 맞힌다
    const chances = ESCAPE_PUZZLES.map(blocksLine);
    expect(chances.map((c) => Math.round(c * 1000) / 1000)).toEqual([
      0.333, 0.5, 0.5, 0.25, 0.5, 0.25, 0.5, 0, 1,
    ]);
    expect(
      guessMissesEnough(
        chances.reduce((s, c) => s + c, 0),
        ESCAPE_PUZZLES.length,
      ),
    ).toBe(true);
  });
});

/** 문제마다 방법별 정답 수(노린 자리 차지·꼴 바꾸기·거짓 금지). 판이나 술어가 바뀌면 다시 센다 */
const WAY_COUNTS: [number, number, number][] = [
  [1, 6, 4],
  [1, 6, 2],
  [1, 6, 1],
  [1, 7, 0],
  [1, 7, 0],
  [1, 1, 3],
  [1, 2, 0],
  [0, 1, 0],
  [1, 0, 0],
];

describe("갈래: 방법별 정답 수", () => {
  it("문제마다 방법별 정답 수가 적어 둔 값과 같다(한 방법만 모르는 풀이가 무엇으로 푸는지 정해 둔다)", () => {
    expect(
      ESCAPE_PUZZLES.map((p) => {
        const g = answersByWay(p, boardOf(p));
        return [g.take.length, g.reshape.length, g.pseudo.length];
      }),
    ).toEqual(WAY_COUNTS);
  });
});

/** 방법을 다 아는 풀이의 정답률(문제마다, 천분의 일까지). 판이나 술어가 바뀌면 다시 센다 */
const KNOWS_ALL_CHANCES: number[] = [1, 1, 1, 0.889, 1, 0.417, 0.333, 0.143, 1];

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

describe("힌트·정답 보기 자리", () => {
  it.each(rows)(
    "%s: 노린 자리가 정답이면 그 자리, 아니면 꼴 바꾸기(없으면 거짓 금지) 첫 정답을 보인다",
    (_id, p) => {
      const g = answersByWay(p, boardOf(p));
      const lead = p.answers.includes(p.aim)
        ? p.aim
        : (g.reshape[0] ?? g.pseudo[0]);
      expect(pointName(solutionOf(p))).toBe(lead);
    },
  );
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
          // 두 칸 안(9번 장목 판은 금지 자리 바로 둘레가 다 차 있다)
          const near = [-2, -1, 0, 1, 2];
          return near.flatMap((dx) =>
            near
              .filter(() => x + dx >= 0 && x + dx < 15)
              .map((dy) => (y + dy) * 15 + x + dx),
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
