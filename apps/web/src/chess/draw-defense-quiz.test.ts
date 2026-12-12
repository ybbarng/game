// 「스테일메이트로 비기는 수비」 문제(draw-defense-quiz.ts): 비기는 수가 하나뿐이고 다른 수는 모두 지는지(증명 기록·바로 증명),
// 정답이 판정과 같고 다른 칸이 이름 붙은 틀린 생각에 맞는지, 문제가 이름 붙인 개념 하나로만 갈리는지(고정 규칙 1절),
// 판 칸 지름길(빼기 두 번까지)로 3분의 2 넘게 맞히지 못하는지, 설명 쪽 그림과 해설이 말하는 사실이 판에서 맞는지.
import { proveMove } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  isLightSquare,
  legalMoves,
  moveToSan,
  parseFen,
  sanToMove,
  setupProblems,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { DD_CASES, type DdCase } from "./draw-defense-cases";
import { checkDdCase } from "./draw-defense-check-suite";
import CHECKED from "./draw-defense-checked.json";
import {
  drawDefenseSourceCount,
  drawDefenseSourceHash,
} from "./draw-defense-hash-suite";
import {
  conceptPick,
  type DdIdea,
  ddAnswer,
  ddIdeasOf,
  ddMove,
  ddSquares,
  isStalemate,
  otherConcept,
  stalemateReplies,
} from "./draw-defense-judge";
import { DRAW_DEFENSE_SET, explainDd } from "./draw-defense-quiz";
import {
  ddSameNameHits,
  ddShortcutHits,
  ddWorstShortcut,
} from "./draw-defense-shortcut-suite";
import { readingAnswers } from "./reading";

type Checked = {
  source: string;
  cases: { id: string; moves: { san: string; result: string }[] }[];
};
const RECORD = CHECKED as Checked;
const recordOf = (id: string) => RECORD.cases.find((c) => c.id === id);

/** 문제마다 생각별 칸(룩 대 폰 자르기의 `PICKS`와 같은 꼴, 칸 이름 차례) */
const PICKS: Record<string, Record<DdIdea, string[]>> = {
  "draw-defense-1": {
    corner: ["a1"],
    promo: ["c1"],
    near: ["b1", "b3", "c3"],
    flee: ["a2", "a3"],
  },
  "draw-defense-2": {
    corner: ["a8"],
    promo: ["c8"],
    near: ["b7"],
    flee: ["a7"],
  },
  "draw-defense-3": {
    corner: ["h8"],
    promo: ["f8"],
    near: ["g7"],
    flee: ["h7"],
  },
  "draw-defense-4": {
    corner: ["h1"],
    promo: ["f1"],
    near: ["f3", "g1", "g3"],
    flee: ["h2", "h3"],
  },
  "draw-defense-5": {
    corner: [],
    promo: ["g8"],
    near: ["f6"],
    flee: ["e6", "e7", "e8"],
  },
};

const CORNER = DD_CASES.filter((c) => c.concept === "corner");
const PROMO = DD_CASES.filter((c) => c.concept === "promo");

/** 정답 칸으로 옮기는 수의 기보 */
const answerSan = (c: DdCase) =>
  moveToSan(parseFen(c.fen), ddMove(c, ddAnswer(c) as string));

/** 흑 킹이 갈 수 있는 모든 칸 */
const kingSquares = (c: DdCase) => {
  const pos = parseFen(c.fen);
  return legalMoves(pos)
    .filter((m) => m.from === squareAt(c.piece))
    .map((m) => `${String.fromCharCode(97 + (m.to & 7))}${8 - (m.to >> 3)}`)
    .sort();
};

describe("증명: 비기는 수는 하나뿐이고 다른 수는 모두 진다", () => {
  it("기록은 지금 소스로 만든 것이다(지문 여섯 파일)", () => {
    expect(drawDefenseSourceCount()).toBe(6);
    expect(RECORD.source).toBe(drawDefenseSourceHash());
  });

  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 기록에서 정답 칸으로 가는 수만 비기고 흑의 다른 수는 모두 진다",
    (id, c) => {
      const moves = recordOf(id)?.moves ?? [];
      const pos = parseFen(c.fen);
      expect(moves.map((m) => m.san)).toEqual(
        legalMoves(pos).map((m) => moveToSan(pos, m)),
      );
      const right = answerSan(c);
      for (const m of moves)
        expect(m.result, `${id} ${m.san}`).toBe(
          m.san === right ? "draw" : "loss",
        );
    },
  );

  it.each(PROMO.map((c) => [c.id, c] as const))(
    "%s: 킹 대 킹+폰은 단위 시험에서 다시 증명해도 기록과 같다",
    (id, c) => {
      expect(checkDdCase(c)).toEqual(recordOf(id)?.moves);
    },
  );
});

