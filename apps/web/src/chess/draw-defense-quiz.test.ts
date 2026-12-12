// 「스테일메이트로 비기는 수비」 문제(draw-defense-quiz.ts): 비기는 수가 하나뿐이고 다른 수는 모두 지는지(증명 기록·바로 증명),
// 정답이 개념 판정과 같고 오답이 이름 붙은 틀린 생각에서만 나오는지, 문제가 이름 붙인 개념 하나로만 갈리는지(고정 규칙 1절),
// 판 칸 지름길로 3분의 2 넘게 맞히지 못하는지, 설명 쪽 그림과 해설이 말하는 사실이 판에서 맞는지.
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

import {
  DD_CASES,
  DD_CONCEPT_MISTAKES,
  DD_MISTAKES,
  type DdCase,
  type DdIdea,
  type DdMistake,
  ddAnswer,
  ddIdeas,
  ddMove,
  ddPick,
  isStalemate,
  stalemateReplies,
} from "./draw-defense-cases";
import { checkDdCase } from "./draw-defense-check-suite";
import CHECKED from "./draw-defense-checked.json";
import {
  drawDefenseSourceCount,
  drawDefenseSourceHash,
} from "./draw-defense-hash-suite";
import { DRAW_DEFENSE_SET, explainDd } from "./draw-defense-quiz";
import {
  DD_SHORTCUTS,
  DD_SHORTCUTS_ONE_DROP,
  ddShortcutHits,
} from "./draw-defense-shortcut-suite";
import { readingAnswers } from "./reading";

const STALE = DD_CASES.filter((c) => c.concept === "stalemate");
const PERP = DD_CASES.filter((c) => c.concept === "perpetual");
const ALL_MISTAKES = Object.keys(DD_MISTAKES) as DdMistake[];

type Checked = {
  source: string;
  cases: { id: string; moves: { san: string; result: string }[] }[];
};

/** 정답 칸으로 옮기는 수의 기보 */
const answerSan = (c: DdCase) =>
  moveToSan(parseFen(c.fen), ddMove(c, ddAnswer(c) as string));
const RECORD = CHECKED as Checked;
const recordOf = (id: string) => RECORD.cases.find((c) => c.id === id);

/** 판에 퀸이 없는(기물 셋) 문제: 표가 작아 단위 시험이 바로 증명한다 */
const SMALL = DD_CASES.filter(
  (c) =>
    c.concept === "stalemate" && !/[Qq]/.test(c.fen.split(" ")[0] as string),
);

describe("증명: 비기는 수는 하나뿐이고 다른 수는 모두 진다", () => {
  it("기록은 지금 소스로 만든 것이다(지문 다섯 파일)", () => {
    expect(drawDefenseSourceCount()).toBe(5);
    expect(RECORD.source).toBe(drawDefenseSourceHash());
  });

  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 기록에서 정답 칸으로 가는 수만 비기고(무한 체크는 지지 않음까지), 흑의 다른 수는 모두 진다",
    (id, c) => {
      const rec = recordOf(id);
      expect(rec, id).toBeDefined();
      const moves = rec?.moves ?? [];
      const pos = parseFen(c.fen);
      expect(moves.map((m) => m.san)).toEqual(
        legalMoves(pos).map((m) => moveToSan(pos, m)),
      );
      const right = answerSan(c);
      // 스테일메이트는 표로 닫혀 정확한 비김, 무한 체크는 「지지 않음」까지(docs/26)
      const want = c.concept === "stalemate" ? "draw" : "hold";
      for (const m of moves)
        expect(m.result, `${id} ${m.san}`).toBe(
          m.san === right ? want : "loss",
        );
    },
  );

  it.each(SMALL.map((c) => [c.id, c] as const))(
    "%s: 킹 대 킹+폰은 단위 시험에서 다시 증명해도 기록과 같다",
    (id, c) => {
      expect(checkDdCase(c)).toEqual(recordOf(id)?.moves);
    },
  );
});

describe("정답", () => {
  it("화면 정답이 개념 판정과 같다", () => {
    for (const q of DRAW_DEFENSE_SET.quizzes) {
      const c = DD_CASES.find((x) => x.id === q.id) as DdCase;
      expect(readingAnswers(q), q.id).toEqual([ddAnswer(c)]);
    }
  });

  it("스테일메이트 문제의 정답 칸으로 킹을 옮기면 백에게 흑을 스테일메이트로 만드는 수가 생기고, 다른 고를 칸은 생기지 않는다", () => {
    for (const c of STALE) {
      const answer = ddAnswer(c);
      for (const sq of c.choices)
        expect(ddIdeas(c, sq).includes("stalemate"), `${c.id} ${sq}`).toBe(
          sq === answer,
        );
    }
  });
});

