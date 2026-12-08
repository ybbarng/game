// 룩 끝내기 「루세나 자리에서 이기기」 단원(rook-lesson.ts)과 연습. 글이 말하는 자리·사실을 판에서 다시 세고,
// 연습 판이 강의가 말하는 루세나 자리인지 본다. 강의 범위 490판(거울 포함) 모두에서 방법이 이기는지는 bench(`chess-ai` `rook-ending.strength.ts`).
import {
  attackedBy,
  inCheckSide,
  kingDistance,
  lucenaDefense,
  lucenaDefinition,
  lucenaMove,
  lucenaVerdict,
  playRook,
  proveLucena,
  type RookEnding,
  rankFor,
  rookKey,
  rookMoves,
  rookOutcome,
  toRookEnding,
} from "@game/chess-ai";
import { parseFen, squareAt, squareName } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  blackReply,
  drillBoard,
  drillGuide,
  drillPlayed,
  ENDGAME_LIMIT,
  ENDGAME_SETS,
  endgamePages,
  judgeDrill,
  lucenaEnding,
  methodSteps,
} from "./endgame";

const fromFen = (fen: string): RookEnding => {
  const pos = parseFen(fen);
  const s = toRookEnding(pos.board, pos.turn);
  if (!s) throw new Error(`룩 끝내기 판이 아니다: ${fen}`);
  return s;
};

const pages = endgamePages("LU");
const pageOf = (title: string) => {
  const page = pages.find((p) => p.title === title);
  if (!page?.fen) throw new Error(`그림 있는 쪽이 없다: ${title}`);
  return { page, s: fromFen(page.fen) };
};

const set = ENDGAME_SETS.find((s) => s.piece === "LU");
if (!set) throw new Error("루세나 묶음이 없다");

/** 칸 이름으로 수를 둔다 */
const play = (s: RookEnding, move: string) => {
  const [from, to] = move.split("-") as [string, string];
  return playRook(s, { from: squareAt(from), to: squareAt(to) });
};

/** 루세나 자리의 다섯 가지(강의 「루세나 자리」 쪽)를 판에서 센다. 흑 킹 쪽은 a쪽이어도 된다 */
function lucenaShape(s: RookEnding) {
  const pf = s.p & 7;
  const side = Math.sign((s.bk & 7) - pf);
  const between = (f: number) =>
    (f - pf) * side > 0 && ((s.bk & 7) - f) * side > 0;
  return {
    pawnOnSeventh: rankFor("w", s.p) === 7 && pf > 0 && pf < 7,
    kingOnQueeningSquare: s.wk === s.p - 8,
    blackKingOnEighthTwoFilesAway:
      rankFor("w", s.bk) === 8 && Math.abs((s.bk & 7) - pf) >= 2,
    rookOnFirstBetween: rankFor("w", s.wr) === 1 && between(s.wr & 7),
    blackRookBesidePawnFarSide: (s.br & 7) === pf - side,
    whiteToMove: s.turn,
  };
}

const SHAPE = {
  pawnOnSeventh: true,
  kingOnQueeningSquare: true,
  blackKingOnEighthTwoFilesAway: true,
  rookOnFirstBetween: true,
  blackRookBesidePawnFarSide: true,
  whiteToMove: "w",
};