describe("정답과 고를 칸", () => {
  it("화면 정답이 판정과 같다", () => {
    for (const q of DRAW_DEFENSE_SET.quizzes) {
      const c = DD_CASES.find((x) => x.id === q.id) as DdCase;
      expect(readingAnswers(q), q.id).toEqual([ddAnswer(c)]);
    }
  });

  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 고를 칸은 흑 킹이 갈 수 있는 모든 칸이고, 칸마다 생각(구석·승급 칸·폰 곁·폰에서 떨어짐) 하나에 맞으며 정답은 그 문제 개념의 칸이다",
    (id, c) => {
      expect([...c.choices]).toEqual(kingSquares(c));
      for (const sq of c.choices)
        expect(ddIdeasOf(c, sq).length, `${id} ${sq}`).toBe(1);
      expect(ddIdeasOf(c, ddAnswer(c) as string), id).toEqual([c.concept]);
    },
  );

  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 틀린 생각(폰 곁에 서기·폰에서 떨어지기·다른 개념의 칸)마다 정해진 틀린 칸을 고르고, 정답은 어느 틀린 생각에도 걸리지 않는다",
    (id, c) => {
      const want = PICKS[id] as Record<DdIdea, string[]>;
      const mistakes: DdIdea[] = ["near", "flee", otherConcept(c.concept)];
      for (const idea of mistakes) {
        expect(ddSquares(c, idea), `${id} ${idea}`).toEqual(want[idea]);
        expect(ddSquares(c, idea), `${id} ${idea}`).not.toContain(ddAnswer(c));
      }
      expect(ddSquares(c, c.concept), id).toEqual(want[c.concept]);
    },
  );

  it("문제 판은 놓일 수 있는 판이고 흑 차례이며 백 킹은 체크를 받지 않았다", () => {
    for (const c of DD_CASES) {
      const pos = parseFen(c.fen);
      expect(setupProblems(pos), c.id).toEqual([]);
      expect(pos.turn).toBe("b");
      expect(inCheck(pos.board, "w"), c.id).toBe(false);
    }
  });

  it("구석 문제는 퀸이 흑 킹과 폰을 한 가로줄에서 노려 폰이 움직이지 못한다(셋째 쪽)", () => {
    for (const c of CORNER) {
      const pos = parseFen(c.fen);
      const pawn = pos.board.indexOf("bP");
      expect(
        legalMoves(pos).filter((m) => m.from === pawn),
        c.id,
      ).toEqual([]);
    }
  });

  it("승급 칸 문제에서 흑을 스테일메이트로 만드는 백의 수는 백 킹이 폰 바로 뒤 칸으로 오는 수다(둘째 쪽)", () => {
    for (const c of PROMO) {
      const pos = parseFen(c.fen);
      const pawn = pos.board.indexOf("wP");
      const m = ddMove(c, ddAnswer(c) as string);
      const replies = stalemateReplies(pos, m);
      expect(replies.length, c.id).toBeGreaterThan(0);
      const after = applyMove(pos, m);
      for (const r of replies) {
        expect(after.board[r.from], c.id).toBe("wK");
        expect(r.to, c.id).toBe(pawn + 8);
      }
    }
  });
});

describe("개념 짝", () => {
  it("「구석으로」만 아는 풀이는 구석 문제를 모두 맞히고 승급 칸 문제를 모두 틀린다", () => {
    expect(CORNER.map((c) => conceptPick(c, "corner") === ddAnswer(c))).toEqual(
      CORNER.map(() => true),
    );
    expect(PROMO.map((c) => conceptPick(c, "corner") === ddAnswer(c))).toEqual(
      PROMO.map(() => false),
    );
  });

  it("「승급 칸으로」만 아는 풀이는 승급 칸 문제를 모두 맞히고 구석 문제를 모두 틀린다", () => {
    expect(PROMO.map((c) => conceptPick(c, "promo") === ddAnswer(c))).toEqual(
      PROMO.map(() => true),
    );
    expect(CORNER.map((c) => conceptPick(c, "promo") === ddAnswer(c))).toEqual(
      CORNER.map(() => false),
    );
  });

  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 이 문제의 개념만 모르는 풀이(다른 개념의 규칙)는 정답을 고르지 않는다",
    (id, c) => {
      const answer = ddAnswer(c);
      expect(answer, id).not.toBeNull();
      expect(conceptPick(c, otherConcept(c.concept)), id).not.toBe(answer);
    },
  );

  it("개념마다 문제가 둘 이상이고 모두 다섯이다", () => {
    expect([CORNER.length, PROMO.length]).toEqual([2, 3]);
  });
});

