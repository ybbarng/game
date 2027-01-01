// 네 곳 끝내기(docs/25 7절): 네 곳 안에서 끝까지 읽어 정답이 하나뿐이고, 「양선수 → 흑의 선수 → 큰 후수」 차례와 같은지,
// 판 모양(누구 것도 아닌 빈 점은 네 곳에만, 처음 판에 단수인 돌 없음)과 화면 판정 흐름을 엔진으로 본다.
import {
  areaOwners,
  groupOf,
  neighbors,
  pointAt,
  pointName,
  solveEndgame,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import CHECKED from "./endgame-checked.json";
import { rightSpotWrong } from "./endgame-wrong";
import { koFree } from "./ko-free";
import { shapeKey } from "./puzzle-shape";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  endgameArea,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";
import {
  endgameSpots,
  explainSolved,
  falseSente,
  falseSenteText,
  fourLosses,
  isSente,
  largestElse,
  turnedPoints,
} from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

const set = (BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-four")?.puzzles ??
  []) as Endgame[];
const rows = set.map((p) => [p.id, p] as const);
const name = (at: number) => pointName(at, PUZZLE_SIZE);

describe("네 곳 끝내기: 판 모양", () => {
  it("문제가 여섯 개이고, 정답 둘레 모양이 판 대칭으로도 모두 다르며, 양선수·선수·후수부터인 판이 모두 있다", () => {
    expect(set).toHaveLength(6);
    const keys = set.map((p) =>
      shapeKey(puzzleState(p).board, PUZZLE_SIZE, solutionOf(p)),
    );
    expect(new Set(keys).size).toBe(set.length);
    const kinds = set.map((p) => {
      const mine = endgameSpots(p).find((s) => s.spot.includes(solutionOf(p)));
      return mine?.blackSente && mine.whiteSente
        ? "double"
        : mine?.blackSente
          ? "sente"
          : "gote";
    });
    expect(new Set(kinds)).toEqual(new Set(["double", "sente", "gote"]));
  });

  it("더 큰 후수가 있는데도 작은 선수부터인 판과, 단수가 되지만 선수가 아닌 곳부터 두면 틀리는 판이 있다", () => {
    const smallFirst = set.filter((p) => {
      const spots = endgameSpots(p);
      const mine = spots.find((s) => s.spot.includes(solutionOf(p)));
      return mine?.blackSente && spots.some((s) => s.size > mine.size);
    });
    const falseAtari = set.filter((p) =>
      endgameSpots(p).some(
        (s) =>
          s.mine.stones > 0 && !s.blackSente && !s.spot.includes(solutionOf(p)),
      ),
    );
    expect(smallFirst.length).toBeGreaterThanOrEqual(1);
    expect(falseAtari.length).toBeGreaterThanOrEqual(1);
  });

  it.each(rows)(
    "%s: 곳마다 크기는 해설이 부르는, 주인이 바뀌는 자리의 두 배다",
    (_id, p) => {
      const { board } = puzzleState(p);
      for (const s of endgameSpots(p))
        expect([s.label, 2 * turnedPoints(board, s.spot).length]).toEqual([
          s.label,
          s.size,
        ]);
    },
  );

  it.each(rows)(
    "%s: 해설이 적은 「다른 곳부터 두면」의 손해는 판 전체를 읽은 기록과 같다(3번만 표시된 곳 둘레에서 확정한 값)",
    (id, p) => {
      const record = CHECKED.puzzles.find((c) => c.id === id);
      expect(record?.whole === undefined).toBe(id === "endgame-four-3");
      const scores = new Map(
        (record?.whole ?? record?.settled)?.scores
          .split(", ")
          .map((s) => s.split(" ") as [string, string]),
      );
      const best = Number(scores.get(p.solution));
      const told = fourLosses(p).flatMap(({ labels, loss }) =>
        labels.map((label) => [label, loss] as const),
      );
      expect(told).toHaveLength(3);
      const spots = endgameSpots(p);
      for (const [label, loss] of told) {
        const move = spots.find((s) => s.label === label)?.move as number;
        expect([label, best - Number(scores.get(name(move)))]).toEqual([
          label,
          loss,
        ]);
      }
    },
  );

  it("큰 곳은 잡히는 백 돌부터, 선수로 보이는 단수는 왜 아닌지, 손해는 곳을 이어 말한다(15번)", () => {
    const p = set.find((x) => x.id === "endgame-four-15") as (typeof set)[0];
    const { board } = puzzleState(p);
    const lines = explainSolved(p, board, solutionOf(p), 1);
    expect(lines).toContain(
      "B는 흑이 먼저 두면 백 D7·D6이 잡혀요. 누가 먼저 두느냐에 따라 D7·D6·E6·F6 네 자리의 주인이 바뀌어 8점이에요.",
    );
    expect(lines).toContain(
      "B에서 흑이 E7에 두면 백 D7·D6이 단수예요. 하지만 백이 E6에 이어도 다시 단수라 그 돌은 살릴 수 없어요. 흑의 선수가 아니에요.",
    );
    expect(lines).toContain("A(F9), C(F4)나 D(D2)부터 두면 4점 손해예요.");
  });

  it.each(rows)(
    "%s: 정답 곳의 다른 자리에 두면 곳은 맞다고 알리고, 다른 곳이면 알리지 않는다",
    (_id, p) => {
      const answer = solutionOf(p);
      for (const spot of spotsOf(p))
        for (const at of spot)
          expect([name(at), rightSpotWrong(p, at) !== null]).toEqual([
            name(at),
            spot.includes(answer) && at !== answer,
          ]);
    },
  );

  it.each(rows)(
    "%s: 누구 것도 아닌 빈 점은 네 곳에만 있고, 흑 땅·백 땅이 따로 있으며, 처음 판에 단수인 돌이 없다",
    (_id, p) => {
      const { board } = puzzleState(p);
      const owners = areaOwners(board);
      const neutral = board
        .map((c, i) => (c === 0 && owners[i] === 0 ? i : -1))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      const spots = spotsOf(p);
      expect(spots).toHaveLength(4);
      expect(neutral).toEqual(spots.flat().sort((a, b) => a - b));
      expect(owners.filter((o) => o === 1).length).toBeGreaterThan(9);
      expect(owners.filter((o) => o === 2).length).toBeGreaterThan(9);
      for (let q = 0; q < board.length; q++)
        if (board[q])
          expect(groupOf(board, q).liberties.length).toBeGreaterThan(1);
    },
  );

  it.each(rows)(
    "%s: 흑의 가장 좋은 첫 수는 정답 하나뿐이고, 양선수 → 흑의 선수 → 큰 후수 차례로 고른 곳과 같다",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(
        solveEndgame(board, endgameArea(p), 1).best.map((m) =>
          m === null ? null : name(m),
        ),
      ).toEqual([p.solution]);
      const spots = endgameSpots(p);
      const double = spots.filter((s) => s.blackSente && s.whiteSente);
      const sente = spots.filter((s) => s.blackSente && !s.whiteSente);
      const pick =
        double.length > 0
          ? double
          : sente.length > 0
            ? sente
            : [...spots].sort((a, b) => b.size - a.size).slice(0, 1);
      expect(pick).toHaveLength(1);
      expect(pick[0]?.spot).toContain(solutionOf(p));
      // 선수가 없는 판은 백의 선수 자리도 없다(역끝내기 셈이 끼지 않는다)
      if (double.length + sente.length === 0)
        expect(spots.some((s) => s.whiteSente)).toBe(false);
    },
  );

  it.each(rows)(
    "%s: 흑이 선수(양선수)를 두면 백의 가장 좋은 수는 모두 단수가 된 돌을 잇는 자리다(해설의 「백이 받은 뒤 다시 흑 차례」)",
    (_id, p) => {
      const { board } = puzzleState(p);
      const mine = endgameSpots(p).find((s) => s.spot.includes(solutionOf(p)));
      if (!mine?.blackSente) return;
      const placed = tryPlace(board, solutionOf(p), 1);
      if (!placed.ok) throw new Error(placed.error);
      const best = solveEndgame(placed.board, endgameArea(p), 2).best;
      expect(best.length).toBeGreaterThan(0);
      for (const m of best) expect(mine.mine.replies).toContain(m);
    },
  );

  it.each(rows)(
    "%s: 네 곳을 합친 자리 안에서 어떤 차례로 두어도 같은 판이 다시 나오지 않는다(곳끼리 맞닿아 생기는 패도 없다)",
    (_id, p) => {
      const { board } = puzzleState(p);
      expect(koFree(board, spotsOf(p).flat())).toBe(true);
    },
  );
});