describe("루세나 단원 그림", () => {
  it.each(pages.filter((p) => p.fen).map((p) => [p.title, p] as const))(
    "%s: 백 차례이고 흑이 체크가 아니며, 초록 고리 수가 그 판에서 방법이 고르는 단계의 수다",
    (_t, page) => {
      const s = fromFen(page.fen as string);
      expect(s.turn).toBe("w");
      expect(inCheckSide(s, "b")).toBe(false);
      if (!page.shows) return;
      for (const tie of ["first", "last"] as const) {
        const g = lucenaMove(s, tie);
        expect(
          g && { from: squareName(g.from), to: squareName(g.to), rule: g.rule },
        ).toEqual(page.shows);
      }
    },
  );

  it("「방법」 쪽의 단계는 lucenaMove의 단계 열셋이 코드와 같은 차례다(룩 살리기·그 밖에는 방법을 벗어난 뒤에만 쓰인다고 밝힌다)", () => {
    const steps = methodSteps("LU");
    expect(steps.map((s) => s.rule)).toEqual([
      "queen",
      "capture",
      "bridge",
      "dodge",
      "down",
      "under",
      "shield",
      "rescue",
      "up",
      "cut",
      "fourth",
      "out",
      "wait",
    ]);
    for (const rule of ["rescue", "wait"])
      expect(steps.find((s) => s.rule === rule)?.text).toContain(
        "루세나 자리에서 방법대로 두면 이 단계는 쓰이지 않고",
      );
  });

  it("「루세나 자리」 ⑤: 강의 범위에 흑 룩이 8번째 가로줄인 판은 없고, 그 자리(a8)면 내 킹(b8)이 체크를 받는다", () => {
    expect(lucenaDefinition().filter((s) => rankFor("w", s.br) === 8)).toEqual(
      [],
    );
    const { s } = pageOf("루세나 자리");
    expect(inCheckSide({ ...s, br: squareAt("a8") }, "w")).toBe(true);
  });

  it("「다리 놓기」 그림 뒤 킹이 b6으로 내려간 판에서, 흑이 무엇을 두든 다음 수는 룩 잡기나 퀸 되기이고 이기는 판이 된다(c8에 온 룩은 폰이 잡으며 퀸이 된다)", () => {
    const { s } = pageOf("그림으로 보기: 다리 놓기");
    let r = play(play(s, "d5-c5"), "c2-b2");
    r = play(play(r, "c5-b5"), "b2-c2");
    const afterDown = play(r, "c6-b6");
    const replies = rookMoves(afterDown);
    expect(replies.length).toBeGreaterThan(0);
    const rules = new Set<string>();
    for (const m of replies) {
      const b = playRook(afterDown, m);
      const g = lucenaMove(b);
      if (!g) throw new Error("방법이 둘 수를 찾지 못했다");
      rules.add(g.rule);
      expect(rookOutcome(playRook(b, g))).toBe("win");
    }
    expect([...rules].sort()).toEqual(["capture", "queen"]);
    const c8 = lucenaMove(play(afterDown, "c2-c8"));
    expect(c8 && `${squareName(c8.from)}-${squareName(c8.to)}`).toBe("b7-c8");
  });

  it("그림 다섯 장은 「루세나 자리」 그림에서 방법과 가장 오래 버티는 흑으로 둔 한 판이고, 글이 말한 사이 수와 같다", () => {
    const pics = [
      "그림으로 보기: 4번째 가로줄로",
      "그림으로 보기: 킹 나가기",
      "그림으로 보기: 킹 내려가기",
      "그림으로 보기: 킹 아래 줄로",
      "그림으로 보기: 다리 놓기",
    ].map((t) => rookKey(pageOf(t).s));
    let s = pageOf("루세나 자리").s;
    const seen: number[] = [];
    const moves: string[] = [];
    for (let i = 0; i < 6; i++) {
      const g = lucenaMove(s);
      if (!g) throw new Error("방법이 둘 수를 찾지 못했다");
      const a = playRook(s, g);
      const r = lucenaDefense(a);
      if (!r) throw new Error("흑이 둘 수가 없다");
      moves.push(
        `${squareName(g.from)}-${squareName(g.to)} ${squareName(r.from)}-${squareName(r.to)}`,
      );
      s = playRook(a, r);
      seen.push(rookKey(s));
    }
    // 글: d1 → 흑 킹 f8 / d4 → e8 / c7 → 흑 룩 c2 체크 / b6 → b2 체크 / c6 → 흑 킹 f8 / d5 → 흑 룩 c2 체크
    expect(moves).toEqual([
      "c1-d1 e8-f8",
      "d1-d4 f8-e8",
      "b8-c7 a2-c2",
      "c7-b6 c2-b2",
      "b6-c6 e8-f8",
      "d4-d5 b2-c2",
    ]);
    expect([seen[0], seen[1], seen[2], seen[4], seen[5]]).toEqual(pics);
  });

  it("「루세나 자리」 그림은 다섯 가지가 모두 맞고, 글이 말한 칸에 그 기물이 있다", () => {
    const { s } = pageOf("루세나 자리");
    expect(lucenaShape(s)).toEqual(SHAPE);
    expect([s.p, s.wk, s.wr, s.bk, s.br].map((x) => squareName(x))).toEqual([
      "b7",
      "b8",
      "c1",
      "e8",
      "a2",
    ]);
  });

  it("「자르는 세로줄」: 룩은 폰 바로 옆 c 세로줄, 자르는 세로줄은 d 세로줄이고 d1은 흑이 노리지 않는다", () => {
    const { s } = pageOf("자르는 세로줄");
    expect(s.wr & 7).toBe((s.p & 7) + 1);
    expect(squareName(s.p + 2)[0]).toBe("d");
    expect(attackedBy(s, squareAt("d1"), "b")).toBe(false);
  });

  it("「4번째 가로줄로」: 흑 킹(f8)은 폰에서 네 세로줄 떨어져 있고 d4는 흑이 노리지 않는다", () => {
    const { s } = pageOf("그림으로 보기: 4번째 가로줄로");
    expect(squareName(s.bk)).toBe("f8");
    expect((s.bk & 7) - (s.p & 7)).toBe(4);
    expect(attackedBy(s, squareAt("d4"), "b")).toBe(false);
  });

  it("「킹 나가기」: c7로 옮긴 뒤 흑은 폰(b7)을 잡을 수 없다", () => {
    const { s } = pageOf("그림으로 보기: 킹 나가기");
    const a = play(s, "b8-c7");
    expect(rookMoves(a).some((m) => m.to === s.p)).toBe(false);
  });

  it("「킹 내려가기」: 흑 룩이 c 세로줄에서 체크하고, c4는 킹 바로 옆이 아니며, b·c 세로줄에서 킹이 갈 칸은 b6·b8이다", () => {
    const { s } = pageOf("그림으로 보기: 킹 내려가기");
    expect(inCheckSide(s, "w")).toBe(true);
    expect(squareName(s.br)).toBe("c2");
    expect(kingDistance(squareAt("c4"), s.wk)).toBeGreaterThan(1);
    expect(
      rookMoves(s)
        .filter(
          (m) => m.from === s.wk && "bc".includes(squareName(m.to)[0] ?? ""),
        )
        .map((m) => squareName(m.to))
        .sort(),
    ).toEqual(["b6", "b8"]);
    // 흑 룩 바로 옆 칸은 없다
    expect(kingDistance(squareAt("b6"), s.br)).toBeGreaterThan(1);
    expect(kingDistance(squareAt("b8"), s.br)).toBeGreaterThan(1);
  });

  it("「킹 아래 줄로」: 체크가 아니고, 흑 룩은 폰 세로줄의 폰보다 아래, 룩이 갈 수 있는 b 세로줄 칸은 b4 하나이고 킹 바로 옆이 아니다", () => {
    const { s } = pageOf("그림으로 보기: 킹 아래 줄로");
    expect(inCheckSide(s, "w")).toBe(false);
    expect(s.br & 7).toBe(s.p & 7);
    expect(rankFor("w", s.br)).toBeLessThan(rankFor("w", s.p));
    const toB = rookMoves(s)
      .filter((m) => m.from === s.wr && (m.to & 7) === (s.p & 7))
      .map((m) => squareName(m.to));
    expect(toB).toEqual(["b4"]);
    expect(kingDistance(squareAt("b4"), s.wk)).toBeGreaterThan(1);
    // 내 킹(c6) 바로 아래 가로줄은 5번째
    expect(rankFor("w", s.wk) - 1).toBe(5);
  });

  it("「다리 놓기」: c5가 체크를 막고 킹 바로 옆이며, 글의 다음 수순(흑 b2 → b5, 흑 c2 → b6, 다음 퀸)과 같다", () => {
    const { s } = pageOf("그림으로 보기: 다리 놓기");
    const a = play(s, "d5-c5");
    expect(inCheckSide({ ...a, turn: "w" }, "w")).toBe(false);
    expect(kingDistance(squareAt("c5"), s.wk)).toBe(1);
    expect(kingDistance(squareAt("c5"), s.bk)).toBeGreaterThan(1);
    const line: string[] = [];
    let b = play(a, "c2-b2");
    for (const reply of ["b2-c2", "f8-e8"]) {
      const g = lucenaMove(b);
      if (!g) throw new Error("방법이 둘 수를 찾지 못했다");
      line.push(`${squareName(g.from)}-${squareName(g.to)} ${g.rule}`);
      b = play(playRook(b, g), reply);
    }
    const last = lucenaMove(b);
    line.push(
      last
        ? `${squareName(last.from)}-${squareName(last.to)} ${last.rule}`
        : "",
    );
    expect(line).toEqual(["c5-b5 bridge", "c6-b6 down", "b7-b8 queen"]);
  });
});

