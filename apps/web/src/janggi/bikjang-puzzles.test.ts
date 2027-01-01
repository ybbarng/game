// 수 배우기 「빅장, 부를까 피할까」·「빅장 길을 막고 외통하기」의 문제가 빅장 하나 때문에 풀리는지 엔진으로 다시 센다
// (docs/60 2-4절). 두 묶음 모두 기본 규칙(빅장이 되면 점수로 끝남)이다.
import { negamax } from "@game/janggi-ai";
import {
  applyMove,
  type Board,
  createJanggiScenario,
  HAN_BONUS,
  inCheck,
  isCheckmate,
  type Kind,
  kingOf,
  kingsFacing,
  legalMoves,
  type Move,
  mateInOneMoves,
  materialScore,
  PIECE_VALUE,
  pointAt,
  pointName,
  step,
  xyOf,
} from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import {
  baitMoves,
  barsBikjang,
  choLead,
  explainBarred,
  facingMoves,
  facingWrong,
  looksLikeMateInTwo,
  mateBehindWrong,
} from "./bikjang";
import { JANGGI_PUZZLE_SETS, type JanggiPuzzle } from "./puzzles";
import { explainSolved, judgeMove, parseMove, puzzleState } from "./study";

const setOf = (id: string) =>
  (JANGGI_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ?? []).map((p) => ({
    p,
    board: puzzleState(p).board,
    answer: parseMove(p.solution),
  }));
type Row = ReturnType<typeof setOf>[number];
const named = (rows: Row[]) => rows.map((r) => [r.p.id, r] as const);
const name = (m: Move) => `${pointName(m.from)}-${pointName(m.to)}`;

const facing = setOf("facing");
const behind = setOf("mate-behind");
const ahead = facing.filter((r) => choLead(r.board) > 0);
const trailing = facing.filter((r) => choLead(r.board) < 0);
const rowOf = (rows: Row[], id: string) =>
  rows.find((r) => r.p.id === id) as Row;

/** 한이 다음 수에 빅장을 불러 점수로 이길 수 있나 */
const hanWinsByFacing = (board: Board) =>
  facingMoves(board, "h").some((m) => choLead(applyMove(board, m)) < 0);

/** 두 궁이 같은 세로줄이면 그 사이에 선 기물 */
function between(board: Board): string[] {
  const [hx, hy] = xyOf(kingOf(board, "h"));
  const [cx, cy] = xyOf(kingOf(board, "c"));
  if (hx !== cx) return [];
  return board.filter((piece, at) => {
    const [x, y] = xyOf(at);
    return piece !== "" && x === hx && hy < y && y < cy;
  });
}

