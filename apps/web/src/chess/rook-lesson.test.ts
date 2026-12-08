// 룩 끝내기 「필리도르 자리에서 비기기」 단원(rook-lesson.ts)과 연습. 글이 말하는 자리·사실을 판에서 다시 세고,
// 연습 판이 강의가 말하는 필리도르 자리인지 본다. 표본 판 모두에서 방법이 비기는지는 bench(`chess-ai` `rook-ending.strength.ts`).
import {
  attackedBy,
  inCheckSide,
  philidorMove,
  philidorStarts,
  playRook,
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
} from "./endgame";

const fromFen = (fen: string): RookEnding => {
  const pos = parseFen(fen);
  const s = toRookEnding(pos.board, pos.turn);
  if (!s) throw new Error(`룩 끝내기 판이 아니다: ${fen}`);
  return s;
};

const pages = endgamePages("PH");
const pageOf = (title: string) => {
  const page = pages.find((p) => p.title === title);
  if (!page?.fen) throw new Error(`그림 있는 쪽이 없다: ${title}`);
  return { page, s: fromFen(page.fen) };
};

const set = ENDGAME_SETS.find((s) => s.piece === "PH");
if (!set) throw new Error("필리도르 묶음이 없다");

/** 필리도르 자리의 네 가지(강의 「필리도르 자리」 쪽)를 판에서 센다 */
function philidorShape(s: RookEnding) {
  return {
    kingOnQueeningSquare: s.wk === s.p + 3 * 8 && rankFor("w", s.wk) === 1,
    pawnRank: rankFor("w", s.p),
    blackKingAboveThird: rankFor("w", s.bk) >= 4,
    rookOnThird: rankFor("w", s.wr) === 3,
    whiteToMove: s.turn,
  };
}

const SHAPE = {
  kingOnQueeningSquare: true,
  pawnRank: 4,
  blackKingAboveThird: true,
  rookOnThird: true,
  whiteToMove: "w",
};

describe("필리도르 단원 그림", () => {
  it.each(pages.filter((p) => p.fen).map((p) => [p.title, p] as const))(
    "%s: 백 차례이고 흑이 체크가 아니며, 초록 고리 수가 그 판에서 방법이 고르는 단계의 수다",
    (_t, page) => {
      const s = fromFen(page.fen as string);
      expect(s.turn).toBe("w");
      expect(inCheckSide(s, "b")).toBe(false);
      if (!page.shows) return;
      const g = philidorMove(s);
      expect(
        g && { from: squareName(g.from), to: squareName(g.to), rule: g.rule },
      ).toEqual(page.shows);
    },
  );

  it("「필리도르 자리」 그림은 네 가지가 모두 맞고, 글이 말한 칸에 그 기물이 있다", () => {
    const { s } = pageOf("필리도르 자리");
    expect(philidorShape(s)).toEqual(SHAPE);
    expect([s.p, s.wk, s.wr, s.bk].map((x) => squareName(x))).toEqual([
      "e4",
      "e1",
      "a3",
      "f4",
    ]);
  });

  it("「셋째 줄에서 기다리기」: 셋째 줄 칸마다 노리는 흑 기물이 글과 같고, b3이 c3보다 흑 킹에서 멀다", () => {
    const { s } = pageOf("셋째 줄에서 기다리기");
    const byPawn = (at: number) =>
      attackedBy({ ...s, bk: -1, br: -1 }, at, "b");
    const byKing = (at: number) => attackedBy({ ...s, p: -1, br: -1 }, at, "b");
    const byRook = (at: number) => attackedBy({ ...s, p: -1, bk: -1 }, at, "b");
    const who = (name: string) => {
      const at = squareAt(name);
      return [byPawn(at) && "폰", byKing(at) && "킹", byRook(at) && "룩"]
        .filter(Boolean)
        .join("");
    };
    expect(
      ["b3", "c3", "d3", "e3", "f3", "g3", "h3"].map((n) => `${n}:${who(n)}`),
    ).toEqual(["b3:", "c3:", "d3:폰", "e3:킹", "f3:폰킹", "g3:킹", "h3:룩"]);
    const dist = (n: string) =>
      Math.max(
        Math.abs((squareAt(n) & 7) - (s.bk & 7)),
        Math.abs((squareAt(n) >> 3) - (s.bk >> 3)),
      );
    expect(dist("b3")).toBeGreaterThan(dist("c3"));
    // 「킹 올리기」를 건너뛰는 까닭: 킹이 올라갈 e2를 흑 룩(h2)이 노린다
    expect(byRook(squareAt("e2"))).toBe(true);
  });

  it("「먼 끝으로」: 흑 폰이 셋째 줄에 있고, 룩(b3)이 한 번에 갈 수 있는 8번째 가로줄 칸은 b8 하나다", () => {
    const { s } = pageOf("그림으로 보기: 먼 끝으로");
    expect(rankFor("w", s.p)).toBe(3);
    expect(
      rookMoves(s)
        .filter((m) => m.from === s.wr && rankFor("w", m.to) === 8)
        .map((m) => squareName(m.to)),
    ).toEqual(["b8"]);
    // 룩이 e3 폰을 잡을 수는 있지만 흑 킹(f4)이 되잡는다
    expect(
      rookMoves(s).some((m) => m.from === s.wr && m.to === squareAt("e3")),
    ).toBe(true);
    expect(attackedBy({ ...s, p: -1, br: -1 }, squareAt("e3"), "b")).toBe(true);
  });

  it("「뒤에서 체크」: f8로 옮기면 f 세로줄을 따라 흑 킹(f3)을 체크하고, 흑 킹이 e4·g4로 비키면 방법이 그 세로줄로 옮겨 다시 체크한다", () => {
    const { s } = pageOf("그림으로 보기: 뒤에서 체크");
    expect(squareName(s.bk)).toBe("f3");
    const a = playRook(s, { from: squareAt("b8"), to: squareAt("f8") });
    expect(inCheckSide(a, "b")).toBe(true);
    // 흑 킹이 갈 수 있는 칸(글이 말한 e4·g4와 옆·아래 g3·g2)
    expect(
      rookMoves(a)
        .filter((m) => m.from === a.bk)
        .map((m) => squareName(m.to))
        .sort(),
    ).toEqual(["e4", "g2", "g3", "g4"]);
    for (const to of ["e4", "g4"]) {
      const g = philidorMove(playRook(a, { from: a.bk, to: squareAt(to) }));
      expect(g?.rule).toBe("check");
      expect(squareName(g?.to ?? 0)[0]).toBe(to[0]);
    }
  });

  it("「룩 바꾸기」: d3은 흑 폰이 지키고, 흑이 어떻게 되잡아도 흑이 이길 수 없는 판이다", () => {
    const { s } = pageOf("그림으로 보기: 룩 바꾸기");
    expect(attackedBy({ ...s, bk: -1, br: -1 }, squareAt("d3"), "b")).toBe(
      true,
    );
    const a = playRook(s, { from: squareAt("a3"), to: squareAt("d3") });
    const back = rookMoves(a).filter((m) => m.to === squareAt("d3"));
    expect(back.length).toBeGreaterThan(0);
    for (const m of back) expect(rookOutcome(playRook(a, m))).toBe("hold");
  });

  it("「킹 올리기」: 흑 킹이 f3 옆이고, 지금 흑 룩이 f3에 와서 바꾸면 흑 킹이 되잡아 흑이 이긴다. e2로 올리면 되잡지 못한다", () => {
    const { s } = pageOf("그림으로 보기: 킹 올리기");
    const f3 = squareAt("f3");
    expect(
      Math.max(
        Math.abs((f3 & 7) - (s.bk & 7)),
        Math.abs((f3 >> 3) - (s.bk >> 3)),
      ),
    ).toBe(1);
    // 흑 룩이 f3에 온 판(백 차례)에서 룩을 바꾸면
    const challenged: RookEnding = { ...s, br: f3 };
    const traded = playRook(challenged, { from: s.wr, to: f3 });
    const kingBack = playRook(traded, { from: s.bk, to: f3 });
    expect(rookOutcome(kingBack)).toBe("win");
    // 킹을 e2로 올린 뒤에는 흑 킹이 f3으로 되잡을 수 없다
    const up = playRook(
      { ...challenged, wk: squareAt("e2") },
      { from: s.wr, to: f3 },
    );
    expect(rookMoves(up).some((m) => m.from === s.bk && m.to === f3)).toBe(
      false,
    );
  });
});