describe("지름길", () => {
  it("판 칸 겉모습 지름길(빼기 두 번까지) 어느 것도 3분의 2 넘게 맞히지 못한다(가장 많이 맞히는 것이 3.00/5)", () => {
    const hits = ddShortcutHits(DD_CASES);
    const over = [...hits].filter(
      ([, h]) => !guessMissesEnough(h, DD_CASES.length),
    );
    expect(over).toEqual([]);
    expect(Math.max(...hits.values()).toFixed(2)).toBe("3.00");
  });

  it("같은 칸 이름을 늘 고르는 풀이(없으면 아무거나)는 3분의 2 넘게 맞히지 못한다(고르기 도구와 같은 셈)", () => {
    for (const [sq, hits] of ddSameNameHits(DD_CASES))
      expect(guessMissesEnough(hits, DD_CASES.length), `${sq} ${hits}`).toBe(
        true,
      );
    // 판 칸 겉모습과 같은 칸 이름을 함께 본 가장 센 지름길(고르기 도구가 줄이는 값)
    expect(ddWorstShortcut(DD_CASES).hits.toFixed(2)).toBe("3.00");
  });
});

describe("설명 쪽 그림과 해설", () => {
  const page = (title: string) => {
    const p = DRAW_DEFENSE_SET.pages.find((x) => x.title === title);
    if (!p) throw new Error(title);
    return p;
  };
  const play = (fen: string, san: string) => {
    const pos = parseFen(fen);
    const m = sanToMove(pos, san);
    if (!m) throw new Error(`${san} 둘 수 없음`);
    return applyMove(pos, m);
  };

  it("문제 판과 같은 그림이 없고, 그림은 모두 놓일 수 있는 판이다", () => {
    const quizFens = new Set(DD_CASES.map((c) => c.fen));
    for (const p of DRAW_DEFENSE_SET.pages) {
      expect(quizFens.has(p.fen), p.title).toBe(false);
      expect(setupProblems(parseFen(p.fen)), p.title).toEqual([]);
    }
  });

  it("「스테일메이트로 비기기」 그림은 백이 Qb3을 두면 흑이 스테일메이트다(위키백과 「Stalemate」 퀸 대 룩 폰 그림의 판)", () => {
    const after = play(page("스테일메이트로 비기기").fen, "Qb3");
    expect(isStalemate(after)).toBe(true);
    // 위키백과 그림: 백 Kg5·Qb3, 흑 Ka1·Pa2
    expect(after.board[squareAt("g5")]).toBe("wK");
    expect(after.board[squareAt("a2")]).toBe("bP");
  });

  it("「킹과 폰」 그림은 백 킹이 폰 바로 뒤 칸으로 오면(Ke6) 흑이 스테일메이트다", () => {
    expect(isStalemate(play(page("킹과 폰을 막는 흑 킹").fen, "Ke6"))).toBe(
      true,
    );
  });

  it("「킹과 폰」 쪽이 말하는 번–필스버리 1898 판(흑 Kf8, 백 Pf7·Kf6, 흑 차례)은 스테일메이트다", () => {
    expect(isStalemate(parseFen("5k2/5P2/5K2/8/8/8/8/8 b - - 0 1"))).toBe(true);
  });

  it("「퀸과 비숍 폰」 그림은 백이 Qxc2를 두면 흑이 스테일메이트다", () => {
    expect(
      isStalemate(play(page("퀸과 비숍 폰을 막는 흑 킹").fen, "Qxc2")),
    ).toBe(true);
  });

  it("「무한 체크」 그림(영어 위키백과 Reinfeld 판)은 백이 체크만 두어도 Qe8+로 지지 않는다(되풀이 증명)", () => {
    const pos = parseFen(page("무한 체크").fen);
    const m = sanToMove(pos, "Qe8+");
    if (!m) throw new Error("Qe8+");
    const r = proveMove(pos, m, {
      maxDepth: 6,
      goal: "hold",
      movesOf: (p, ms) =>
        p.turn === "w"
          ? ms.filter((x) => {
              const n = applyMove(p, x);
              return inCheck(n.board, n.turn);
            })
          : ms,
    });
    expect(r.value.lo).toBe(0);
  });

  it("「요새」 그림은 백 비숍이 어두운 칸, 흑 킹이 선 승급 칸 a8이 밝은 칸이고 백 폰이 a6이다", () => {
    const pos = parseFen(page("요새").fen);
    const bishop = pos.board.indexOf("wB");
    expect([isLightSquare(bishop), isLightSquare(squareAt("a8"))]).toEqual([
      false,
      true,
    ]);
    expect(pos.board[squareAt("a6")]).toBe("wP");
  });

  it("해설은 정답 칸과 스테일메이트를 만드는 백의 수, 다른 칸 모두를 말하고 증명 방법으로 끝난다", () => {
    for (const c of DD_CASES) {
      const text = explainDd(c).join(" ");
      for (const sq of c.choices) expect(text, c.id).toContain(sq);
      const pos = parseFen(c.fen);
      const m = ddMove(c, ddAnswer(c) as string);
      const after = applyMove(pos, m);
      for (const r of stalemateReplies(pos, m))
        expect(text, c.id).toContain(moveToSan(after, r));
      expect(explainDd(c).at(-1), c.id).toMatch(/표로 확인했어요\.$/);
    }
  });
});