describe("네 곳 끝내기: 단수만 보고 선수로 부르지 않는다", () => {
  /** 2027-01-01에 뺀 문제. 두면 단수가 되는 곳을 모두 선수로 적어 해설이 틀렸다 */
  const old = (black: string, white: string, spots: string[][]): Endgame => ({
    id: "old",
    kind: "endgame",
    mode: "four",
    target: spots[0]?.[0] as string,
    solution: spots[0]?.[0] as string,
    black: black.split(" "),
    white: white.split(" "),
    spots,
  });
  /** 두면 단수가 되는 곳과, 그 가운데 정말 선수인 곳 */
  const labels = (p: Endgame) =>
    endgameSpots(p).map((s) => ({
      atari: [s.mine.stones > 0, s.theirs.stones > 0],
      sente: [s.blackSente, s.whiteSente],
    }));

  it("뺀 4번 C(E3): 백이 두면 흑이 단수지만, 흑이 이으면 백도 단수가 되어 이어야 하니 후수다", () => {
    const p = old(
      "F9 F8 G8 G7 F6 G6 F5 G5 F4 G4 D3 F3 G3 E2 F2 E1 F1",
      "D9 D8 E8 D7 E7 D6 E6 D5 E5 D4 E4 C3 C2 D1",
      [["E9"], ["F7"], ["E3"], ["D2"]],
    );
    expect(labels(p)[2]).toEqual({
      atari: [false, true],
      sente: [false, false],
    });
  });

  it("뺀 1번 A(D8): 백이 받지 않고 다른 큰 곳에 둬도 손해가 아니니 흑의 선수가 아니다", () => {
    const p = old(
      "C9 C8 C7 C6 D6 E6 D5 E5 D4 E4 D3 E3 D2 D1 E1",
      "D9 F9 E8 F7 F6 G6 F5 G5 F4 G4 G3 F2 G2 G1",
      [["D8", "D7", "E7"], ["F3"], ["E2"], ["F1"]],
    );
    const [a] = labels(p);
    expect(a?.atari[0]).toBe(true);
    expect(a?.sente[0]).toBe(false);
  });

  it("받지 않으면 4점을 더 잃고 남은 곳이 2점뿐이라고 해도, 받은 뒤 백도 이어야 하면 백의 선수가 아니다(「역끝내기냐 큰 후수냐」 7번 백 E8)", () => {
    const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
      (x) => x.id === "endgame-compare-7",
    ) as Endgame;
    const at = (name: string) => pointAt(name, PUZZLE_SIZE);
    const spot = ["E9", "E8", "E7"].map(at);
    const { board } = puzzleState(p);
    expect(isSente(board, spot, at("E8"), 2, 2)).toBe(false);
  });

  it("남은 가장 큰 곳은 그 곳 자신을 빼고 고른다", () => {
    expect([
      largestElse([2, 2, 2, 4], 3),
      largestElse([2, 2, 2, 4], 0),
    ]).toEqual([2, 4]);
  });

  it("흑이 두면 단수가 되지만 흑의 선수가 아닌 곳은, 받지 않을 때의 손해와 그보다 큰 곳을 들어 까닭을 말한다", () => {
    const p = set.find((x) =>
      endgameSpots(x).some((s) => s.mine.stones > 0 && !s.blackSente),
    ) as Endgame;
    const spots = endgameSpots(p);
    const s = spots.find((x) => x.mine.stones > 0 && !x.blackSente);
    if (!s) throw new Error("없음");
    const { board } = puzzleState(p);
    const others = spots.filter((x) => x !== s);
    const rest = Math.max(...others.map((x) => x.size));
    const why = falseSente(board, s.spot, 1, rest);
    expect(why?.why.kind).toBe("작은 위협");
    if (!why) return;
    const text = falseSenteText(s.label, why, others);
    expect(text).toContain(`${s.label}에서 흑이`);
    expect(text).toContain("이 판에서는 흑의 선수가 아니에요.");
    expect(explainSolved(p, board, solutionOf(p), 1)).toContain(text);
  });
});