describe("루세나 판정과 증명", () => {
  it("강의 그림 판과 연습 판에서 백의 모든 수를 두어 보면, 연습 판정이 실패로 보는 수는 그 수를 첫 수로 둔 증명도 실패로 센다(실패 종류마다)", () => {
    const boards = [
      ...pages.filter((p) => p.fen).map((p) => p.fen as string),
      ...set.drills.map((d) => d.fen),
    ];
    const kinds = new Map<string, number>();
    for (const f of new Set(boards)) {
      const b = drillBoard("LU", f);
      const s = b.rook as RookEnding;
      for (const m of rookMoves(s)) {
        const v = judgeDrill("LU", b, m, 0);
        if (v.verdict !== "wrong") continue;
        kinds.set(v.miss, (kinds.get(v.miss) ?? 0) + 1);
        const forced = proveLucena([s], "first", 60, (x) =>
          rookKey(x) === rookKey(s) ? m : lucenaMove(x),
        );
        expect(forced.failures.map((x) => rookKey(x))).toEqual([rookKey(s)]);
      }
    }
    // 판정의 실패 종류 셋이 모두 나왔다(정해진 수 넘김은 증명의 깊이로 따로 본다)
    expect([...kinds.keys()].sort()).toEqual(["draw", "rook"]);
    expect(
      [...kinds.values()].reduce((x, y) => x + y, 0),
    ).toBeGreaterThanOrEqual(10);
  });

  it("백의 수로 바로 스테일메이트가 되면 판정은 「스테일메이트」로 실패하고, 그 수를 첫 수로 둔 증명도 실패로 센다", () => {
    // 백 Kb6·c7·Rh3, 흑 Ka8·Rh1: Rxh1로 흑 룩을 잡으면 흑 킹은 a7·b7(내 킹)·b8(폰)로 갈 수 없고 체크도 아니다
    const b = drillBoard("LU", "k7/2P5/1K6/8/8/7R/8/7r w - - 0 1");
    const s = b.rook as RookEnding;
    const take = { from: squareAt("h3"), to: squareAt("h1") };
    expect(lucenaVerdict(s, take)).toBe("stalemate");
    expect(judgeDrill("LU", b, take, 0)).toEqual({
      verdict: "wrong",
      miss: "stalemate",
    });
    const forced = proveLucena([s], "first", 60, (x) =>
      rookKey(x) === rookKey(s) ? take : lucenaMove(x),
    );
    expect(forced.failures.length).toBe(1);
    // 방법은 이 수를 두지 않는다(룩 잡기가 스테일메이트를 피한다)
    const g = lucenaMove(s);
    expect(g && `${squareName(g.from)}-${squareName(g.to)}`).not.toBe("h3-h1");
  });
});

