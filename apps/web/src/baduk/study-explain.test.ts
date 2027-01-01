// 바둑 문제 해설(study-explain.ts): 묶음 첫 문제는 개념을 풀어 쓰고, 뒤 문제는 같은 문장을 되풀이하지 않고 그 판의 사실을 짚는다.
// 처음 보는 독자 검토의 「해설이 문제마다 거의 같은 세 문장」 지적(2026-11-17)을 다시 받지 않게 본다.
import {
  areaOwners,
  type Board,
  groupOf,
  pointAt,
  pointName,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { puzzleState, solutionOf, spotSizesOf, spotsOf } from "./study";
import {
  endgameSpots,
  equalStakes,
  isFirstInSet,
  sameStakes,
  sharedRest,
  stakeOf,
} from "./study-explain";
import { solvedLines } from "./study-solved";

/** 판 위 자리 이름(「F6」) */
const POINT = /[A-HJ][1-9]/;

// 해설은 처음 묻는 시험 안에서 만들어 기억한다(모듈 맨 위에서 만들면 시험 시간에 잡히지 않는다, 고정 규칙 4절)
const made = new Map<string, string[]>();
const linesFor = (p: BadukPuzzle) => {
  const known = made.get(p.id);
  if (known) return known;
  const lines = solvedLines(p);
  made.set(p.id, lines);
  return lines;
};
const explained = BADUK_PUZZLE_SETS.map(
  (set) =>
    [
      set.id,
      () => set.puzzles.map((p) => ({ p, lines: linesFor(p) })),
    ] as const,
);

describe("바둑 해설 되풀이 줄이기", () => {
  it("묶음 첫 문제만 개념을 풀어 쓰는 문제다", () => {
    for (const set of BADUK_PUZZLE_SETS)
      expect(set.puzzles.map(isFirstInSet)).toEqual(
        set.puzzles.map((_, i) => i === 0),
      );
  });

  it.each(explained)(
    "%s: 같은 묶음의 두 문제가 같은 해설 문장을 쓰지 않는다",
    (_id, items) => {
      const owner = new Map<string, string>();
      const repeated: string[] = [];
      for (const { p, lines } of items())
        for (const line of new Set(lines)) {
          const first = owner.get(line);
          if (first && first !== p.id)
            repeated.push(`${first}·${p.id}: ${line}`);
          else owner.set(line, p.id);
        }
      expect(repeated).toEqual([]);
    },
  );

  it.each(explained)(
    "%s: 뒤 문제의 해설 문장은 모두 그 판의 자리를 짚는다(개념만 말하는 문장이 없다)",
    (_id, items) => {
      const general = items()
        .slice(1)
        .flatMap(({ p, lines }) =>
          lines.filter((l) => !POINT.test(l)).map((l) => `${p.id}: ${l}`),
        );
      expect(general).toEqual([]);
    },
  );
});

describe("뒤 문제 해설은 엔진으로 센 그 판의 사실이다", () => {
  const linesOf = (id: string) => {
    const p = BADUK_PUZZLE_SETS.flatMap((set) => set.puzzles).find(
      (x) => x.id === id,
    );
    return p ? linesFor(p) : [];
  };

  it("축이 막히면 장문: 축머리마다 깨는 쪽, 장문 자리가 백 돌·뻗을 두 자리와 어떻게 닿는지, 백이 뻗으면 흑이 막는 자리", () => {
    expect(linesOf("blocked-net-2")).toEqual([
      "F4에서 치면 D4 축머리에, E5에서 치면 F2 축머리에 백이 닿아 축이 깨져요.",
      "E4는 백 돌과는 대각선으로 한 칸 떨어져 있고, 백이 뻗을 두 자리 E5·F4에는 모두 붙어 있어요.",
      "백이 E5로 뻗으면 D5, F4로 뻗으면 G4에 두어 세 번 안에 따내요.",
    ]);
  });

  it("장문: 바로 단수를 치면 활로가 셋으로 느는 쪽과, 축으로 잡히지만 더 늦는 쪽", () => {
    expect(linesOf("net-9")[0]).toBe(
      "G6에서 바로 단수를 치면 백이 H6으로 뻗어 H5 백 돌과 이어지고, 활로가 셋으로 늘어요.",
    );
    expect(linesOf("net-5").slice(0, 2)).toEqual([
      "D7에서 바로 단수를 치면 백이 C8로 뻗어 활로가 셋으로 늘어요.",
      "C8에서 바로 단수를 치면 계속 단수를 쳐서 잡을 수 있지만, 네 번 안에는 따내지 못해요.",
    ]);
    expect(linesOf("net-4")[0]).toBe(
      "B4나 C3에서 바로 단수를 치면 계속 단수를 쳐서 잡을 수 있지만, 세 번 안에는 따내지 못해요.",
    );
  });

  it("환격: 백이 따낸 뒤 무리 크기와 하나뿐인 활로, 되따낸 돌 수", () => {
    expect(linesOf("snapback-2")).toEqual([
      "백이 A1에 두어 A2의 흑 한 점을 따내도, 백 네 점의 활로는 A2 하나뿐이에요.",
      "A2에 다시 두어, 내준 흑 돌 하나 대신 백 돌 4개를 되따냈어요.",
    ]);
  });

  it("큰 끝내기: 단수인 흑 돌을 잇는 곳이면 먼저 두는 편에 따라 살거나 따이는 흑 돌", () => {
    expect(linesOf("endgame-bigger-9")).toEqual([
      "A(F9)는 6점, B(E3)는 4점짜리예요.",
      "A에 흑이 두면 단수인 D9·E9 흑 돌을 이어 살리고, 백이 먼저 두면 그 돌을 따내요.",
      "흑이 F9에 두면 흑 점수가 1점 늘어 흑이 1점 이득이에요. 백이 먼저 두면 흑 점수는 2점 줄고, 백 점수는 3점 늘어 흑이 5점 손해예요. A는 1 + 5 = 6점, B는 3 + 1 = 4점이에요.",
    ]);
  });

  it("큰 끝내기: 두어도 바로 따내지 못하는 곳이면 걸린 돌과, 어디에 이어도 따내는 수순", () => {
    expect(linesOf("endgame-bigger-12")[1]).toBe(
      "B에 흑이 먼저 두면 흑 F3·F2 두 점이 살아요. 남은 F4·G3에는 백과 흑이 하나씩 둬요. 백이 먼저 두면 그 두 점이 잡혀요. 그 뒤 흑이 F4에 두면 백이 G3에, 흑이 G3에 두면 백이 F4에 두어 따내요.",
    );
    expect(linesOf("endgame-bigger-13")[1]).toBe(
      "B에 흑이 먼저 두면 백 C5·C4 두 점을 잡아요. 백이 C6에 두면 흑이 D5에, 백이 D5에 두면 흑이 C6에 두어 따내요. 백이 먼저 두면 그 두 점이 살고, 남은 C6·D5에는 흑과 백이 하나씩 둬요.",
    );
  });

  it("큰 끝내기: 걸린 돌 수가 같으면 주인이 바뀌는 자리 수를 견주고, 활로가 하나뿐인 돌은 이으면 몇 점을 따내는지 말한다", () => {
    expect(linesOf("endgame-bigger-14")).toEqual([
      "B(H2)는 6점, A(E7)는 4점짜리예요.",
      "B에 흑이 먼저 두면 흑 J2 한 점이 살고, 백이 먼저 두면 그 한 점이 잡혀요. 그 뒤 흑이 J1에 이으면 백이 G1에 두어 세 점을 따내요.",
      "흑이 H2에 두면 흑 점수가 1점 늘어 흑이 1점 이득이에요. 백이 먼저 두면 흑 점수는 2점 줄고, 백 점수는 3점 늘어 흑이 5점 손해예요. 1 + 5 = 6점이에요.",
      "잡히거나 살아나는 돌은 한 점씩으로 같지만, 누가 먼저 두느냐에 따라 주인이 바뀌는 자리가 B는 J2·H2·J1 세 곳, A는 F7·E7 두 곳이에요. 자리 하나가 2점이라 B는 3 × 2 = 6점, A는 2 × 2 = 4점이에요.",
    ]);
  });

  it("큰 끝내기: 주인이 바뀌는 자리로 견주는 말은 걸린 돌 수가 같고, 두 곳 모두 자리 수의 두 배가 크기일 때만 한다", () => {
    const sized = (id: string) => {
      const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
        (x) => x.id === id,
      );
      if (p?.kind !== "endgame") throw new Error(id);
      const { board } = puzzleState(p);
      const [a, b] = endgameSpots(p);
      if (!a || !b) throw new Error(id);
      return { board, a, b };
    };
    const { board, a, b } = sized("endgame-bigger-14");
    expect(sameStakes(board, b, a)).toMatch(
      /^잡히거나 살아나는 돌은 한 점씩으로/,
    );
    expect(sameStakes(board, { ...b, size: b.size - 1 }, a)).toBe("");
    expect(sameStakes(board, b, { ...a, size: a.size + 1 })).toBe("");
    // 걸린 돌이 두 점과 한 점
    const other = sized("endgame-bigger-12");
    expect(sameStakes(other.board, other.b, other.a)).toBe("");
    // 돌이 걸리지 않은 곳끼리는 같은 것으로 치지 않는다
    const bare = sized("endgame-sente-1");
    expect([bare.a, bare.b].map((s) => stakeOf(bare.board, s.spot))).toEqual([
      null,
      null,
    ]);
    expect(equalStakes(bare.board, [bare.a.spot, bare.b.spot])).toBe("");
  });

  it("큰 끝내기: 작은 곳에 빈 점이 여럿이면 흑의 이득이 나오는 자리를 부르고, 그 자리는 흑이 그곳에 둔 판에서 새로 흑 것이다", () => {
    expect(linesOf("endgame-bigger-13").at(-1)).toBe(
      "A(D9)는 흑이 먼저 두면 D9·C9·D8 세 점이 흑 것이 되어 흑이 3점 이득이에요. 백이 먼저 두면 흑이 1점 손해예요. 3 + 1 = 4점이에요.",
    );
    const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
      (x) => x.id === "endgame-bigger-13",
    );
    if (!p) throw new Error("endgame-bigger-13");
    const { board } = puzzleState(p);
    const put = tryPlace(board, pointAt("D9", 9), 1);
    if (!put.ok) throw new Error("D9");
    const before = areaOwners(board);
    const won = areaOwners(put.board).flatMap((who, at) =>
      who === 1 && before[at] !== 1 ? [pointName(at, 9)] : [],
    );
    expect(won.sort()).toEqual(["C9", "D8", "D9"]);
  });

  it("따내는 수순을 말한 문제마다, 걸린 쪽이 판 어디에 두어도(쉬어도) 그 돌은 따인다", () => {
    /** `owner` 차례에서 `held`가 벗어나지 못하는지: 어디에 두든 `catcher`가 바로, 또는 `more`수 안에 모두 따낸다 */
    const doomed = (
      board: Board,
      held: readonly number[],
      owner: Stone,
      more: number,
    ): boolean => {
      const catcher = owner === 1 ? 2 : 1;
      const boards = [board];
      board.forEach((c, at) => {
        const run = c === 0 ? tryPlace(board, at, owner) : null;
        if (run?.ok) boards.push(run.board);
      });
      return boards.every((now) =>
        [...new Set(held.flatMap((q) => groupOf(now, q).liberties))].some(
          (to) => {
            const take = tryPlace(now, to, catcher);
            if (!take.ok) return false;
            if (held.every((q) => take.captured.includes(q))) return true;
            return more > 0 && doomed(take.board, held, owner, more - 1);
          },
        ),
      );
    };
    const told: string[] = [];
    for (const p of BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles)) {
      if (
        p.kind !== "endgame" ||
        p.mode !== "bigger" ||
        !/두어 (\S+ 점을 )?따내요/.test(linesFor(p).join(" "))
      )
        continue;
      told.push(p.id);
      const { board } = puzzleState(p);
      const spot = spotsOf(p).find((s) => s.includes(solutionOf(p))) ?? [];
      const held = stakeOf(board, spot);
      if (!held) throw new Error(p.id);
      const catcher = held.kind === "잡는다" ? 1 : 2;
      const first = tryPlace(board, solutionOf(p), catcher);
      if (!first.ok) throw new Error(p.id);
      expect(
        doomed(first.board, held.stones, catcher === 1 ? 2 : 1, 1),
        p.id,
      ).toBe(true);
    }
    expect(told).toEqual([
      "endgame-bigger-14",
      "endgame-bigger-12",
      "endgame-bigger-13",
    ]);
  });

  it("남은 두 점에 하나씩 둔다는 말은, 누가 어디에 먼저 두어도 다른 하나가 상대 몫으로 남을 때만 한다", () => {
    const spotAt = (id: string, move: string) => {
      const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
        (x) => x.id === id,
      );
      if (p?.kind !== "endgame") throw new Error(id);
      const at = pointAt(move, 9);
      const spot = spotsOf(p).find((s) => s.includes(at));
      if (!spot) throw new Error(move);
      return [puzzleState(p).board, { move: at, spot }] as const;
    };
    expect(sharedRest(...spotAt("endgame-bigger-12", "G4"), 1)).toBe("F4·G3");
    expect(sharedRest(...spotAt("endgame-bigger-13", "D6"), 2)).toBe("C6·D5");
    // 백 두 점이 잡힌 뒤라 남은 두 점은 흑 몫이다
    expect(sharedRest(...spotAt("endgame-bigger-13", "D6"), 1)).toBeNull();
    // 막고 나면 안쪽 두 점이 모두 흑 집이다
    expect(sharedRest(...spotAt("endgame-bigger-13", "D9"), 1)).toBeNull();
    // 남는 빈 점이 없다
    expect(sharedRest(...spotAt("endgame-bigger-9", "F9"), 1)).toBeNull();
  });

  it("큰 끝내기: 흑의 이득과 손해를 더한 값이 그 곳의 크기다", () => {
    const { puzzles = [] } =
      BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-bigger") ?? {};
    for (const p of puzzles) {
      if (p.kind !== "endgame") throw new Error(p.id);
      const sizes = linesFor(p).flatMap((line) => {
        return [...line.matchAll(/(\d+) \+ (\d+) = (\d+)점/g)].map((sum) =>
          sum.slice(1).map(Number),
        );
      }) as [number, number, number][];
      for (const [up, down, size] of sizes) expect(up + down, p.id).toBe(size);
      // 이름을 붙인 셈은 그 곳의 크기로 끝난다
      const named = linesFor(p).flatMap((line) => [
        ...line.matchAll(/([AB])[은는] (\d+) ([+×]) (\d+) = (\d+)점/g),
      ]);
      for (const [, label, a, sign, b, size] of named) {
        const value =
          sign === "+" ? Number(a) + Number(b) : Number(a) * Number(b);
        const real = spotSizesOf(p)["AB".indexOf(label as string)];
        expect([p.id, label, value, Number(size)]).toEqual([
          p.id,
          label,
          real,
          real,
        ]);
      }
      // 첫 문제는 개념을 풀어 쓰느라, 걸린 돌 수가 같은 문제는 주인이 바뀌는 자리로 견주느라 큰 곳만 이 셈을 보인다
      const turned = linesFor(p).some((line) =>
        line.startsWith("잡히거나 살아나는 돌은"),
      );
      const all = [...spotSizesOf(p)].sort();
      expect(sizes.map((s) => s[2]).sort(), p.id).toEqual(
        isFirstInSet(p) || turned ? [Math.max(...all)] : all,
      );
    }
  });

  const fours = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
    p.kind === "endgame" && (p.mode === "four" || p.mode === "four-reverse")
      ? [p]
      : [],
  );

  it("네 곳 묶음: 맨 앞 줄은 정답부터 둔다는 결론과 그 까닭이다", () => {
    expect(linesOf("endgame-four-14")[0]).toBe(
      "선수가 없어 가장 큰 C(F5)부터 둬요.",
    );
    expect(linesOf("endgame-four-reverse-1")[0]).toBe(
      "흑이 먼저 두는 두 곳의 크기를 더하면 C(G5)부터 둘 때 10점, D(E2)부터 막을 때 8점이라 C부터 둬요.",
    );
    expect(linesOf("endgame-four-reverse-2")[0]).toBe(
      "흑이 먼저 두는 두 곳의 크기를 더하면 A(C8)부터 막을 때 12점, D(H3)부터 둘 때 10점이라 A부터 막아요.",
    );
    expect(fours).toHaveLength(12);
    for (const p of fours) {
      const [first = "", ...later] = linesFor(p);
      const right = endgameSpots(p).find((s) =>
        s.spot.includes(solutionOf(p)),
      )?.label;
      expect(first.match(/([A-D])(\(\S+\))?부터 (둬요|막아요)\./)?.[1]).toBe(
        right,
      );
      // 결론은 한 번만 말한다
      expect(later.join(" ")).not.toMatch(
        /부터 (둬요|막아요|뒀어요|막았어요)\./,
      );
    }
  });

  it("네 곳 묶음: 네 곳을 종류별로 묶은 줄은 곳마다 종류와 크기를 한 번씩 말한다", () => {
    expect(linesOf("endgame-four-13")[1]).toBe(
      "양선수는 2점짜리 A(E8)이고, 후수는 B(E5) 2점, C(F4) 2점, D(F1) 4점이에요.",
    );
    expect(linesOf("endgame-four-reverse-4")[1]).toBe(
      "백의 선수 자리는 4점짜리 C(H6)이고, 후수는 A(A8) 4점, B(F6) 6점, D(D4) 8점이에요.",
    );
    for (const p of fours) {
      const line = linesFor(p).find((l) =>
        /^(양선수|흑의 선수|백의 선수 자리|후수)[은는] /.test(l),
      );
      const said = (line ?? "").split("이고, ").flatMap((group) => {
        const kind = group.match(/^(.+?)[은는] /)?.[1];
        // 한 종류에 한 곳이면 「2점짜리 A(E8)」, 여럿이면 「B(E5) 2점, C(F4) 2점」
        const sizeFirst = [...group.matchAll(/(\d+)점짜리 ([A-D])\(/g)].map(
          (m) => [m[2], kind, Number(m[1])],
        );
        const nameFirst = [...group.matchAll(/([A-D])\(\S+\) (\d+)점/g)].map(
          (m) => [m[1], kind, Number(m[2])],
        );
        return [...sizeFirst, ...nameFirst];
      });
      const sizes = spotSizesOf(p);
      expect(said.sort(), p.id).toEqual(
        endgameSpots(p).map((s, i) => [
          s.label,
          s.blackSente && s.whiteSente
            ? "양선수"
            : s.blackSente
              ? "흑의 선수"
              : s.whiteSente
                ? "백의 선수 자리"
                : "후수",
          sizes[i],
        ]),
      );
    }
  });

  it("선수 끝내기: 백이 받는 자리와, 받은 사이 흑이 두는 남은 곳", () => {
    expect(linesOf("endgame-sente-11")).toEqual([
      "B(G2)에 두면 백 E1·F1·G1 세 점이 단수가 되어 백은 H1에 이어야 해요.",
      "두 곳 모두 2점짜리지만, A(E9)는 두어도 단수가 되는 백 돌이 없어 백이 받지 않아도 돼요. 그래서 후수예요.",
      "백이 받으면 흑 차례라 A(E9)까지 둬요.",
    ]);
  });

  it("역끝내기: 백이 두면 흑이 받는 자리, 흑이 먼저 막은 뒤 백·흑이 두는 곳(곳의 자리는 그림 이름을 붙인다)", () => {
    expect(linesOf("endgame-reverse-2")).toEqual([
      "백이 A(E6)에 두면 흑 한 점이 단수가 되어 흑은 F7에 이어야 해요.",
      "흑이 A에 먼저 막자 백은 B(E3)에 두고 흑이 C(E1)까지 둬, 세 곳 가운데 두 곳을 흑이 가졌어요.",
    ]);
  });

  it("양선수: 흑이 두면·백이 두면 받는 자리, 흑이 먼저 둔 뒤 남은 곳(그림 이름 글자와 좌표 글자가 섞이지 않게 이름을 붙인다)", () => {
    expect(linesOf("endgame-double-3")).toEqual([
      "B(D4)에 흑이 두면 백 한 점이 단수가 되어 백이 E3에, 백이 두면 흑 한 점이 단수가 되어 흑이 C5에 이어야 해요.",
      "흑이 먼저 두어 백이 E3에 받은 뒤 A(A4)까지 둬, 세 곳 가운데 두 곳을 흑이 가졌어요.",
    ]);
  });

  it("역끝내기냐 큰 후수냐(크기가 같은 후수 둘): 이어서 산 뒤 백도 받아야 하는 단수와, 이어도 살지 못하는 단수는 백의 선수가 아니다", () => {
    expect(linesOf("endgame-compare-7")).toEqual([
      "C(D2)부터 막으면 2 + 8 = 10점, A(E9)나 B(E5)부터 두면 8점이에요. 10점이 더 커서 C(D2)부터 막았어요. 끝까지 두면 흑이 9점 앞서요. A나 B부터 두면 7점만 앞서요.",
      "흑이 먼저 두는 곳의 크기를 더한 값이에요. C부터 막으면 백이 A(E9)에 두니 흑은 C와 B(E5)에 먼저 둬요. A나 B부터 두면 백이 C에 두고 흑이 받은 뒤 백이 남은 후수에도 두니, 흑은 한 곳에만 먼저 둬요.",
      "누가 먼저 두느냐에 따라 주인이 바뀌는 자리는 하나가 2점이에요. A(E9)는 E9·D8·E8·D7 네 자리라 8점, B(E5)는 E5·E4·F4·G4 네 자리라 8점, C(D2)는 D2 한 자리라 2점이에요. A에 흑이 먼저 두면 백 D8·D7을 잡고, 백이 먼저 두면 그 돌이 살아요.",
      "C는 백의 선수 자리예요. 백이 두면 흑 다섯 점이 단수가 되어 흑은 E1에 이어야 해요. 흑이 먼저 막으면 역끝내기예요.",
      "A에서 백이 E8에 두면 흑 F8·F7이 단수예요. 하지만 흑이 E7에 받으면 이번에는 백 D8·E8·D7이 단수라 백도 E9에 이어야 해요. 다시 흑 차례가 되니 백의 선수가 아니에요.",
      "B에서 백이 F5에 두면 흑 F4·G4가 단수예요. 하지만 흑이 E4에 이어도 다시 단수라 그 돌은 살릴 수 없어요. 백의 선수가 아니에요.",
    ]);
    // 이어도 살지 못하는 단수가 두 곳이면 까닭이 같아 한 줄로 묶는다
    expect(linesOf("endgame-compare-12").at(-1)).toBe(
      "B에서 백이 E4에, C에서 백이 D2에 두어도 흑 돌이 단수예요. 하지만 흑이 이어도 다시 단수라 그 돌은 살릴 수 없어요. 둘 다 백의 선수가 아니에요.",
    );
  });

  it("역끝내기냐 큰 후수냐(큰 후수부터): 곳마다 크기의 까닭과 받는 자리, 두 순서의 합, 끝난 점수", () => {
    expect(linesOf("endgame-compare-10")).toEqual([
      "C(B4)부터 막으면 2 + 4 = 6점, A(F6)부터 두면 8점이에요. 8점이 더 커서 A(F6)부터 뒀어요. 끝까지 두면 흑이 9점 앞서요. C부터 두면 7점만 앞서요. B부터 두면 5점만 앞서요.",
      "흑이 먼저 두는 곳의 크기를 더한 값이에요. C부터 막으면 백이 A(F6)에 두니 흑은 C와 B(J6)에 먼저 둬요. A부터 두면 백이 C에 두고 흑이 받은 뒤 백이 B에도 두니, 흑은 A에만 먼저 둬요.",
      "누가 먼저 두느냐에 따라 주인이 바뀌는 자리는 하나가 2점이에요. A(F6)는 D7·E7·E6·F6 네 자리라 8점, B(J6)는 H6·J6 두 자리라 4점, C(B4)는 B4 한 자리라 2점이에요. A에 흑이 먼저 두면 흑 D7·E7이 살고, 백이 먼저 두면 그 돌이 잡혀요.",
      "C는 백의 선수 자리예요. 백이 두면 흑 여섯 점이 단수가 되어 흑은 A5에 이어야 해요. 흑이 먼저 막으면 역끝내기예요.",
      "A에서 백이 F7에 두면 흑 D7·E7이 단수예요. 하지만 흑이 E6에 이어도 다시 단수라 그 돌은 살릴 수 없어요. 백의 선수가 아니에요.",
    ]);
  });

  it("역끝내기냐 큰 후수냐(역끝내기부터): 역끝내기 크기가 큰 후수보다 작아도 작은 후수를 더한 합이 커서 먼저 막는다", () => {
    expect(linesOf("endgame-compare-9")).toEqual([
      "C(C2)부터 막으면 6 + 4 = 10점, B(E6)부터 두면 8점이에요. 10점이 더 커서 C(C2)부터 막았어요. 끝까지 두면 흑이 1점 져요. B부터 두면 3점 져요. A부터 두면 7점 져요.",
      "흑이 먼저 두는 곳의 크기를 더한 값이에요. C부터 막으면 백이 B(E6)에 두니 흑은 C와 A(E9)에 먼저 둬요. B부터 두면 백이 C에 두고 흑이 받은 뒤 백이 A에도 두니, 흑은 B에만 먼저 둬요.",
      "누가 먼저 두느냐에 따라 주인이 바뀌는 자리는 하나가 2점이에요. A(E9)는 D9·E9 두 자리라 4점, B(E6)는 C6·D6·E6·C5 네 자리라 8점, C(C2)는 B3·C3·C2 세 자리라 6점이에요. B에 흑이 먼저 두면 백 C6·C5를 잡고, 백이 먼저 두면 그 돌이 살아요.",
      "C는 백의 선수 자리예요. 백이 두면 흑 일곱 점이 단수가 되어 흑은 B1에 이어야 해요. 흑이 먼저 막으면 역끝내기예요.",
      "A에서 백이 E9에 두면 흑 E8이 단수예요. 하지만 받지 않아도 많아야 4점 손해라, 흑은 더 큰 B(8점)나 C(6점)에 둬요. 이 판에서는 백의 선수가 아니에요.",
      "B에서 백이 E6에 두면 흑 E5가 단수예요. 하지만 흑이 D5에 받으면 이번에는 백 C6·C5가 단수라 백도 D6에 이어야 해요. 다시 흑 차례가 되니 백의 선수가 아니에요.",
    ]);
  });

  it("사활: 해설이 말한 활로는 말한 판의 활로다(조건이 없으면 정답을 둔 판, 「백이 E9에 두면」이면 백이 그 자리에 둔 판)", () => {
    const LIBERTY =
      /^(?:백이 (?<when>[A-HJ][1-9])에 두면 |눈 자리 안의 )(?<stones>[A-HJ1-9·]+) (?<color>[흑백]) 돌은 활로가 (?<lib>[A-HJ][1-9]) 하나/;
    const seen: string[] = [];
    for (const p of BADUK_PUZZLE_SETS.flatMap(
      (set): readonly BadukPuzzle[] => set.puzzles,
    )) {
      if (p.kind !== "life") continue;
      for (const line of linesFor(p).filter((l) => l.includes("활로가"))) {
        const said = LIBERTY.exec(line)?.groups;
        if (!said) throw new Error(`${p.id}: 읽지 못한 활로 문장 「${line}」`);
        const { board } = puzzleState(p);
        const told = said.when
          ? tryPlace(board, pointAt(said.when, 9), 2)
          : tryPlace(board, solutionOf(p), 1);
        if (!told.ok) throw new Error(`${p.id}: 둘 수 없는 수`);
        for (const name of (said.stones as string).split("·")) {
          const stone = pointAt(name, 9);
          expect(told.board[stone], `${p.id} ${name}`).toBe(
            said.color === "흑" ? 1 : 2,
          );
          expect(
            groupOf(told.board, stone).liberties.map((l) => pointName(l, 9)),
            `${p.id} 「${line}」`,
          ).toEqual([said.lib]);
        }
        seen.push(p.goal);
      }
    }
    expect(new Set(seen)).toEqual(new Set(["live", "kill"]));
  });

  it("두 눈 만들기: 급소에 두면 어느 돌을 따내며 눈 자리가 어디로 나뉘는지, 안에 남은 백 돌, 다른 자리에 두면 잡힌다", () => {
    expect(linesOf("live-4")).toEqual([
      "흑이 B8에 두면 B7 백 돌을 따내며 눈 자리가 A9·A8 두 칸과 B7 한 칸으로 나뉘어요.",
      "눈 자리 안의 B9 백 돌은 활로가 A9 하나뿐이라, 흑이 A9에 두면 따내요.",
      "백이 먼저 B8에 두면 남은 눈 자리가 A9·A8 두 칸뿐이라 두 눈으로 나눌 수 없어요.",
      "A9나 A8에 두면 흑이 잡혀요.",
    ]);
  });
});