describe("「빅장, 부를까 피할까」", () => {
  it("앞선 판과 뒤진 판이 같은 수이고, 잇달아 번갈아 오지만은 않는다", () => {
    expect(ahead.length).toBe(trailing.length);
    const turns = facing.map((r) => choLead(r.board) > 0);
    const changes = turns.filter((t, i) => i > 0 && t !== turns[i - 1]).length;
    expect(changes).toBeLessThan(facing.length - 2);
  });

  it("빅장이 되는 두 길(궁이 옮기기·사이의 하나뿐인 기물이 비키기)에 앞선 판과 뒤진 판이 모두 있다", () => {
    const single = (rows: Row[]) =>
      rows.map((r) => between(r.board)).filter((b) => b.length === 1);
    expect(single(ahead).length).toBeGreaterThan(0);
    expect(single(ahead).length).toBeLessThan(ahead.length);
    // 뒤진 판은 사이의 기물이 내 것인 판과 한의 것인 판 둘 다
    const sides = single(trailing).map(([piece]) => piece?.[0]);
    expect(new Set(sides)).toEqual(new Set(["c", "h"]));
    expect(sides.length).toBeLessThan(trailing.length);
  });

  it.each(named(facing))("%s: 한 수 외통으로는 풀리지 않는다", (_id, r) => {
    expect(mateInOneMoves(r.board, "c")).toEqual([]);
  });

  it.each(named(ahead))(
    "%s(앞섬): 정답은 하나뿐인 빅장 수이고 그 자리에서 점수로 이긴다",
    (_id, { p, board, answer }) => {
      expect(facingMoves(board, "c").map(name)).toEqual([p.solution]);
      const done = step(puzzleState(p), 0, { type: "move", ...answer });
      expect(done.ok && done.state.result).toMatchObject({
        kind: "score",
        reason: "bikjang",
        seat: 0,
      });
    },
  );

  it.each(named(trailing))(
    "%s(뒤짐): 정답 말고는 모두 빅장으로 바로 진다",
    (_id, { p, board, answer }) => {
      const safe = legalMoves(board, "c", false).filter((m) => {
        const after = applyMove(board, m);
        return !kingsFacing(after) && !hanWinsByFacing(after);
      });
      expect(safe.map(name)).toEqual([p.solution]);
      // 장군을 받은 판이 아니면, 쉬어도 진다. 그래서 꼭 막아야 한다
      if (inCheck(board, "c")) expect(baitMoves(board)).toHaveLength(1);
      else {
        expect(hanWinsByFacing(board)).toBe(true);
        expect(barsBikjang(board, answer)).not.toBeNull();
      }
    },
  );

  it.each(named(trailing))(
    "%s(뒤짐): 막은 뒤 바로 외통을 당하거나 큰 기물을 잃지 않는다",
    (_id, { board, answer }) => {
      const after = applyMove(board, answer);
      expect(
        legalMoves(after, "h", false).some((m) =>
          isCheckmate(applyMove(after, m), "c"),
        ),
      ).toBe(false);
      const later = -negamax(after, "h", 3, -Infinity, Infinity, {
        bikjangScore: true,
      });
      expect(later).toBeGreaterThanOrEqual(choLead(board) * 100 - 150);
    },
  );

  it("덤을 잊으면 뒤진 판 가운데 셋을 앞선 판으로 잘못 보고, 해설이 그것을 말한다", () => {
    const fooled = trailing.filter((r) => choLead(r.board) + HAN_BONUS > 0);
    expect(fooled).toHaveLength(3);
    for (const { p, board, answer } of trailing)
      expect(
        explainSolved(p, board, answer).some((l) => l.includes("덤을 빼고")),
        p.id,
      ).toBe(choLead(board) + HAN_BONUS > 0);
  });

  it.each(named(facing))(
    "%s: 해설이 두 편 점수와 앞선 편, 그 수의 까닭을 말한다",
    (_id, { p, board, answer }) => {
      const lines = explainSolved(p, board, answer);
      expect(lines[0]).toBe(
        `남은 기물을 세면 초는 ${materialScore(board, "c")}점, 한은 덤 1.5점을 더해 ${materialScore(board, "h")}점이에요. ${choLead(board) > 0 ? "초가" : "한이"} 앞서요.`,
      );
      const bait = baitMoves(board)[0];
      expect(lines.join(" ")).toContain(
        choLead(board) > 0
          ? "점수로 끝나 초가 이겨요"
          : bait
            ? "장군을 부른 상을 마로 잡으면 그 자리가 비어 빅장이 돼요."
            : (explainBarred(board, answer)[0] as string),
      );
      if (choLead(board) < 0)
        expect(lines.at(-1)).toBe(
          "다음에는 한의 기물을 잡아 점수를 뒤집거나 외통을 노려요.",
        );
    },
  );

  it("장군을 궁으로 피하는 판의 해설은 한의 궁이 따라오는 자리와 사이에 내 기물이 남는 자리를 엔진과 같게 가른다", () => {
    const { p, board, answer } = rowOf(facing, "facing-14");
    const kingMoves = legalMoves(board, "c", false).filter(
      (m) => board[m.from] === "cK",
    );
    const chased = kingMoves.filter((m) =>
      hanWinsByFacing(applyMove(board, m)),
    );
    expect(chased.map(name)).toEqual(
      kingMoves.map(name).filter((m) => m !== p.solution),
    );
    expect(between(applyMove(board, answer))).toEqual(["cN"]);
    const squares = chased.map((m) => pointName(m.to)).sort();
    expect(explainSolved(p, board, answer)).toContain(
      `장군은 궁으로 피해요. ${squares.join("·")}로 가면 한의 궁이 따라와 마주 봐요. 94로 가면 두 궁 사이에 마가 그대로 있어 빅장이 안 돼요.`,
    );
  });

  it.each([
    ["기물 수", (kinds: Kind[]) => kinds.length],
    [
      "졸을 뺀 기물 수",
      (kinds: Kind[]) => kinds.filter((k) => k !== "P").length,
    ],
    [
      "가장 비싼 기물",
      (kinds: Kind[]) => Math.max(0, ...kinds.map((k) => PIECE_VALUE[k])),
    ],
  ])(
    "지름길: 점수를 세지 않고 %s로 앞선 편을 찍으면 3분의 2 넘게 맞히지 못한다(같으면 반)",
    (_cue, cue) => {
      const kinds = (board: Board, side: "c" | "h") =>
        board
          .filter((piece) => piece[0] === side && piece[1] !== "K")
          .map((piece) => piece[1] as Kind);
      const right = facing.map(({ board }) => {
        const guess = cue(kinds(board, "c")) - cue(kinds(board, "h"));
        return guess === 0 ? 0.5 : Number(guess > 0 === choLead(board) > 0);
      });
      const total = right.reduce((a, b) => a + b, 0);
      expect(total / facing.length).toBeLessThanOrEqual(2 / 3);
    },
  );

  it("앞선 판의 해설은 궁을 옮긴 것과 사이의 기물이 비킨 것을 가른다", () => {
    for (const { p, board, answer } of ahead)
      expect(explainSolved(p, board, answer)[1], p.id).toContain(
        between(board).length === 1
          ? "두 궁 사이에 하나뿐이던"
          : `궁을 ${pointName(answer.to)}`,
      );
  });
});