describe("루세나 연습 판", () => {
  const taught = new Set(lucenaDefinition().map(rookKey));

  it.each(set.drills.map((d) => [d.id, d.fen] as const))(
    "%s: 강의가 말하는 루세나 자리이고 강의 범위 판이며, 방법대로 두면 흑의 모든 응수에 연습 판정의 실패 없이 이긴다(증명이 판정과 같은 lucenaVerdict를 쓴다)",
    (_id, fen) => {
      const s = fromFen(fen);
      expect(lucenaShape(s)).toEqual(SHAPE);
      expect(taught.has(rookKey(s))).toBe(true);
      for (const tie of ["first", "last"] as const) {
        const p = proveLucena([s], tie);
        expect(p.failures).toEqual([]);
        expect(p.longest).toBeLessThanOrEqual(ENDGAME_LIMIT.LU);
      }
    },
  );

  it("연습 셋은 b·d·f폰이다", () => {
    expect(set.drills.map((d) => squareName(fromFen(d.fen).p)[0])).toEqual([
      "b",
      "d",
      "f",
    ]);
  });

  it.each(set.drills.map((d) => [d.id, d.fen] as const))(
    "%s: 「수 보기」대로 두고 흑 컴퓨터(lucenaDefense)가 받으면, 화면과 같은 판정·응수 함수로 정해진 수 안에 이기는 판이 된다",
    (_id, fen) => {
      let b = drillBoard("LU", fen);
      let solved = false;
      for (let step = 0; step < ENDGAME_LIMIT.LU && !solved; step++) {
        const g = drillGuide("LU", b);
        if (!g) throw new Error("방법이 둘 수를 찾지 못했다");
        const verdict = judgeDrill("LU", b, g, step);
        expect(verdict.verdict).not.toBe("wrong");
        if (verdict.verdict === "solved") {
          solved = true;
          break;
        }
        const reply = blackReply("LU", drillPlayed("LU", b, g));
        if (!reply) throw new Error("흑이 둘 수가 없다");
        b = reply.board;
      }
      expect(solved).toBe(true);
    },
  );

  it("킹이 폰 곁을 떠나 흑 룩이 폰을 잡을 수 있게 되면 「비기는 판」으로 실패한다", () => {
    // 「킹 아래 줄로」 그림 판: 흑 룩(b2)이 폰 세로줄에 있다. 킹(c6)이 d6으로 가면 폰(b7)을 아무도 지키지 않는다
    const b = drillBoard(
      "LU",
      pageOf("그림으로 보기: 킹 아래 줄로").page.fen as string,
    );
    const after = play(b.rook as RookEnding, "c6-d6");
    expect(rookOutcome(play(after, "b2-b7"))).toBe("hold");
    expect(
      judgeDrill("LU", b, { from: squareAt("c6"), to: squareAt("d6") }, 0),
    ).toEqual({ verdict: "wrong", miss: "draw" });
  });

  it("흑이 아무도 지키지 않는 내 룩을 잡을 수 있게 두면 「흑이 내 룩을 잡을 수 있어요」로 실패하고, 흑 컴퓨터는 그 룩을 바로 잡는다", () => {
    // 룩(d4)을 d7로 옮기면 흑 킹(e8)이 잡을 수 있고 아무도 d7을 지키지 않는다
    const b = drillBoard("LU", "1K2k3/1P6/8/8/3R4/8/r7/8 w - - 0 1");
    const move = { from: squareAt("d4"), to: squareAt("d7") };
    expect(judgeDrill("LU", b, move, 0)).toEqual({
      verdict: "wrong",
      miss: "rook",
    });
    const reply = blackReply("LU", drillPlayed("LU", b, move));
    expect(reply && squareName(reply.to)).toBe("d7");
  });

  it("성공 해설의 종류는 그 수가 실제로 한 일이다: 폰이 퀸이 됨(룩을 잡으며 퀸이 되어도), 흑 룩을 잡음", () => {
    const queen = drillBoard("LU", "5k2/1P6/1K6/1R6/8/8/8/2r5 w - - 0 1");
    expect(
      lucenaEnding(queen, { from: squareAt("b7"), to: squareAt("b8") }),
    ).toBe("queen");
    const promoteTake = drillBoard("LU", "2r2k2/1P6/1K6/1R6/8/8/8/8 w - - 0 1");
    expect(
      lucenaEnding(promoteTake, { from: squareAt("b7"), to: squareAt("c8") }),
    ).toBe("queen");
    // 흑 룩(a1)을 내 룩(a5)이 잡는다
    const rook = drillBoard("LU", "5k2/1P6/1K6/R7/8/8/8/r7 w - - 0 1");
    expect(
      lucenaEnding(rook, { from: squareAt("a5"), to: squareAt("a1") }),
    ).toBe("rook");
  });

  it("방법의 수로 폰이 퀸이 되면 「이기는 판」으로 성공한다", () => {
    const { s } = pageOf("그림으로 보기: 다리 놓기");
    // 다리를 놓고(c5) 흑 b2 → b5, 흑 c2 → 킹 b6, 흑 e8 다음 판
    let r = play(play(s, "d5-c5"), "c2-b2");
    r = play(play(r, "c5-b5"), "b2-c2");
    r = play(play(r, "c6-b6"), "f8-e8");
    const board = { wk: r.wk, bk: r.bk, p: -1, rook: r };
    expect(
      judgeDrill("LU", board, { from: squareAt("b7"), to: squareAt("b8") }, 3),
    ).toEqual({ verdict: "solved" });
  });
});
