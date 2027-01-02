// @vitest-environment node
// 바둑 문제 화면의 안내·틀린 수 글(`puzzle-words.ts`)이 그 글이 나오는 판마다 참인지 엔진으로 본다.
// 글은 통째로 견준다: 「먼저」·「마지막에」처럼 할 일을 가르는 말을 뒤집으면 실패하고, 글을 고치면 아래 확인도 함께 다시 읽는다
import {
  type BadukState,
  type Board,
  canLive,
  groupOf,
  koRecapturePoint,
  ladderMoves,
  legalPoints,
  neighbors,
  pointAt,
  type Stone,
  snapbackGain,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import {
  CAPTURE_FOLLOW,
  CAPTURE_TEXT,
  eyesFollow,
  eyesHint,
  KO_FIGHT_TEXT,
  KO_RETAKE_MISS,
  LIFE_WRONG,
  lifeHint,
  RACE_APPLY_TEXT,
  RACE_APPLY_WRONG,
  RACE_EYES_TEXT,
  RACE_TEXT,
} from "./puzzle-words";
import {
  BADUK_PUZZLE_SETS,
  type BadukPuzzle,
  type CaptureTheme,
  type KoFightMode,
  LIFE_SHAPE_NAMES,
} from "./puzzles";
import { raceLiberties } from "./race-eyes";
import { eyesJudgment } from "./race-eyes-quiz";
import {
  defenseFor,
  judgeEyesMove,
  judgeMove,
  koLossOf,
  koPointOf,
  lifeDepth,
  lifeProblem,
  PUZZLE_SIZE,
  playKey,
  puzzleState,
  raceProblem,
  solutionOf,
  targetOf,
  targetsOf,
} from "./study";
import { chainsAround, enclosedEyeSpace, eyeShaped } from "./study-explain";

type Of<K extends BadukPuzzle["kind"]> = Extract<BadukPuzzle, { kind: K }>;
type Capture = Of<"capture">;

const ALL = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles);
const ofKind = <K extends BadukPuzzle["kind"]>(kind: K) =>
  ALL.filter((p): p is Of<K> => p.kind === kind);