describe("「빅장 길을 막고 외통하기」", () => {
  it.each(named(behind))(
    "%s: 초가 점수로 뒤지고, 기물을 하나 잡아도 앞서지 못한다",
    (_id, { board }) => {
      expect(choLead(board)).toBeLessThan(0);
      for (const m of legalMoves(board, "c", false))
        expect(choLead(applyMove(board, m)), name(m)).toBeLessThan(0);
    },
  );

  it.each(named(behind))(
    "%s: 빅장을 모르면 외통으로 보이는 첫 수가 셋 이상 있는데, 정답 말고는 한이 빅장으로 이긴다",
    (_id, { p, board, answer }) => {
      const looks = legalMoves(board, "c", true)
        .filter((m) => looksLikeMateInTwo(board, m))
        .map(name);
      expect(looks.length).toBeGreaterThanOrEqual(3);
      expect(looks).toContain(p.solution);
      for (const text of looks.filter((m) => m !== p.solution)) {
        const after = applyMove(board, parseMove(text));
        expect(kingsFacing(after) || hanWinsByFacing(after), text).toBe(true);
      }
      expect(facingMoves(applyMove(board, answer), "h")).toEqual([]);
    },
  );

  it.each(named(behind))(
    "%s: 어느 갈래에서도 외통이 되는 수가 두 궁을 마주 보게 하지 않는다",
    (_id, { board, answer }) => {
      const after = applyMove(board, answer);
      const replies = legalMoves(after, "h", false);
      expect(replies.length).toBeGreaterThan(0);
      for (const reply of replies) {
        const now = applyMove(after, reply);
        const mates = mateInOneMoves(now, "c");
        expect(mates.length, name(reply)).toBeGreaterThan(0);
        for (const m of mates)
          expect(kingsFacing(applyMove(now, m)), name(m)).toBe(false);
      }
    },
  );

  it("막는 법 둘(사이에 서기·갈 자리 지키기)이 넷씩이고, 정답 기물이 하나로 쏠리지 않는다", () => {
    const hows = behind.map((r) => barsBikjang(r.board, r.answer)?.how);
    expect(hows.filter((h) => h === "between")).toHaveLength(4);
    expect(hows.filter((h) => h === "guard")).toHaveLength(4);
    const rooks = behind.filter((r) => r.board[r.answer.from] === "cR");
    expect(rooks.length / behind.length).toBeLessThanOrEqual(2 / 3);
  });

  it("틀린 첫 수는 틀리고, 해설은 첫 수가 빅장을 어떻게 막았는지부터 말한다", () => {
    const { p, board, answer } = behind[0] as Row & { p: JanggiPuzzle };
    expect(judgeMove(p, puzzleState(p), parseMove("52-54"), 0)).toBe("wrong");
    expect(judgeMove(p, puzzleState(p), answer, 0)).toBe("next");
    expect(explainSolved(p, board, answer)[0]).toBe(
      "첫 수로 차를 55로 옮겨 두 궁이 마주 볼 세로줄에 세웠어요. 차가 그 줄을 노려서, 한의 궁은 15로 갈 수 없어요.",
    );
  });
});