describe("네 곳 끝내기: 셈하지 않고 쓰는 요령", () => {
  /** 곳마다 셈하지 않아도 보이는 것과 크기 */
  const looks = (p: Endgame) => {
    const { board } = puzzleState(p);
    return endgameSpots(p).map((s, i) => {
      const x = s.move % PUZZLE_SIZE;
      const y = Math.floor(s.move / PUZZLE_SIZE);
      const near = neighbors(s.move, PUZZLE_SIZE);
      const count = (stone: 0 | 1 | 2) =>
        near.filter((n) => board[n] === stone).length;
      const taken = (stone: 1 | 2) => {
        const placed = tryPlace(board, s.move, stone);
        return placed.ok ? placed.captured.length : 0;
      };
      const tight = (stone: 1 | 2) =>
        Math.min(
          9,
          ...near
            .filter((n) => board[n] === stone)
            .map((n) => groupOf(board, n).liberties.length),
        );
      return {
        right: s.spot.includes(solutionOf(p)),
        sente: s.blackSente,
        atari: s.mine.stones > 0,
        크기: s.size,
        "빈 점 수": s.spot.length,
        "이름 차례": i,
        줄: y,
        칸: x,
        "판 끝까지": Math.min(x, y, 8 - x, 8 - y),
        가운데까지: Math.max(Math.abs(x - 4), Math.abs(y - 4)),
        "닿은 흑 돌": count(1),
        "닿은 백 돌": count(2),
        "닿은 빈 점": count(0),
        "흑이 따내는 돌": taken(1),
        "백이 따내는 돌": taken(2),
        "닿은 흑의 활로": tight(1),
        "닿은 백의 활로": tight(2),
      };
    });
  };
  const all = set.map(looks);
  type Look = (typeof all)[number][number];
  const keys = Object.keys(all[0]?.[0] ?? {}).filter(
    (k): k is Exclude<keyof Look, "right" | "sente" | "atari"> =>
      !["right", "sente", "atari"].includes(k),
  );
  /** 고른 곳이 여럿이면 하나를 찍을 때의 기대값 */
  const hits = (pick: (spots: Look[]) => Look[]) =>
    all.reduce((n, spots) => {
      const got = pick(spots);
      return n + got.filter((s) => s.right).length / got.length;
    }, 0);

  it.each(keys.flatMap((k) => [[k, 1] as const, [k, -1] as const]))(
    "「%s」가 가장 큰(1)·작은(-1) 곳을 골라서는 3분의 2를 넘게 맞히지 못한다: %i",
    (k, sign) => {
      const rate = hits((spots) => {
        const top = Math.max(...spots.map((s) => s[k] * sign));
        return spots.filter((s) => s[k] * sign === top);
      });
      expect(rate / all.length).toBeLessThanOrEqual(2 / 3 + 1e-9);
    },
  );

  it.each([0, 1, 2, 3])(
    "늘 같은 이름 자리(%i)를 골라서는 3분의 2를 넘게 맞히지 못한다",
    (i) => {
      const rate = hits((spots) => [spots[i] as Look]);
      expect(rate / all.length).toBeLessThanOrEqual(2 / 3 + 1e-9);
    },
  );

  it("네 곳의 크기만 보고는, 합·차이를 어떻게 셈하고 어떤 문턱을 써도 3분의 2를 넘게 맞히지 못한다", () => {
    // 크기 넷이 이름 차례까지 같은 판끼리는 크기로 가를 수 없어, 그 가운데 가장 많은 정답 이름만큼만 맞는다
    const answers = new Map<string, number[]>();
    for (const spots of all) {
      const sizes = spots.map((s) => s.크기).join("/");
      const right = spots.findIndex((s) => s.right);
      answers.set(sizes, [...(answers.get(sizes) ?? []), right]);
    }
    const most = [...answers.values()].reduce(
      (n, xs) =>
        n +
        Math.max(...xs.map((x) => xs.filter((other) => other === x).length)),
      0,
    );
    expect(most / all.length).toBeLessThanOrEqual(2 / 3 + 1e-9);
  });

  const biggest = (spots: Look[]) => {
    const top = Math.max(...spots.map((s) => s.크기));
    return spots.filter((s) => s.크기 === top);
  };
  it.each([
    [
      "가장 큰 곳부터, 크기가 같으면 흑의 선수부터",
      (spots: Look[]) => {
        const big = biggest(spots);
        const sente = big.filter((s) => s.sente);
        return sente.length > 0 ? sente : big;
      },
    ],
    [
      "백 돌이 단수가 되는 곳부터, 없으면 가장 큰 곳부터",
      (spots: Look[]) => {
        const atari = spots.filter((s) => s.atari);
        return atari.length > 0 ? atari : biggest(spots);
      },
    ],
  ])("틀린 차례 「%s」로는 3분의 2를 넘게 맞히지 못한다", (_name, pick) => {
    expect(hits(pick) / all.length).toBeLessThanOrEqual(2 / 3 + 1e-9);
  });

  // 배운 것은 「선수면 크기와 상관없이 먼저」인데, 단수를 몇 점으로 쳐서 더하는 풀이가 기준(넷)을 넘는다.
  // 15번을 선수 없이 가장 큰 후수가 4점이고 단수가 되지만 선수가 아닌 2점짜리 곳이 있는 판으로 바꾸거나(그런 곳이 없으면 3점 이상에서
  // 모두 다섯이 된다), 13번을 양선수 2점에 후수 8점인 판으로 바꾸면 없어진다(docs/map.json 바둑 next)
  it("흑이 두면 백이 단수가 되는 곳에 몇 점을 더해 가장 큰 곳을 고르면, 이름 붙은 예외 말고는 넷까지만 맞힌다", () => {
    const found = Array.from({ length: 13 }, (_, plus) => {
      const rate = hits((spots) => {
        const value = (s: Look) => s.크기 + (s.atari ? plus : 0);
        const top = Math.max(...spots.map(value));
        return spots.filter((s) => value(s) === top);
      });
      return [`${plus}점`, rate] as const;
    });
    expect(Object.fromEntries(found.filter(([, n]) => n > 4))).toEqual({
      "2점": 4.5,
      "3점": 5,
      "4점": 5,
      "5점": 5,
      "6점": 4.5,
    });
  });
});

describe("네 곳 끝내기: 화면 판정", () => {
  it.each(rows)(
    "%s: 먼저 둘 곳(정답)에 두면 그 한 수로 풀리고 해설이 나온다. 다른 첫 수는 모두 틀린 것이다",
    (_id, p) => {
      const state = puzzleState(p);
      for (const at of spotsOf(p).flat())
        if (at !== solutionOf(p))
          expect(judgeMove(p, state, at, 0)).toBe("wrong");
      expect(judgeMove(p, state, solutionOf(p), 0)).toBe("solved");
      expect(
        explainSolved(p, state.board, solutionOf(p), 1).length,
      ).toBeGreaterThanOrEqual(2);
    },
  );
});