/** 하나도 없으면 아무것도 보지 않고 통과하므로 실패한다 */
const some = <T>(list: T[]): T[] => {
  expect(list.length).toBeGreaterThan(0);
  return list;
};
const put = (board: Board, at: number, stone: Stone): Board => {
  const placed = tryPlace(board, at, stone);
  if (!placed.ok) throw new Error(placed.error);
  return placed.board;
};
const libs = (board: Board, at: number) => groupOf(board, at).liberties;
const play = (state: BadukState, seat: 0 | 1, at: number) => {
  const r = step(state, seat, { type: "place", at });
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

/** 첫 수를 두고 백이 화면의 응수로 받은 판. 백이 쉬면 그대로 */
function afterReply(p: BadukPuzzle) {
  const mine = play(puzzleState(p), 0, solutionOf(p));
  const reply = step(mine, 1, defenseFor(p, mine, 0));
  if (!reply.ok) throw new Error(reply.error);
  return { mine, state: reply.state };
}

/** 활로 `at`에서 단수를 친 뒤 백이 남은 활로로 뻗은 판. 뻗을 수 없으면 null */
function runFrom(board: Board, target: number, at: number) {
  const hit = tryPlace(board, at, 1);
  if (!hit.ok) return null;
  const exits = libs(hit.board, target);
  const ran =
    exits.length === 1 ? tryPlace(hit.board, exits[0] as number, 2) : null;
  return ran?.ok ? { exit: exits[0] as number, board: ran.board } : null;
}

/** 노리는 백 돌의 두 활로: 정답 쪽과 다른 쪽 */
function twoSides(p: Capture) {
  const { board } = puzzleState(p);
  const target = targetOf(p);
  const all = libs(board, target);
  const right = solutionOf(p);
  expect(all).toHaveLength(2);
  expect(all).toContain(right);
  return {
    board,
    target,
    right,
    other: all.find((l) => l !== right) as number,
  };
}

/** 가로·세로 한 줄로 한 칸 떨어졌거나 대각선으로 이웃한 자리인가(「한 칸 떨어져」) */
function oneApart(a: number, b: number) {
  const dx = Math.abs((a % PUZZLE_SIZE) - (b % PUZZLE_SIZE));
  const dy = Math.abs(
    Math.floor(a / PUZZLE_SIZE) - Math.floor(b / PUZZLE_SIZE),
  );
  return dx * dx + dy * dy === 2 || (dx + dy === 2 && dx * dy === 0);
}

/** 두 쪽 모두 바로 단수를 치면 백이 뻗어 활로가 둘 넘게 되고, 정답은 △에 붙지 않고 한 칸 떨어졌다 */
function netFacts(p: Capture) {
  const { board } = puzzleState(p);
  const target = targetOf(p);
  const exits = libs(board, target);
  for (const at of exits) {
    const ran = runFrom(board, target, at);
    expect(ran && libs(ran.board, target).length, p.id).toBeGreaterThan(1);
  }
  const right = solutionOf(p);
  expect(exits, p.id).not.toContain(right);
  expect(
    groupOf(board, target).stones.some((s) => oneApart(s, right)),
    p.id,
  ).toBe(true);
}

const CAPTURE_FACTS: Record<
  CaptureTheme,
  { hint: string; follow?: string; holds: (p: Capture) => void }
> = {
  atari: {
    hint: "단수를 어느 쪽에서 치느냐가 중요해요. 백이 넓은 쪽으로 못 나오게 막아요.",
    holds: (p) => {
      // 백이 먼저 나가면 활로가 더 많아지는 쪽(넓은 쪽)이 정답이다
      const { board, target, right, other } = twoSides(p);
      const wide = (at: number) => libs(put(board, at, 2), target).length;
      expect(wide(right), p.id).toBeGreaterThan(wide(other));
    },
  },
  ladder: {
    hint: "계속 단수를 치며 몰아요. 백이 뻗을 때마다 활로가 둘을 넘지 않아야 해요.",
    holds: (p) => {
      const { board, target, right, other } = twoSides(p);
      expect(ladderMoves(board, 1, target, right), p.id).not.toBeNull();
      expect(ladderMoves(board, 1, target, other), p.id).toBeNull();
      // 정답부터 맞는 수만 이어 두면 백이 받을 때마다 활로가 둘을 넘지 않는다
      let state = puzzleState(p);
      let move = right;
      for (let i = 0; i < 30; i++) {
        state = play(state, 0, move);
        if (state.board[target] !== 2) return;
        expect(libs(state.board, target), p.id).toHaveLength(1);
        const reply = step(state, 1, defenseFor(p, state, i));
        if (!reply.ok) throw new Error(reply.error);
        state = reply.state;
        const next = libs(state.board, target);
        expect(next.length, p.id).toBeLessThanOrEqual(2);
        move = next.find(
          (l) => judgeMove(p, state, l, i + 1) !== "wrong",
        ) as number;
      }
      throw new Error(`${p.id}: 축이 끝나지 않는다`);
    },
  },
  net: {
    hint: "바로 단수를 치면 백이 뻗어 단수에서 벗어나요. 한 칸 떨어져 길을 막아 봐요.",
    holds: netFacts,
  },
  snapback: {
    hint: "백 무리에 붙은 빈 자리에 일부러 들어가 봐요. 따이더라도 다시 두면 더 많이 따내요.",
    follow: "같은 자리에 다시 두어 되따내세요.",
    holds: (p) => {
      const { board, target, right } = twoSides(p);
      expect(snapbackGain(board, 1, target, right), p.id).toBeGreaterThan(1);
      // 백은 화면에서 늘 그 한 점을 따내고, 같은 자리에 두면 노리는 돌을 되따낸다
      const { state } = afterReply(p);
      expect(state.board[right], p.id).toBe(0);
      expect(play(state, 0, right).board[target], p.id).toBe(0);
    },
  },
  ko: {
    hint: "백 돌 하나를 따내면서 △ 백 돌을 단수로 만드는 자리를 찾아요.",
    follow: "백은 되따내지 못했어요. 이제 따내세요.",
    holds: (p) => {
      const { board } = puzzleState(p);
      const target = targetOf(p);
      const fits = board.flatMap((_, at) => {
        const r = tryPlace(board, at, 1);
        return r.ok &&
          r.captured.length === 1 &&
          r.board[target] === 2 &&
          libs(r.board, target).length === 1
          ? [at]
          : [];
      });
      expect(fits, p.id).toEqual([solutionOf(p)]);
      const back = koRecapturePoint(board, solutionOf(p), 1) as number;
      expect(back, p.id).not.toBeNull();
      const { mine, state } = afterReply(p);
      expect(step(mine, 1, { type: "place", at: back }).ok, p.id).toBe(false);
      expect(state.board[solutionOf(p)], p.id).toBe(1);
      expect(libs(state.board, target), p.id).toHaveLength(1);
    },
  },
  "long-ladder": {
    hint: "단수를 치면 백은 남은 활로로 뻗어요. 그 자리의 위·아래·왼쪽·오른쪽에 흑 돌이 있어야 뻗어도 활로가 둘뿐이라 다시 단수를 칠 수 있어요.",
    holds: (p) => {
      const { board, target, right, other } = twoSides(p);
      const good = runFrom(board, target, right);
      const bad = runFrom(board, target, other);
      if (!good || !bad) throw new Error(p.id);
      const blackBeside = (exit: number) =>
        neighbors(exit, PUZZLE_SIZE).some((n) => board[n] === 1);
      expect(
        [good, bad].map((r) => [
          blackBeside(r.exit),
          libs(r.board, target).length,
        ]),
        p.id,
      ).toEqual([
        [true, 2],
        [false, 3],
      ]);
    },
  },
  "blocked-net": {
    hint: "두 쪽 단수 모두 축머리에 막혀요. 바로 단수 치지 않고 한 칸 떨어져 백이 나올 길을 막아 봐요.",
    holds: (p) => {
      netFacts(p);
      // 두 쪽 모두 축이 안 되고, 축머리 둘을 치우면 두 쪽 모두 축이 된다
      const { board } = puzzleState(p);
      const target = targetOf(p);
      const open = [...board];
      for (const b of some([...(p.breakers ?? [])]))
        open[pointAt(b, PUZZLE_SIZE)] = 0;
      for (const at of libs(board, target)) {
        expect(ladderMoves(board, 1, target, at), p.id).toBeNull();
        expect(ladderMoves(open, 1, target, at), p.id).not.toBeNull();
      }
    },
  },
  breaker: {
    hint: "단수와 뻗기를 번갈아 둔다고 생각하며 두 쪽 길을 따라가 봐요. 길 위나 바로 옆에 □ 돌이 나오는 쪽은 안 돼요.",
    holds: (p) => {
      const { board, target, right, other } = twoSides(p);
      const breaker = pointAt(p.breaker as string, PUZZLE_SIZE);
      /** 단수와 뻗기만 번갈아 두는 모든 길에서 백이 □와 이어지는 판이 있나 */
      const meets = (b: Board, at: number, left: number): boolean => {
        const ran = left > 0 ? runFrom(b, target, at) : null;
        if (!ran) return false;
        const g = groupOf(ran.board, target);
        if (g.stones.includes(breaker)) return true;
        return (
          g.liberties.length === 2 &&
          g.liberties.some((l) => meets(ran.board, l, left - 1))
        );
      };
      expect([meets(board, right, 12), meets(board, other, 12)], p.id).toEqual([
        false,
        true,
      ]);
      expect(ladderMoves(board, 1, target, right), p.id).not.toBeNull();
      expect(ladderMoves(board, 1, target, other), p.id).toBeNull();
    },
  },
  "throw-in": {
    hint: "바로 단수를 치면 백이 이어 나가요. 백이 이어 나갈 자리에 먼저 한 점을 넣어 봐요.",
    holds: (p) => {
      const { board, target, right, other } = twoSides(p);
      const ran = runFrom(board, target, other);
      expect(ran?.exit, p.id).toBe(right);
      expect(ran && libs(ran.board, target).length, p.id).toBeGreaterThan(1);
      // 넣은 한 점은 백이 따낸다
      expect(afterReply(p).state.board[right], p.id).not.toBe(1);
    },
  },
  "double-atari": {
    hint: "△ 두 무리의 활로를 하나씩 세어 봐요. 두 무리 모두에 붙은 빈 자리에 두면 둘 다 단수가 돼요.",
    follow: "백이 한쪽을 살렸어요. 남은 쪽을 따내세요.",
    holds: (p) => {
      const { board } = puzzleState(p);
      const [a, b] = targetsOf(p) as [number, number];
      const both = libs(board, a).filter((l) => libs(board, b).includes(l));
      expect(both, p.id).toEqual([solutionOf(p)]);
      const { mine, state } = afterReply(p);
      const counts = (x: BadukState) =>
        [a, b].map((t) => libs(x.board, t).length);
      expect(counts(mine), p.id).toEqual([1, 1]);
      expect(
        counts(state).filter((n) => n === 1),
        p.id,
      ).toHaveLength(1);
    },
  },
  "connect-die": {
    hint: "△ 백 돌의 활로 둘 가운데 한쪽에서 단수를 쳐요. 백이 남은 활로에 두어 이어도, 이어진 무리의 활로가 하나뿐인 쪽을 골라요.",
    follow: "백이 받았어요. 이제 따내세요.",
    holds: (p) => {
      const { board, target, right, other } = twoSides(p);
      const after = [right, other].map((at) => {
        const ran = runFrom(board, target, at);
        if (!ran) throw new Error(p.id);
        return {
          one: libs(ran.board, target).length === 1,
          joined:
            groupOf(ran.board, target).stones.length >
            groupOf(board, target).stones.length + 1,
        };
      });
      expect(
        after.map((a) => a.one),
        p.id,
      ).toEqual([true, false]);
      expect(after[0]?.joined, p.id).toBe(true);
      const { mine, state } = afterReply(p);
      expect(defenseFor(p, mine, 0).type, p.id).toBe("place");
      expect(libs(state.board, target), p.id).toHaveLength(1);
    },
  },
};

describe("잡기: 첫 수를 틀렸을 때의 도움말과 둘째 수 안내", () => {
  it.each(Object.keys(CAPTURE_FACTS) as CaptureTheme[])(
    "%s: 글이 판마다 참이다",
    (theme) => {
      const { hint, follow, holds } = CAPTURE_FACTS[theme];
      expect(CAPTURE_TEXT[theme]).toEqual(follow ? { hint, follow } : { hint });
      for (const p of some(ofKind("capture").filter((c) => c.theme === theme)))
        holds(p);
    },
  );

  it("따로 적지 않은 둘째 수 안내는 「계속 몰아 따내세요.」다", () => {
    expect(CAPTURE_FOLLOW).toBe("계속 몰아 따내세요.");
  });
});

describe("패", () => {
  const fights = (mode: KoFightMode) =>
    some(ofKind("kofight").filter((p) => p.mode === mode));
  /** 백이 `at`의 흑 무리(또는 흑이 백 무리)를 다음 수에 따낼 수 있나: 하나뿐인 활로에 두어 본다 */
  const taken = (board: Board, at: number, by: Stone) => {
    const [only, ...rest] = libs(board, at);
    return (
      rest.length === 0 &&
      only !== undefined &&
      put(board, only, by)[at] !== board[at]
    );
  };

  it("팻감 쓰기: ×에는 지금 둘 수 없고, 활로가 둘인 백 무리는 팻감이 노리는 하나뿐이며, 받지 않으면 따낸다", () => {
    expect(KO_FIGHT_TEXT.threat).toEqual({
      prompt: "× 자리는 지금 되따낼 수 없어요. 팻감을 쓰세요.",
      follow: "백이 받았어요. 이제 패를 되따내세요.",
      hint: "활로가 둘인 백 돌을 찾아 단수를 쳐요. 백이 받지 않으면 따낼 수 있어야 팻감이에요.",
      solved: "되따냈어요!",
      wrong: "그 수는 팻감이 아니에요.",
    });
    expect(KO_RETAKE_MISS).toEqual({
      wrong: "그 수로는 패를 되따내지 못해요.",
      hint: "팻감을 쓰기 전에 × 표시가 있던 자리에 이제 둘 수 있어요. 그곳에 두면 패를 되따내요.",
    });
    for (const p of fights("threat")) {
      const start = puzzleState(p);
      const ko = koPointOf(p);
      const target = targetOf(p);
      expect(step(start, 0, { type: "place", at: ko }).ok, p.id).toBe(false);
      const twos = start.board.flatMap((c, at) =>
        c === 2 && libs(start.board, at).length === 2 ? [at] : [],
      );
      expect(twos, p.id).toEqual(
        [...groupOf(start.board, target).stones].sort((a, b) => a - b),
      );
      const { mine, state } = afterReply(p);
      expect(taken(mine.board, target, 1), p.id).toBe(true);
      expect(libs(state.board, target).length, p.id).toBeGreaterThan(1);
      // 되따내면 백 돌이 하나 준다
      const whites = (b: Board) => b.filter((c) => c === 2).length;
      expect(whites(play(state, 0, ko).board), p.id).toBe(
        whites(state.board) - 1,
      );
      // 다른 수는 백을 새로 단수로 몰지 못한다
      for (const at of legalPoints(start)) {
        if (at === solutionOf(p)) continue;
        const next = put(start.board, at, 1);
        expect(
          twos.some((t) => next[t] === 2 && taken(next, t, 1)),
          `${p.id} ${at}`,
        ).toBe(false);
      }
    }
  });

  it("팻감 받기: △는 활로가 하나뿐이고, 그 활로에 두면 이웃 흑 돌과 이어지며, 다른 수는 △를 잃는다", () => {
    expect(KO_FIGHT_TEXT.answer).toEqual({
      prompt: "백이 팻감을 썼어요. △ 흑 돌을 살려 받으세요.",
      follow: "",
      hint: "△ 흑 돌은 활로가 하나뿐이에요. 그 활로에 두어 이웃 흑 돌과 이어요.",
      solved: "받았어요!",
      wrong: "그 수로는 △ 흑 돌을 잃어요.",
    });
    for (const p of fights("answer")) {
      const start = puzzleState(p);
      const target = targetOf(p);
      const before = groupOf(start.board, target);
      expect(before.liberties, p.id).toEqual([solutionOf(p)]);
      const saved = groupOf(put(start.board, solutionOf(p), 1), target);
      expect(saved.stones.length, p.id).toBeGreaterThan(
        before.stones.length + 1,
      );
      expect(saved.liberties.length, p.id).toBeGreaterThan(1);
      for (const at of legalPoints(start))
        if (at !== solutionOf(p))
          expect(
            taken(put(start.board, at, 1), target, 2),
            `${p.id} ${at}`,
          ).toBe(true);
    }
  });

  it("패 잇기: 패를 지면 잃는 흑 돌이 △보다 많아 이어야 하고, 다른 수를 두면 백이 되따낼 수 있다", () => {
    expect(KO_FIGHT_TEXT.connect).toEqual({
      prompt: "백이 팻감을 썼어요. 받을지, 패를 이을지 골라 두세요.",
      follow: "",
      hint: "△ 흑 돌 수와, 백이 패를 되따내면 잃는 흑 돌 수를 세어 봐요. 잃는 돌이 더 많으면 패를 이어요.",
      solved: "패를 이었어요!",
      wrong: "그 수로는 패를 지고 돌을 더 많이 잃어요.",
    });
    for (const p of fights("connect")) {
      const start = puzzleState(p);
      expect(koLossOf(p), p.id).toBeGreaterThan(
        groupOf(start.board, targetOf(p)).stones.length,
      );
      expect(solutionOf(p), p.id).toBe(koPointOf(p));
      for (const at of legalPoints(start))
        if (at !== solutionOf(p))
          expect(
            step(play(start, 0, at), 1, { type: "place", at: koPointOf(p) }).ok,
            `${p.id} ${at}`,
          ).toBe(true);
    }
  });
});

describe("수상전", () => {
  const races = ofKind("race");

  it("한 수 수상전: 정답은 백 무리에만 붙은 공배이고, 공동 공배를 메우면 흑 공배도 준다", () => {
    // 「백이 먼저 흑 무리를 따내요」가 정답 말고 모든 수에 참인지는 widen-race·race-outside 시험이 본다
    expect(RACE_TEXT).toEqual({
      prompt: "수상전이에요. △ 백 무리를 먼저 따내세요.",
      solved: "수상전에서 이겼어요!",
      wrong: "그 수로는 백이 먼저 흑 무리를 따내요.",
      hint: "두 무리가 함께 쓰는 공동 공배를 메우면 흑 공배도 줄어요. 백 무리에만 붙은 바깥 공배를 찾아요.",
    });
    for (const p of some(races.filter((r) => !r.playOut && !r.eyes))) {
      const { board } = puzzleState(p);
      const { black, white } = raceProblem(p);
      const mine = libs(board, black);
      expect(libs(board, white), p.id).toContain(solutionOf(p));
      expect(mine, p.id).not.toContain(solutionOf(p));
      for (const at of mine.filter((l) => libs(board, white).includes(l))) {
        const filled = tryPlace(board, at, 1);
        if (filled.ok)
          expect(libs(filled.board, black), p.id).not.toContain(at);
      }
    }
  });

  it("끝까지 두는 수상전: 글은 race-apply·race-apply-play-suite가 수순마다 본 차례를 말한다", () => {
    expect(RACE_APPLY_TEXT).toEqual({
      prompt: "수상전을 끝까지 두어 △ 백 무리를 따내세요.",
      follow: "백이 흑 공배를 메웠어요. 계속 두어 △ 백 무리를 따내세요.",
      solved: "수상전을 끝까지 두어 이겼어요!",
      hint: "백이 두면 넓은 빈 곳으로 나가거나 약한 백 돌과 이어지는 자리, 흑이 두면 약한 흑 돌과 이어져 흑 공배가 느는 자리를 먼저 찾아요. 그다음은 메운 돌이 단수가 되지 않는 백의 바깥 공배부터 메우고, 공동 공배는 마지막에 메워요.",
    });
    expect(RACE_APPLY_WRONG).toEqual({
      lose: "그 수로는 백이 먼저 흑 무리를 따내요.",
      noCapture: "그 수는 백 무리의 공배를 메우지 않아요.",
      selfAtari:
        "그 자리를 지금 메우면 메운 흑 돌이 단수가 되어 백이 따낼 수 있어요.",
    });
  });

  it("유가무가·큰 눈: 흑이 따내는 문제를 맞는 수로 모두 따라가면, 어느 판에서든 도움말대로 고른 수는 모두 맞다", () => {
    expect(RACE_EYES_TEXT).toEqual({
      judge:
        "흑이 먼저 둘 때 □ 흑 무리와 △ 백 무리의 수를 세고, 누가 먼저 따낼지 골라요.",
      prompt: "판단대로 흑이 먼저 따내요. 끝까지 두어 △ 백 무리를 따내세요.",
      follow: "계속 두어 △ 백 무리를 따내세요.",
      passed: "백이 쉬었어요. 계속 두어 △ 백 무리를 따내세요.",
      solved: "수상전을 끝까지 두어 이겼어요!",
      judged: "수를 바르게 세어 판단했어요!",
    });
    const FILL =
      "△ 백 무리의 공배를 하나씩 메워요. 메울 자리가 여럿이면, 자리마다 흑 돌을 놓았을 때 그 돌의 활로를 세어 봐요. 이어진 흑 돌의 활로도 함께 세고, 가장 많은 자리를 골라요. 내 눈은 메우지 않아요.";
    const TAKE = "흑 무리가 단수예요. 흑 눈 안에 들어온 백 돌을 먼저 따내요.";
    const count = { take: 0, fill: 0, trap: 0, noEye: 0, played: 0, passed: 0 };
    for (const p of some(
      races.filter(
        (r) => r.eyes && eyesJudgment({ ...r, eyes: r.eyes }).winner === 1,
      ),
    )) {
      const prob = raceProblem(p);
      const seen = new Set<string>();
      const walk = (state: BadukState, at: number) => {
        const key = playKey(state.board);
        if (seen.has(key)) return;
        seen.add(key);
        // 글이 부르는 △ 백 무리의 표시는 이 돌에 붙는다(BadukPuzzleScreen `marks`)
        expect(state.board[prob.white], p.id).toBe(2);
        const fills = libs(state.board, prob.white);
        const split = raceLiberties(state.board, prob);
        const eye = split?.black.eye ?? [];
        const right = (m: number) =>
          judgeEyesMove(p, state, m, at).verdict !== "wrong";
        const text = eyesHint(p, state.board);
        if (text === TAKE) {
          count.take++;
          // 흑의 하나뿐인 활로가 흑 눈 안이고, 맞는 수는 거기 두어 백 돌을 따내는 것뿐이다
          const only = libs(state.board, prob.black);
          expect(only, p.id).toHaveLength(1);
          expect(eye, p.id).toContain(only[0]);
          const took = tryPlace(state.board, only[0] as number, 1);
          expect(took.ok && took.captured.length, p.id).toBeGreaterThan(0);
          expect(legalPoints(state).filter(right), p.id).toEqual(only);
        } else {
          count.fill++;
          expect(text).toBe(FILL);
          // 한 무리에 눈이 둘 이상인 판은 눈을 가리지 못한다. 그 판에서는 눈을 빼지 않고 메울 자리 모두로 본다
          if (!split) count.noEye++;
          const spots = legalPoints(state)
            .filter((m) => fills.includes(m) && !eye.includes(m))
            .map((m) => ({ m, left: libs(put(state.board, m, 1), m).length }));
          const most = Math.max(...spots.map((s) => s.left));
          const picked = spots.filter((s) => s.left === most).map((s) => s.m);
          expect(picked.length, p.id).toBeGreaterThan(0);
          expect(
            picked.filter((m) => !right(m)),
            `${p.id} ${[...state.board].join("")}`,
          ).toEqual([]);
          if (spots.some((s) => !right(s.m))) count.trap++;
        }
        for (const move of legalPoints(state)) {
          const { verdict, reason } = judgeEyesMove(p, state, move, at);
          if (reason === "noCapture") expect(fills, p.id).not.toContain(move);
          if (verdict !== "next") continue;
          const mine = play(state, 0, move);
          const reply = defenseFor(p, mine, at);
          const theirs = step(mine, 1, reply);
          if (!theirs.ok) throw new Error(theirs.error);
          // 백이 쉰 판에서만 쉬었다고 알린다
          const passed = reply.type === "pass";
          count[passed ? "passed" : "played"]++;
          expect(eyesFollow(theirs.state), p.id).toBe(
            passed ? RACE_EYES_TEXT.passed : RACE_EYES_TEXT.follow,
          );
          walk(theirs.state, at + 1);
        }
      };
      walk(puzzleState(p), 0);
    }
    // 건너뛴 판은 없다. 본 판의 수: 따내라는 판, 메우라는 판, 그 가운데 메우면 지는 자리도 있는 판과 눈을 가리지 못한 판
    expect(count).toEqual({
      take: 9,
      fill: 160,
      trap: 22,
      noEye: 22,
      played: 231,
      passed: 25,
    });
  });
});

describe("사활", () => {
  const lives = ofKind("life");

  /** `owner` 돌이 없는 자리(빈 자리와 안에 든 상대 돌)를 이은 덩이 가운데 정한 자리의 빈 칸이 든 것의 수 */
  function rooms(board: Board, area: readonly number[], owner: Stone) {
    const seen = new Set<number>();
    let n = 0;
    for (const from of area) {
      if (board[from] !== 0 || seen.has(from)) continue;
      n++;
      const stack = [from];
      seen.add(from);
      while (stack.length > 0)
        for (const q of neighbors(stack.pop() as number, PUZZLE_SIZE))
          if (board[q] !== owner && !seen.has(q)) {
            seen.add(q);
            stack.push(q);
          }
    }
    return n;
  }

  it("틀린 수는 살리는 문제면 살 수 없고, 잡는 문제면 백이 산다(life.test.ts가 수마다 읽는다)", () => {
    expect(LIFE_WRONG).toEqual({
      live: "그 수로는 살 수 없어요.",
      kill: "그 수로는 백이 살아요.",
    });
  });

  it("도움말이 갈래마다 그 판에서 참이다", () => {
    const kinds = new Set<string>();
    for (const p of some(lives)) {
      const { board } = puzzleState(p);
      const problem = lifeProblem(p);
      const { area } = problem;
      const right = solutionOf(p);
      const mine = put(board, right, 1);
      const edge = neighbors(right, PUZZLE_SIZE).length < 4;
      if (p.shape) {
        kinds.add("shape");
        // 급소를 상대가 먼저 차지하면 결과가 뒤집힌다는 것은 life.test.ts가 본다
        expect(lifeHint(p)).toBe(
          `${LIFE_SHAPE_NAMES[p.shape]}의 급소를 먼저 차지해요.`,
        );
      } else if (p.widen) {
        kinds.add("widen");
        expect(lifeHint(p)).toBe(
          "눈 자리가 좁아요. 판 맨 끝 줄에서 백이 들어올 길목을 먼저 막아요.",
        );
        const before = enclosedEyeSpace(board, area);
        expect(edge, p.id).toBe(true);
        expect(before, p.id).not.toContain(right);
        expect(enclosedEyeSpace(mine, area).length, p.id).toBeGreaterThan(
          before.length,
        );
      } else if (p.narrow) {
        kinds.add("narrow");
        expect(lifeHint(p)).toBe(
          "백이 판 맨 끝 줄에 두면 눈 자리가 넓어져요. 그 길목을 먼저 막아요.",
        );
        expect(edge, p.id).toBe(true);
        expect(
          enclosedEyeSpace(put(board, right, 2), area, 2).length,
          p.id,
        ).toBeGreaterThan(enclosedEyeSpace(board, area, 2).length);
      } else if (p.falseEye) {
        kinds.add("falseEye");
        expect(lifeHint(p)).toBe(
          "사방이 백 돌로 막힌 빈 자리 둘레를 봐요. 둘레 백 돌이 이어질 자리에 흑이 먼저 둬요.",
        );
        // 둘레가 끊긴 자리가 있고, 백이 정답에 두면 한 무리로 이어진다
        const cut = area.filter(
          (q) => eyeShaped(board, q, 2) && chainsAround(board, q) > 1,
        );
        expect(cut, p.id).toHaveLength(1);
        expect(chainsAround(put(board, right, 2), cut[0] as number), p.id).toBe(
          1,
        );
      } else if (p.goal === "live") {
        kinds.add("live");
        expect(lifeHint(p)).toBe("눈 자리를 둘로 나누는 곳을 찾아요.");
        // 안에 든 백 돌까지 한 덩이이던 눈 자리가 둘 넘게 나뉜다
        expect(rooms(board, area, 1), p.id).toBe(1);
        expect(rooms(mine, area, 1), p.id).toBeGreaterThan(1);
      } else {
        kinds.add("kill");
        expect(lifeHint(p)).toBe(
          "백이 두면 두 눈이 되는 자리(급소)를 먼저 차지해요.",
        );
        const white = put(board, right, 2);
        expect(canLive(white, problem, 1, lifeDepth(p) - 1), p.id).toBe(true);
        expect(rooms(white, area, 2), p.id).toBeGreaterThan(1);
      }
    }
    expect([...kinds].sort()).toEqual([
      "falseEye",
      "kill",
      "live",
      "narrow",
      "shape",
      "widen",
    ]);
  });
});