describe("고를 칸", () => {
  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 고를 칸은 저마다 생각 하나에만 맞고, 정답 하나와 그 개념의 틀린 생각들이다",
    (id, c) => {
      const ideas = c.choices.map((sq) => ddIdeas(c, sq));
      for (const x of ideas) expect(x.length, `${id} ${ideas}`).toBe(1);
      const got = ideas.map((x) => x[0] as DdIdea);
      expect(got.filter((x) => x === c.concept).length).toBe(1);
      for (const x of got)
        if (x !== c.concept)
          expect(DD_CONCEPT_MISTAKES[c.concept], `${id} ${x}`).toContain(x);
      // 틀린 생각은 겹치지 않는다
      expect(new Set(got).size).toBe(got.length);
    },
  );

  it("무한 체크 판에서 흑이 체크하지 않으면(한 수 쉬어도, 체크 아닌 어느 수를 두어도) 백이 g7이나 b7로 한 수에 메이트한다(넷째 쪽·해설)", () => {
    const mates = (p: ReturnType<typeof parseFen>) =>
      legalMoves(p)
        .filter((m) => {
          const n = applyMove(p, m);
          return inCheck(n.board, n.turn) && legalMoves(n).length === 0;
        })
        .map((m) => m.to);
    const G7B7 = [squareAt("g7"), squareAt("b7")];
    for (const c of PERP) {
      const pos = parseFen(c.fen);
      expect(
        mates({ ...pos, turn: "w" }).every((t) => G7B7.includes(t)),
        c.id,
      ).toBe(true);
      for (const m of legalMoves(pos)) {
        const n = applyMove(pos, m);
        if (inCheck(n.board, n.turn)) continue;
        expect(mates(n).length, `${c.id} ${moveToSan(pos, m)}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("퀸 대 비숍 폰 문제는 퀸이 흑 킹과 폰을 한 가로줄에서 노려 폰이 움직이지 못한다(셋째 쪽)", () => {
    const queenCases = STALE.filter((c) => c.fen.includes("Q"));
    expect(queenCases.length).toBe(2);
    for (const c of queenCases) {
      const pos = parseFen(c.fen);
      const pawn = pos.board.indexOf("bP");
      expect(
        legalMoves(pos).filter((m) => m.from === pawn),
        c.id,
      ).toEqual([]);
    }
  });

  it("킹 대 킹+폰 문제에서 흑을 스테일메이트로 만드는 백의 수는 백 킹이 폰 바로 뒤 칸으로 오는 수다(둘째 쪽)", () => {
    for (const c of STALE.filter((x) => !x.fen.includes("Q"))) {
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

  it("무한 체크 판에서 백이 바로 잡을 수 없는 칸으로 주는 체크는 정답 하나뿐이다(docs/26에 적은 한계)", () => {
    for (const c of PERP) {
      const pos = parseFen(c.fen);
      const safe = legalMoves(pos)
        .filter((m) => {
          const n = applyMove(pos, m);
          return (
            inCheck(n.board, n.turn) &&
            !legalMoves(n).some((r) => r.to === m.to)
          );
        })
        .map((m) => moveToSan(pos, m));
      expect(safe, c.id).toEqual([answerSan(c)]);
    }
  });

  it("문제 판은 놓일 수 있는 판이고 흑 차례이며, 고를 칸은 옮길 기물이 둘 수 있는 칸이다", () => {
    for (const c of DD_CASES) {
      const pos = parseFen(c.fen);
      expect(setupProblems(pos), c.id).toEqual([]);
      expect(pos.turn).toBe("b");
      expect(inCheck(pos.board, "w"), c.id).toBe(false);
      const to = legalMoves(pos)
        .filter((m) => m.from === squareAt(c.piece))
        .map((m) => m.to);
      for (const sq of c.choices)
        expect(to, `${c.id} ${sq}`).toContain(squareAt(sq));
    }
  });
});

describe("개념 짝", () => {
  it.each(DD_CASES.map((c) => [c.id, c] as const))(
    "%s: 그 개념을 모르는 풀이(틀린 생각)는 모두 틀리고, 다른 개념만 모르는 풀이는 정답을 고른다",
    (id, c) => {
      const answer = ddAnswer(c);
      expect(answer, id).not.toBeNull();
      for (const m of DD_CONCEPT_MISTAKES[c.concept])
        expect(ddPick(c, m), `${id} ${m}`).not.toBe(answer);
      // 다른 개념만 모르는 풀이는 이 문제의 개념을 알아 같은 판정으로 정답을 고른다
      expect(ddPick(c, c.concept)).toBe(answer);
      // 다른 개념의 틀린 생각은 이 문제의 칸을 고르지 못한다(그 생각의 칸이 없다)
      const others = ALL_MISTAKES.filter(
        (m) => !DD_CONCEPT_MISTAKES[c.concept].includes(m),
      );
      for (const m of others) expect(ddPick(c, m), `${id} ${m}`).toBeNull();
    },
  );

  it("개념마다 문제가 여섯이다", () => {
    expect([STALE.length, PERP.length]).toEqual([6, 6]);
  });
});

describe("지름길", () => {
  it.each([
    ["스테일메이트", STALE],
    ["무한 체크", PERP],
    ["묶음 전체", DD_CASES],
  ] as const)(
    "「%s」: 판 칸 겉모습 지름길(빼기 없이) 어느 것도 3분의 2 넘게 맞히지 못한다",
    (_, cases) => {
      const hits = ddShortcutHits(cases);
      const over = [...hits].filter(
        ([, h]) => !guessMissesEnough(h, cases.length),
      );
      expect(over).toEqual([]);
    },
  );

  it("같은 칸 이름을 늘 고르는 풀이(없으면 아무거나)는 개념 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    for (const cases of [STALE, PERP]) {
      const names = new Set(cases.flatMap((c) => [...c.choices]));
      for (const sq of names) {
        const hits = cases.reduce((s, c) => {
          if (!c.choices.includes(sq)) return s + 1 / c.choices.length;
          return s + (ddAnswer(c) === sq ? 1 : 0);
        }, 0);
        expect(guessMissesEnough(hits, cases.length), `${sq} ${hits}`).toBe(
          true,
        );
      }
    }
  });

  it("빼기 없는 지름길과 한 번 빼기 지름길의 최대값은 docs/26에 적은 값이다", () => {
    const max = (cases: readonly DdCase[], t = DD_SHORTCUTS) =>
      Math.max(...ddShortcutHits(cases, t).values()).toFixed(2);
    expect([
      max(STALE),
      max(PERP),
      max(STALE, DD_SHORTCUTS_ONE_DROP),
      max(PERP, DD_SHORTCUTS_ONE_DROP),
    ]).toEqual(SHORTCUT_MAX);
  });
});

/** docs/26 「스테일메이트로 비기는 수비」에 적은 지름길 최대값(스테일메이트·무한 체크, 빼기 없이와 한 번 빼기) */
const SHORTCUT_MAX = ["3.00", "3.50", "4.50", "6.00"];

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

  it("「킹과 폰」 쪽이 말하는 번–필스버리 1898 판(흑 Kf8, 백 Pf7·Kf6, 흑 차례)은 스테일메이트다", () => {
    expect(isStalemate(parseFen("5k2/5P2/5K2/8/8/8/8/8 b - - 0 1"))).toBe(true);
  });

  it("「킹과 폰을 막는 흑 킹」 그림은 백이 Ke6을 두면 흑이 스테일메이트다", () => {
    expect(isStalemate(play(page("킹과 폰을 막는 흑 킹").fen, "Ke6"))).toBe(
      true,
    );
  });

  it("「퀸과 비숍 폰을 막는 흑 킹」 그림은 백이 Qxc2를 두면 흑이 스테일메이트다", () => {
    expect(
      isStalemate(play(page("퀸과 비숍 폰을 막는 흑 킹").fen, "Qxc2")),
    ).toBe(true);
  });

  it("「무한 체크」 그림(영어 위키백과 Reinfeld 판)은 백이 체크만 두어도 Qe8+로 지지 않는다(되풀이 증명)", () => {
    const fen = page("무한 체크").fen;
    const pos = parseFen(fen);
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

  it("「요새」 그림은 백 비숍이 어두운 칸, 흑 킹이 선 a8이 밝은 칸이다", () => {
    const pos = parseFen(page("요새").fen);
    const bishop = pos.board.indexOf("wB");
    expect([isLightSquare(bishop), isLightSquare(squareAt("a8"))]).toEqual([
      false,
      true,
    ]);
  });

  it("해설은 정답 칸과 다른 칸마다 틀린 생각의 까닭을 말하고, 증명 방법으로 끝난다", () => {
    for (const c of DD_CASES) {
      const text = explainDd(c);
      for (const sq of c.choices) expect(text.join(" "), c.id).toContain(sq);
      expect(text.at(-1), c.id).toMatch(/표로 셌어요|끝까지 읽어 확인했어요/);
    }
  });
});