describe("필리도르 연습 판", () => {
  const samples = new Set(philidorStarts().map(rookKey));

  it.each(set.drills.map((d) => [d.id, d.fen] as const))(
    "%s: 강의가 말하는 필리도르 자리이고 bench 표본 판이다",
    (_id, fen) => {
      const s = fromFen(fen);
      expect(philidorShape(s)).toEqual(SHAPE);
      // 표본 판은 폰 a~d(거울로 e~h). e~h폰 판은 좌우를 뒤집어 찾는다
      const mirror = (at: number) => (at < 0 ? at : (at & ~7) | (7 - (at & 7)));
      const m: RookEnding = {
        ...s,
        wk: mirror(s.wk),
        wr: mirror(s.wr),
        bk: mirror(s.bk),
        br: mirror(s.br),
        p: mirror(s.p),
      };
      expect(samples.has(rookKey(s)) || samples.has(rookKey(m))).toBe(true);
    },
  );

  it.each(set.drills.map((d) => [d.id, d.fen] as const))(
    "%s: 「수 보기」대로 두면 흑 컴퓨터가 어떻게 두든 정해진 수를 버티거나 그 전에 비긴다",
    (_id, fen) => {
      let b = drillBoard("PH", fen);
      let solved = false;
      for (let step = 0; step < ENDGAME_LIMIT.PH && !solved; step++) {
        const g = drillGuide("PH", b);
        if (!g) throw new Error("방법이 둘 수를 찾지 못했다");
        const verdict = judgeDrill("PH", b, g, step);
        expect(verdict.verdict).not.toBe("wrong");
        if (verdict.verdict === "solved") {
          solved = true;
          break;
        }
        const reply = blackReply("PH", drillPlayed("PH", b, g));
        if (!reply) throw new Error("흑이 둘 수가 없다");
        b = reply.board;
      }
      expect(solved).toBe(true);
    },
  );

  it("흑 킹이 노리는 칸으로 룩을 옮기면 「흑이 이기는 수가 생겼어요」로 실패한다", () => {
    const b = drillBoard("PH", set.drills[0]?.fen as string);
    // a3 룩을 흑 킹(f4) 바로 옆 e3으로 옮기면 흑 킹이 잡는다
    expect(
      judgeDrill("PH", b, { from: squareAt("a3"), to: squareAt("e3") }, 0),
    ).toEqual({ verdict: "wrong", miss: "beaten" });
  });
});