describe("빅장을 막은 까닭", () => {
  const of = (rows: Row[], id: string) => {
    const r = rowOf(rows, id);
    return explainBarred(r.board, r.answer);
  };
  it("내 궁을 비킨 것, 사이에 선 것, 기물을 하나 더 세운 것, 갈 자리를 지킨 것을 갈라 말한다", () => {
    expect(of(facing, "facing-3")).toEqual([
      "궁을 86으로 비켜, 한이 다음 수에 두 궁을 마주 보게 할 수 없어요.",
    ]);
    expect(of(facing, "facing-2")[0]).toMatch(/^마를 66으로 옮겨 두 궁이/);
    expect(of(facing, "facing-11")).toEqual([
      "마를 55로 옮겨 두 궁 사이에 기물을 하나 더 세웠어요. 이제 한의 기물이 비켜도 빅장이 안 돼요.",
    ]);
    expect(of(behind, "mate-behind-2")).toEqual([
      "차를 16으로 옮겨 15·25를 지켰어요. 한의 궁이 그리로 가면 잡히니, 가서 빅장을 부를 수 없어요.",
    ]);
  });

  it.each(named([...trailing, ...behind]))(
    "%s: 한의 궁이 「갈 수 없다」·「가도 안 된다」는 자리가 엔진이 둘 수 있다는 자리와 같다",
    (_id, { board, answer }) => {
      const barred = barsBikjang(board, answer);
      if (!barred || barred.how === "leave" || barred.how === "second") return;
      const after = applyMove(board, answer);
      const open = barred.squares.filter((to) =>
        legalMoves(after, "h", false).some(
          (m) => after[m.from] === "hK" && m.to === to,
        ),
      );
      const text = explainBarred(board, answer).join(" ");
      const said = (pattern: RegExp) =>
        (pattern.exec(text)?.[1]?.split("·") ?? []).map(pointAt).sort();
      if (barred.how === "guard") {
        expect(open).toEqual([]);
        expect(said(/옮겨 ([\d·]+)[을를] 지켰어요/)).toEqual(
          [...barred.squares].sort(),
        );
        return;
      }
      expect(said(/한의 궁이 ([\d·]+)(?:으로|로) 가도/)).toEqual(open.sort());
      expect(said(/한의 궁은 ([\d·]+)(?:으로|로) 갈 수 없어요/)).toEqual(
        barred.squares.filter((s) => !open.includes(s)).sort(),
      );
    },
  );

  it("막지 못하는 수에는 까닭이 없다", () => {
    const { board } = behind[0] as Row;
    expect(barsBikjang(board, parseMove("52-54"))).toBeNull();
    expect(explainBarred(board, parseMove("52-54"))).toEqual([]);
  });

  it("둔 뒤에도 한이 빅장을 부를 수 있으면 어떤 수에도 까닭이 없다", () => {
    let still = 0;
    for (const { board } of [...facing, ...behind])
      for (const m of legalMoves(board, "c", false)) {
        const after = applyMove(board, m);
        if (kingsFacing(after) || facingMoves(after, "h").length === 0)
          continue;
        still++;
        expect(barsBikjang(board, m), name(m)).toBeNull();
      }
    expect(still).toBeGreaterThan(0);
  });
});

