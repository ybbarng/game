// 끝내기 문제에서 틀린 수를 두었을 때의 안내.
// - 표시된 곳 밖: 둘째 수에서는 그 수가 정답보다 나쁜지 확정하지 않았으므로 점수나 선수·후수를 말하면 거짓이 될 수 있다
// - 표시된 곳 안: 「백이 선수로 두고 남은 곳까지 가져가요」 같은 공통 안내가 틀린 수마다 참인지 판으로 본다
import {
  type Action,
  type BadukState,
  type Board,
  type Stone,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { settleMoves } from "./endgame-proof-suite";
import type { Endgame } from "./endgame-settle-suite";
import { ENDGAME_TEXT, endgameWrong } from "./endgame-wrong";
import { newAtari } from "./new-atari";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import {
  defenseFor,
  judgeMove,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";
import { endgameSpots } from "./study-explain";

function played(state: BadukState, seat: 0 | 1, action: Action) {
  const result = step(state, seat, action);
  if (!result.ok) throw new Error("둘 수 없는 수");
  return result.state;
}

const ENDGAMES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "endgame" ? [p] : [],
);

/** 물음이 곳을 부르는 글: 「끝내기가 두 곳(A·B) 남았어요」 */
const NAMES: Record<number, string> = { 2: "A·B", 3: "A·B·C", 4: "A·B·C·D" };

describe("표시된 곳 밖에 둔 끝내기의 안내", () => {
  it("모든 끝내기 묶음에서 밖에 두었다고만 말하고 표시된 곳 가운데서 고르라고 한다", () => {
    const modes = new Set<string>();
    for (const p of ENDGAMES) {
      const spots = spotsOf(p);
      const names = NAMES[spots.length] as string;
      const outside = puzzleState(p).board.flatMap((c, at) =>
        c === 0 && !spots.flat().includes(at) ? [at] : [],
      );
      expect(outside.length, p.id).toBeGreaterThan(0);
      for (const at of outside)
        expect(
          endgameWrong(p, at, puzzleState(p).board),
          `${p.id} ${at}`,
        ).toEqual({
          text: `${names} 밖에 뒀어요.`,
          hint: `${names} 가운데 한 곳에 둬요.`,
        });
      modes.add(p.mode);
    }
    expect([...modes].sort()).toEqual([
      "bigger",
      "compare",
      "double",
      "four",
      "four-reverse",
      "reverse",
      "sente",
    ]);
  });

  it("표시된 곳 안의 수에는 밖에 두었다고 하지 않는다", () => {
    for (const p of ENDGAMES)
      for (const at of spotsOf(p).flat())
        if (at !== solutionOf(p))
          expect(
            endgameWrong(p, at, puzzleState(p).board)?.text ?? "",
            `${p.id} ${at}`,
          ).not.toMatch(/밖/);
  });

  it("정답이 든 곳의 다른 점에 두면, 그런 점이 있는 문제마다 곳은 맞게 골랐다고 한다(공통 안내의 「작은 끝내기」·「후수」로 가지 않는다)", () => {
    const seen = new Map<string, number>();
    for (const p of ENDGAMES) {
      const { board } = puzzleState(p);
      const answer = solutionOf(p);
      const index = spotsOf(p).findIndex((s) => s.includes(answer));
      const near = (spotsOf(p)[index] ?? []).filter(
        (at) => at !== answer && board[at] === 0,
      );
      for (const at of near)
        expect(endgameWrong(p, at, board)?.text, `${p.id} ${at}`).toMatch(
          new RegExp(`^${"ABCD"[index]}[을를] 고른 것은 맞지만`),
        );
      seen.set(p.mode, (seen.get(p.mode) ?? 0) + near.length);
    }
    // 큰 끝내기 12·13번은 정답 곳에 다른 빈 점이 둘씩 있다
    expect(seen.get("bigger")).toBe(4);
  });

  it("큰 끝내기: 두 곳에 걸린 돌 수가 같은 판에서만, 작은 곳에 두면 빈 점까지 세라고 한다. 정답 곳이나 그 점은 부르지 않는다", () => {
    /** 작은 곳에 둔 수마다 나오는 안내 */
    const told = ENDGAMES.filter((p) => p.mode === "bigger").map((p) => {
      const small = spotsOf(p).filter((s) => !s.includes(solutionOf(p)));
      const hints = small
        .flat()
        .map((at) => endgameWrong(p, at, puzzleState(p).board));
      expect(hints.length, p.id).toBeGreaterThan(0);
      return [p.id, hints] as const;
    });
    expect(
      Object.fromEntries(told.filter(([, hints]) => hints.some(Boolean))),
    ).toEqual({
      "endgame-bigger-14": [
        {
          hint: "잡히거나 살아나는 돌은 두 곳 모두 한\u00a0점이에요. 누가 먼저 두느냐에 따라 주인이 바뀌는 빈\u00a0점까지 세어 견줘 봐요.",
        },
      ],
    });
  });

  it("둘째 수를 밖에 두면 아직 두지 않은 곳만 부른다", () => {
    const left = new Set<number>();
    for (const p of ENDGAMES) {
      const first = puzzleState(p);
      if (judgeMove(p, first, solutionOf(p), 0) !== "next") continue;
      const mine = played(first, 0, { type: "place", at: solutionOf(p) });
      const now = played(mine, 1, defenseFor(p, mine, 0));
      const spots = spotsOf(p);
      // 아무도 두지 않은 곳: 곳의 모든 점이 처음 판 그대로다
      const open = spots.flatMap((spot, i) =>
        spot.every((at) => now.board[at] === first.board[at]) ? ["ABC"[i]] : [],
      );
      const at = now.board.findIndex(
        (c, i) => c === 0 && !spots.flat().includes(i),
      );
      expect(endgameWrong(p, at, now.board), p.id).toEqual(
        open.length === 1
          ? {
              text: `${open[0]}가 아닌 곳에 뒀어요.`,
              hint: `${open[0]}에 둬요.`,
            }
          : {
              text: `${open.join("·")} 밖에 뒀어요.`,
              hint: `${open.join("·")} 가운데 한 곳에 둬요.`,
            },
      );
      left.add(open.length);
    }
    // 선수·역끝내기는 한 곳, 양선수는 두 곳이 남는다
    expect([...left].sort()).toEqual([1, 2]);
  });
});

type Mode = Endgame["mode"];
type Spot = ReturnType<typeof endgameSpots>[number];

const sizeOf = (spots: readonly Spot[]) =>
  spots.map((s) => s.size).sort((a, b) => b - a);
const gote = (s: Spot) => !s.blackSente && !s.whiteSente;
/** 백의 선수 자리 하나와 후수, 큰 것부터 */
const reverseAndGotes = (spots: readonly Spot[]) => {
  const own = spots.filter((s) => s.whiteSente && !s.blackSente);
  const rest = spots.filter(gote);
  return own.length === 1 && rest.length === spots.length - 1
    ? { reverse: own[0] as Spot, gotes: sizeOf(rest) }
    : null;
};
/** 「양선수, 흑의 선수, 큰 후수」에서 몇째인가. 같은 갈래면 큰 것이 먼저다 */
const order = (s: Spot) =>
  (s.blackSente ? (s.whiteSente ? 0 : 1) : 2) * 100 - s.size;

/** 갈래마다 안내 글의 핵심 말과, 그 말이 판에서 참인 조건(`answer`는 정답 곳, `rest`는 다른 곳) */
const SAID: Record<
  Mode,
  {
    hint: string;
    wrong: string;
    follow: string;
    fits: (answer: Spot, rest: Spot[]) => boolean;
  }
> = {
  bigger: {
    hint: "점수 차가 더 많이 나는 곳을",
    wrong: "작은 끝내기",
    follow: "",
    fits: (answer, rest) => rest.every((s) => s.size < answer.size),
  },
  sente: {
    hint: "두면 백 돌이 단수가 되는 곳이 있나 봐요. 백이 받아야 하는 수(선수)부터",
    wrong: "후수라 백이 남은 곳을 먼저 둬요",
    follow: "백이 받았어요",
    fits: (answer, rest) =>
      answer.blackSente && answer.mine.stones > 0 && rest.every(gote),
  },
  reverse: {
    hint: "백이 두면 흑 돌이 단수가 되는 곳(백의 선수)이 있나 봐요. 그곳을 흑이 먼저",
    wrong: "백이 선수로 두고 남은 곳까지 가져가요",
    follow: "백이 뒀어요",
    fits: (answer, rest) =>
      answer.whiteSente &&
      !answer.blackSente &&
      answer.theirs.stones > 0 &&
      rest.every(gote),
  },
  double: {
    hint: "흑이 두어도, 백이 두어도 상대 돌이 단수가 되는 곳을 찾아요. 그곳부터",
    wrong: "백이 양선수 자리에 선수로 둬요",
    follow: "백이 받았어요",
    fits: (answer, rest) =>
      answer.blackSente &&
      answer.whiteSente &&
      answer.mine.stones > 0 &&
      answer.theirs.stones > 0 &&
      rest.every(gote),
  },
  compare: {
    hint: "역끝내기 크기에 남은 작은 후수 크기를 더해, 큰 후수 크기와 견줘 봐요. 큰 쪽부터",
    wrong: "다른 순서보다 흑이 손해",
    follow: "",
    fits: (answer, rest) => {
      const parts = reverseAndGotes([answer, ...rest]);
      if (!parts) return false;
      const { reverse, gotes } = parts;
      const [big = 0, small = 0] = gotes;
      const first = reverse.size + small;
      if (first === big) return false;
      return first > big
        ? answer === reverse
        : answer !== reverse && answer.size === big;
    },
  },
  four: {
    hint: "양선수, 흑의 선수, 큰 후수 차례로",
    wrong: "다른 순서보다 흑이 손해",
    follow: "",
    fits: (answer, rest) =>
      rest.every((s) => order(answer) < order(s)) &&
      [answer, ...rest].every((s) => s.blackSente || gote(s)),
  },
  "four-reverse": {
    hint: "백의 선수 자리부터 막을 때와 가장 큰 후수부터 둘 때, 흑이 먼저 두는 두 곳의 크기를 더해",
    wrong: "다른 순서보다 흑이 손해",
    follow: "",
    // 역끝내기부터면 백이 가장 큰 후수를, 흑이 둘째를 둔다. 큰 후수부터면 백이 선수로 두고 둘째를, 흑이 셋째를 둔다
    fits: (answer, rest) => {
      const parts = reverseAndGotes([answer, ...rest]);
      if (!parts) return false;
      const { reverse, gotes } = parts;
      const [big = 0, second = 0, third = 0] = gotes;
      const blocked = reverse.size + second;
      const taken = big + third;
      if (blocked === taken) return false;
      return blocked > taken
        ? answer === reverse
        : answer !== reverse && answer.size === big;
    },
  },
};
const MODES = Object.keys(SAID) as Mode[];

describe("갈래마다의 공통 안내 글이 판의 사실과 이어진다", () => {
  it.each(MODES)("%s: 글에 제 핵심 말이 있고 다른 갈래의 말은 없다", (mode) => {
    const text = ENDGAME_TEXT[mode];
    for (const key of ["hint", "wrong", "follow"] as const) {
      const own = SAID[mode][key];
      if (own === "") expect(text[key]).toBe("");
      else expect(text[key]).toContain(own);
      for (const other of MODES)
        if (SAID[other][key] !== own && SAID[other][key] !== "")
          expect(text[key], other).not.toContain(SAID[other][key]);
    }
  });

  it.each(MODES)("%s: 모든 문제의 정답 곳이 그 말대로다", (mode) => {
    const own = ENDGAMES.filter((p) => p.mode === mode);
    expect(own.length).toBeGreaterThan(0);
    for (const p of own) {
      const spots = endgameSpots(p);
      const answer = spots.find((s) => s.spot.includes(solutionOf(p))) as Spot;
      const rest = spots.filter((s) => s !== answer);
      expect(SAID[mode].fits(answer, rest), p.id).toBe(true);
    }
  });

  it("「백이 받았어요」는 백이 단수가 된 돌을 받은 판에만, 「백이 뒀어요」는 다른 곳에 둔 판에만 나온다", () => {
    const seen = new Set<string>();
    for (const p of ENDGAMES) {
      const first = puzzleState(p);
      if (judgeMove(p, first, solutionOf(p), 0) !== "next") continue;
      const mine = played(first, 0, { type: "place", at: solutionOf(p) });
      const white = defenseFor(p, mine, 0);
      const { replies } = newAtari(first.board, solutionOf(p), 1);
      const answered = white.type === "place" && replies.includes(white.at);
      const text = answered ? "백이 받았어요" : "백이 뒀어요";
      expect(ENDGAME_TEXT[p.mode].follow, p.id).toContain(text);
      seen.add(text);
    }
    expect(seen.size).toBe(2);
  });
});

/** 그 편이 둘 때 가장 좋은 수(쉬기는 null)와, 그다음으로 좋은 수보다 몇 점 나은지. 확정하지 못하면 오류 */
function bestFor(p: Endgame, board: Board, who: Stone) {
  const marked = spotsOf(p).flat();
  // 표시된 곳에 두어 단수가 되는 돌의 자리와 활로까지 본다
  const near = marked.flatMap((move) =>
    ([1, 2] as const).flatMap((mover) => {
      if (board[move] !== 0) return [];
      const { at, replies } = newAtari(board, move, mover);
      return [...at, ...replies];
    }),
  );
  const { rows } = settleMoves(
    board,
    [...new Set([...marked, ...near])],
    who,
    100_000,
  );
  if (rows.some((r) => !r.proven)) throw new Error(`${p.id}: 모르는 수`);
  const mine = rows.map((r) => ({
    at: r.at,
    score: who === 1 ? r.low : -r.low,
  }));
  const top = Math.max(...mine.map((r) => r.score));
  return {
    moves: mine.flatMap((r) => (r.score === top ? [r.at] : [])),
    ahead: top - Math.max(...mine.map((r) => r.score).filter((s) => s < top)),
  };
}

describe("표시된 곳 안에 둔 틀린 수의 공통 안내가 판에서 참이다", () => {
  const put = (p: Endgame, board: Board, at: number, who: Stone) => {
    const placed = tryPlace(board, at, who);
    if (!placed.ok) throw new Error(`${p.id}: ${at}에 둘 수 없다`);
    // `bestFor`는 바로 되따낼 수 없는 자리를 모른다. 지금은 한 점을 따내는 수가 없다
    if (placed.captured.length === 1)
      throw new Error(`${p.id}: ${at}에서 한 점을 따내 패일 수 있다`);
    return placed.board;
  };
  /** 선수·역끝내기·양선수의 틀린 첫 수마다: 흑이 둔 판과, 백의 가장 좋은 수, 정답 곳, 아직 남은 곳 */
  const misses = (mode: Endgame["mode"]) =>
    ENDGAMES.filter((p) => p.mode === mode).flatMap((p) => {
      const first = puzzleState(p);
      const spots = spotsOf(p);
      const key = spots.find((s) => s.includes(solutionOf(p))) as number[];
      return spots.flat().flatMap((at) => {
        if (judgeMove(p, first, at, 0) !== "wrong") return [];
        const board = put(p, first.board, at, 1);
        const best = bestFor(p, board, 2).moves;
        const rest = spots.filter((s) => s !== key && !s.includes(at)).flat();
        return [{ p, board, best, key, rest }];
      });
    });

  it("선수 끝내기: 틀린 수 뒤에는 백이 남은 곳(흑의 선수 자리)에 두는 것만 가장 좋다", () => {
    const rows = misses("sente");
    expect(rows.length).toBeGreaterThan(0);
    for (const { p, best, key } of rows)
      expect(
        best.every((m) => m !== null && key.includes(m)),
        `${p.id}: ${best}`,
      ).toBe(true);
  });

  it.each(["reverse", "double"] as const)(
    "%s: 틀린 수 뒤에는 백이 정답 곳에 선수로 두고, 흑이 받으면 남은 곳에도 백이 둔다",
    (mode) => {
      const rows = misses(mode);
      expect(rows.length).toBeGreaterThan(0);
      for (const { p, board, best, key, rest } of rows) {
        const white = best.find((m) => m !== null && key.includes(m)) ?? null;
        if (white === null)
          throw new Error(`${p.id}: 백이 정답 곳에 두지 않는다(${best})`);
        const sente = put(p, board, white, 2);
        const answer = bestFor(p, sente, 1);
        // 선수: 흑이 받는 자리 하나가 다른 모든 수보다 2점 이상 낫고, 그 자리는 남은 곳이 아니다
        expect(answer.moves, p.id).toHaveLength(1);
        expect(answer.ahead, p.id).toBeGreaterThanOrEqual(2);
        const [reply] = answer.moves;
        expect(rest, p.id).not.toContain(reply);
        const after = bestFor(p, put(p, sente, reply as number, 1), 2).moves;
        expect(
          after.every((m) => m !== null && rest.includes(m)),
          p.id,
        ).toBe(true);
      }
    },
  );

  it("둘째 수를 남은 곳에 두면 어디든 맞아, 첫 수를 두고 하는 안내가 둘째 수에 나오지 않는다", () => {
    let seen = 0;
    for (const p of ENDGAMES) {
      const first = puzzleState(p);
      if (judgeMove(p, first, solutionOf(p), 0) !== "next") continue;
      const mine = played(first, 0, { type: "place", at: solutionOf(p) });
      const now = played(mine, 1, defenseFor(p, mine, 0));
      for (const at of spotsOf(p).flat()) {
        if (now.board[at] !== 0) continue;
        expect(judgeMove(p, now, at, 1), p.id).toBe("solved");
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