describe("틀린 까닭", () => {
  const wrongMoves = ({ p, board }: Row) =>
    legalMoves(board, "c", false).filter((m) => name(m) !== p.solution);

  it.each(named(trailing))(
    "%s(뒤짐): 틀린 수마다 빅장을 부른 것과 막지 못한 것을 가른다",
    (_id, row) => {
      for (const m of wrongMoves(row)) {
        const after = applyMove(row.board, m);
        const why = facingWrong(row.board, m);
        if (kingsFacing(after)) {
          expect(why?.wrong, name(m)).toBe("빅장이 되어 점수로 졌어요.");
          continue;
        }
        expect(why?.wrong, name(m)).toBe("한이 빅장을 불러 점수로 이겨요.");
        // 한의 궁이 갈 자리는 엔진이 빅장이 된다고 하는 자리 그대로다
        const king = facingMoves(after, "h").filter(
          (r) => after[r.from] === "hK",
        );
        if (king.length > 0)
          expect(why?.wrongHint, name(m)).toContain(
            `한의 궁이 ${king
              .map((r) => pointName(r.to))
              .sort()
              .join("·")}`,
          );
        else expect(why?.wrongHint, name(m)).toContain("한의 사가 비켜서");
      }
    },
  );

  it("앞선 판에서는 까닭을 따로 말하지 않는다(화면의 기본 글이 뜬다)", () => {
    for (const row of ahead)
      for (const m of wrongMoves(row))
        expect(facingWrong(row.board, m), row.p.id).toBeNull();
  });

  it.each(named(behind))(
    "%s: 첫 수가 외통 모양부터 아닌 것과 빅장으로 빠져나가는 것을 가른다",
    (_id, row) => {
      const said = new Set<string | undefined>();
      for (const m of wrongMoves(row)) {
        const why = mateBehindWrong(row.board, m);
        said.add(why?.wrong);
        const calls = facingMoves(applyMove(row.board, m), "h").length > 0;
        if (why === null)
          expect(calls && looksLikeMateInTwo(row.board, m), name(m)).toBe(
            false,
          );
        else if (kingsFacing(applyMove(row.board, m)))
          expect(why.wrong).toBe("빅장이 되어 점수로 졌어요.");
        else {
          expect(why.wrong).toBe("외통하기 전에 한이 빅장을 불러요.");
          expect(looksLikeMateInTwo(row.board, m), name(m)).toBe(true);
        }
      }
      expect(said).toContain(undefined);
      expect(said).toContain("외통하기 전에 한이 빅장을 불러요.");
    },
  );
});

describe("외통과 빅장이 겹칠 때", () => {
  it("두 궁이 마주 봐도 그 수가 외통이면 점수로 뒤져도 외통으로 이긴다(규칙 배우기 「빅장」)", () => {
    let state = createJanggiScenario({
      pieces: {
        "36": "hK",
        "69": "hN",
        "94": "cR",
        "95": "cK",
        "96": "cC",
        "08": "hC",
        "09": "hC",
      },
      me: "c",
    });
    const play = (seat: 0 | 1, move: Move) => {
      const done = step(state, seat, { type: "move", ...move });
      if (!done.ok) throw new Error(done.error);
      state = done.state;
    };
    play(0, parseMove("94-34"));
    play(1, legalMoves(state.board, "h", false)[0] as Move);
    play(0, mateInOneMoves(state.board, "c")[0] as Move);
    expect(kingsFacing(state.board)).toBe(true);
    expect(choLead(state.board)).toBeLessThan(0);
    expect(state.result).toMatchObject({ kind: "checkmate", seat: 0 });
  });
});
