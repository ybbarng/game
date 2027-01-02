/**
 * 따내기 문제의 글이 판에서 참인지. 맞는 수와 화면의 백 응수로 닿는 판을 모두 따라가며 흑의 틀린 수마다, 화면이 말한
 * 까닭을 엔진과 다른 읽기(`race-outside-suite.ts`, 두 편 모두 돌에 닿은 모든 빈자리까지 봄)로 다시 본다
 */
import {
  type BadukState,
  groupOf,
  legalPoints,
  pointAt,
  pointName,
  step,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import {
  type CaptureMidHint,
  type CaptureWrong,
  captureMidHint,
  captureMidHintText,
  capturePrompt,
  captureWrong,
  captureWrongText,
} from "./capture-words";
import { BADUK_PUZZLE_SETS, isLadder } from "./puzzles";
import { type Capture, captureReader, laddersFrom } from "./race-outside-suite";
import { nextMove } from "./reveal";
import {
  defenseFor,
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  targetOf,
  targetsOf,
} from "./study";
import { explainSolved, timesText } from "./study-explain";

const captures = BADUK_PUZZLE_SETS.flatMap((s) =>
  s.puzzles.filter((p): p is Capture => p.kind === "capture"),
);
const ladders = captures.filter(isLadder);
const find = (id: string) => {
  const p = captures.find((c) => c.id === id);
  if (!p) throw new Error(`${id} 문제가 없다`);
  return p;
};
const at = (name: string) => pointAt(name, PUZZLE_SIZE);
const named = (p: number) => pointName(p, PUZZLE_SIZE);

interface Spot {
  state: BadukState;
  /** 앞서 흑이 둔 수 */
  played: number;
  line: string;
}

/** 흑이 `move`에 두고 백이 화면처럼 받은 판. 흑이 따냈으면 null */
function after(p: Capture, { state, played, line }: Spot, move: number) {
  if (judgeMove(p, state, move, played) !== "next") return null;
  const mine = step(state, 0, { type: "place", at: move });
  if (!mine.ok) throw new Error(mine.error);
  const theirs = step(mine.state, 1, defenseFor(p, mine.state, played));
  if (!theirs.ok) throw new Error(theirs.error);
  return {
    state: theirs.state,
    played: played + 1,
    line: `${line} ${named(move)}`,
  };
}

/** 맞는 수를 모두 따라가 닿는 판(같은 횟수의 같은 판은 한 번) */
function spotsOf(p: Capture): Spot[] {
  const out: Spot[] = [{ state: puzzleState(p), played: 0, line: p.id }];
  const seen = new Set<string>();
  for (const spot of out)
    for (const move of legalPoints(spot.state)) {
      const next = after(p, spot, move);
      if (!next) continue;
      const key = `${next.played} ${next.state.board.join("")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(next);
    }
  return out;
}
const spots = new Map(captures.map((p) => [p, spotsOf(p)]));
const spotsAt = (p: Capture) => spots.get(p) as Spot[];
const midSpots = captures.flatMap((p) =>
  spotsAt(p)
    .filter((s) => s.played > 0)
    .map((s) => ({ p, ...s })),
);

/** 둘레의 돌에도 닿지 않는 자리는 차례마다 하나만 본다(나머지도 손을 뺀 것과 같다) */
function movesToTry(state: BadukState) {
  const legal = legalPoints(state);
  const near = (p: number) => {
    const row = Math.floor(p / PUZZLE_SIZE);
    const col = p % PUZZLE_SIZE;
    return state.board.some(
      (c, q) =>
        c !== 0 &&
        Math.abs(Math.floor(q / PUZZLE_SIZE) - row) +
          Math.abs((q % PUZZLE_SIZE) - col) <=
          1,
    );
  };
  return [...legal.filter(near), ...legal.filter((p) => !near(p)).slice(0, 1)];
}

function dishonest(p: Capture): string[] {
  const within = captureReader(p);
  /** 말한 까닭이 그 차례의 판에서 참인가 */
  const honest = (
    { state, played }: Spot,
    move: number,
    kind: CaptureWrong,
  ) => {
    const { board } = state;
    const left = p.within - played;
    const libs = (b: typeof board) => groupOf(b, targetOf(p)).liberties.length;
    const placed = tryPlace(board, move, 1);
    if (!placed.ok) return false;
    switch (kind) {
      case "notTaken":
        return libs(board) === 1 && placed.board[targetOf(p)] === 2;
      case "noAtari":
        return libs(placed.board) > 1;
      case "noLadder": {
        const stones = (color: number) =>
          board.flatMap((c, q) => (c === color ? [named(q)] : []));
        return (
          libs(placed.board) === 1 &&
          !laddersFrom({ ...p, black: stones(1), white: stones(2) }, move)
        );
      }
      case "notInTime":
        return !within(board, move, left);
      case "lateCapture":
        return within(board, move, left + 1) && !within(board, move, left);
    }
  };
  return spotsAt(p).flatMap((spot) =>
    movesToTry(spot.state).flatMap((move) => {
      if (judgeMove(p, spot.state, move, spot.played) !== "wrong") return [];
      const kind = captureWrong(p, spot.state, move, spot.played);
      return honest(spot, move, kind)
        ? []
        : [`${spot.line} ${named(move)} ${kind}`];
    }),
  );
}

describe("따내기의 틀린 수 글", () => {
  it.each(captures.map((p) => [p.id, p]))(
    "%s: 틀린 수마다 화면이 말한 까닭이 참이다",
    (_id, p) => {
      expect(dishonest(p)).toEqual([]);
    },
  );

  it.each([
    ["atari-1", "G1", "그 수로는 두 번 안에 따낼 수 없어요."],
    ["atari-7", "J1", "그 수로도 따낼 수 있지만 더 늦어요."],
    ["ladder-6", "F3", "그 수로는 축으로 잡을 수 없어요."],
    ["ladder-6", "A9", "그 수로는 △ 백 돌이 단수가 되지 않아요."],
  ])("%s에서 %s에 두면 「%s」", (id, move, text) => {
    const p = find(id);
    const kind = captureWrong(p, puzzleState(p), at(move), 0);
    expect(captureWrongText(kind, p.within, 0)).toBe(text);
  });

  it("갈래마다 제 까닭만 말한다", () => {
    /** 위의 `honest`가 갈래마다 보는 것을 글로 */
    const said: Record<CaptureWrong, string> = {
      notTaken: "따내지 못해요",
      noAtari: "단수가 되지 않아요",
      noLadder: "축으로 잡을 수 없어요",
      notInTime: "안에 따낼 수 없어요",
      lateCapture: "따낼 수 있지만 더 늦어요",
    };
    const kinds = Object.keys(said) as CaptureWrong[];
    for (const kind of kinds)
      expect(
        kinds.filter((k) => captureWrongText(kind, 2, 1).includes(said[k])),
      ).toEqual([kind]);
  });

  it("둘째 수부터는 남은 횟수라고 밝힌다", () => {
    expect(captureWrongText("notInTime", 2, 1)).toBe(
      "그 수로는 남은 두 번 안에 따낼 수 없어요.",
    );
    expect(captureWrongText("notInTime", 1, 1)).toBe(
      "그 수로는 바로 따내지 못해요. 이제 한 번 남았어요.",
    );
  });

  it("축은 단수인 돌을 두고 다른 곳에 두면 따내지 못한다고 한다", () => {
    const p = find("ladder-1");
    const last = spotsAt(p).find(
      (s) => groupOf(s.state.board, targetOf(p)).liberties.length === 1,
    ) as Spot;
    expect(judgeMove(p, last.state, at("G9"), last.played)).toBe("wrong");
    expect(captureWrong(p, last.state, at("G9"), last.played)).toBe("notTaken");
  });
});

describe("축의 둘째 수부터", () => {
  it("첫 수로 축이 되는 자리는 정답뿐이다", () => {
    const more = ladders.flatMap((p) =>
      groupOf(puzzleState(p).board, targetOf(p))
        .liberties.filter((l) => l !== solutionOf(p) && laddersFrom(p, l))
        .map((l) => `${p.id} ${named(l)}`),
    );
    expect(more).toEqual([]);
  });

  it("더 오래 걸리는 쪽으로 몰아도 맞고, 어느 길로 가도 따낸다", () => {
    const late = new Set<string>();
    const stuck: string[] = [];
    for (const p of ladders)
      for (const spot of spotsAt(p)) {
        const verdicts = legalPoints(spot.state).map((m) =>
          judgeMove(p, spot.state, m, spot.played),
        );
        if (verdicts.every((v) => v === "wrong")) stuck.push(spot.line);
        if (verdicts.includes("solved") && spot.played >= p.within)
          late.add(p.id);
      }
    expect(stuck).toEqual([]);
    expect(late).toContain("ladder-4");
    expect(late).toContain("long-ladder-1");
    expect(late).toContain("breaker-2");
  });

  it("해설은 실제로 뻗은 횟수와 따낸 횟수를 말한다", () => {
    const wrong: string[] = [];
    /** 판마다 처음 닿은 길에서 백이 뻗은 수를 센다 */
    for (const p of ladders) {
      const target = targetOf(p);
      const walk = (spot: Spot, ran: number, seen: Set<string>) => {
        const key = spot.state.board.join("");
        if (seen.has(key)) return;
        seen.add(key);
        const group = groupOf(spot.state.board, target).stones;
        for (const move of legalPoints(spot.state)) {
          if (judgeMove(p, spot.state, move, spot.played) === "solved") {
            const text = explainSolved(
              p,
              spot.state.board,
              move,
              spot.played + 1,
            ).join(" ");
            const runs = /백은 \S+ ?번 뻗었어요/.exec(text);
            if (runs && !text.includes(`백은 ${timesText(ran)} 뻗었어요.`))
              wrong.push(`${spot.line}: ${text}`);
            const times = /(\S+ ?번) 만에 백 돌/.exec(text);
            if (times && times[1] !== timesText(spot.played + 1))
              wrong.push(`${spot.line}: ${text}`);
            if (!runs && !times) wrong.push(`${spot.line}: 횟수 없음`);
          }
          const next = after(p, spot, move);
          if (!next) continue;
          const grew = groupOf(next.state.board, target).stones.length;
          walk(next, ran + (grew > group.length ? 1 : 0), seen);
        }
      };
      walk(spotsAt(p)[0] as Spot, 0, new Set());
    }
    expect(wrong).toEqual([]);
  });

  it("정답 보기는 축을 가장 빨리 잡는 쪽을 보인다", () => {
    const counts = ladders.map((p) => {
      let spot = spotsAt(p)[0] as Spot;
      for (;;) {
        const move = nextMove(p, spot.state, spot.played);
        if (move === null) return `${p.id} 막힘`;
        const next = after(p, spot, move);
        if (!next) return `${p.id} ${spot.played + 1}`;
        spot = next;
      }
    });
    expect(counts).toEqual(ladders.map((p) => `${p.id} ${p.within}`));
  });
});

/** 도중 판에서 도움말이 참이고, 도움말에 맞는 수가 있으며 그 모두가 맞는 수인가 */
function hintHolds(p: Capture, { state, played }: Spot): boolean {
  const right = (move: number) => judgeMove(p, state, move, played) !== "wrong";
  const libsOf = (board: BadukState["board"], t: number) =>
    groupOf(board, t).liberties;
  const target = targetOf(p);
  const own = libsOf(state.board, target);
  /** 활로마다 단수를 친 뒤 백이 뻗은 판의 활로 수(뻗을 수 없으면 0)와, 친 돌이 바로 따이는지 */
  const sides = own.flatMap((l) => {
    const hit = tryPlace(state.board, l, 1);
    if (!hit.ok) return [];
    const [exit] = libsOf(hit.board, target);
    const ran = exit === undefined ? null : tryPlace(hit.board, exit, 2);
    const taken = hit.board.some((c, q) => {
      if (c !== 0) return false;
      const back = tryPlace(hit.board, q, 2);
      return back.ok && back.captured.includes(l);
    });
    return [
      { l, taken, grown: ran?.ok ? libsOf(ran.board, target).length : 0 },
    ];
  });
  const told = (fits: (s: (typeof sides)[number]) => boolean) => {
    const picks = sides.filter(fits);
    return (
      own.length === 2 && picks.length > 0 && picks.every((s) => right(s.l))
    );
  };
  switch (captureMidHint(p, state, played)) {
    case "take": {
      const single = targetsOf(p)
        .map((t) => libsOf(state.board, t))
        .filter((libs) => libs.length === 1);
      return (
        single.length > 0 && single.every((libs) => right(libs[0] as number))
      );
    }
    case "otherLiberty":
      return own.includes(solutionOf(p)) && told((s) => s.l !== solutionOf(p));
    case "keepTwo":
      return told((s) => s.grown <= 2);
    case "shutIn":
      return told((s) => s.grown === 0);
    case "safe":
      return sides.some((s) => s.taken) && told((s) => !s.taken);
    case "fewer": {
      const least = Math.min(...sides.map((s) => s.grown));
      return (
        sides.filter((s) => s.grown === least).length === 1 &&
        told((s) => s.grown === least)
      );
    }
    case "readOn":
      // 축에서만 나온다. 판정이 곧 「끝까지 단수를 칠 수 있는 쪽」이다
      return isLadder(p) && own.length === 2 && own.some(right);
  }
}

describe("둘째 수부터 틀렸을 때의 도움말", () => {
  it("화면에서 닿는 도중 판마다 참이고, 도움말에 맞는 수는 모두 맞는 수다", () => {
    expect(
      midSpots.filter((s) => !hintHolds(s.p, s)).map((s) => s.line),
    ).toEqual([]);
  });

  it("갈래마다 그 판에서 본 것만 말한다", () => {
    /** 위의 `hintHolds`가 갈래마다 보는 것을 글로 */
    const said: Record<CaptureMidHint, string> = {
      take: "그 활로에 두면 따내요",
      otherLiberty: "한 점을 넣었던 자리 말고 다른 활로에서 단수를 쳐요",
      keepTwo: "백이 남은 활로로 뻗어도 활로가 둘을 넘지 않는 쪽",
      shutIn: "백이 남은 활로로 뻗을 수 없는 쪽",
      safe: "단수를 친 흑 돌이 바로 따이지 않는 쪽",
      fewer: "백이 뻗어도 활로가 더 적은 쪽",
      readOn: "끝까지 단수를 칠 수 있는 쪽",
    };
    const kinds = Object.keys(said) as CaptureMidHint[];
    for (const kind of kinds) {
      const text = captureMidHintText(kind, true);
      expect(kinds.filter((k) => text.includes(said[k]))).toEqual([kind]);
      // 따내는 판이 아니면 △ 돌의 활로가 둘이다
      expect(/활로(가|는) 둘이에요/.test(text), kind).toBe(kind !== "take");
    }
    expect(captureMidHintText("take", false)).toBe(
      "△ 백 돌의 활로가 하나뿐이에요. 그 활로를 찾아 두면 따내요.",
    );
  });

  it.each([
    ["throw-in-1", "J2", "otherLiberty"],
    ["throw-in-4", "G9 H8", "fewer"],
    ["blocked-net-2", "E4", "fewer"],
    ["net-9", "G5", "safe"],
    ["net-1", "C7", "keepTwo"],
  ])("%s에서 %s 뒤에는 %s", (id, line, kind) => {
    const spot = spotsAt(find(id)).find((s) => s.line === `${id} ${line}`);
    if (!spot) throw new Error("닿지 않는 판이다");
    expect(captureMidHint(find(id), spot.state, spot.played)).toBe(kind);
  });
});

describe("따내기의 물음과 도움말", () => {
  it("축이 아닌 문제는 흑이 두는 횟수를 묻는다", () => {
    expect(capturePrompt(find("atari-1"))).toBe(
      "두 번 두어 △ 백 돌을 따내세요.",
    );
    expect(capturePrompt(find("net-5"))).toBe(
      "장문으로 네 번 안에 △ 백 돌을 따내세요.",
    );
    const silent = captures.filter(
      (p) => isLadder(p) === /번/.test(capturePrompt(p)),
    );
    expect(silent.map((p) => p.id)).toEqual([]);
  });

  it("장문·먹여치기에서 바로 단수를 치면 백이 뻗어 단수에서 벗어난다", () => {
    const shut: string[] = [];
    for (const p of captures) {
      if (!["net", "blocked-net", "throw-in"].includes(p.theme)) continue;
      const { board } = puzzleState(p);
      const target = targetOf(p);
      for (const side of groupOf(board, target).liberties) {
        if (side === solutionOf(p)) continue;
        const hit = tryPlace(board, side, 1);
        if (!hit.ok) continue;
        const [exit] = groupOf(hit.board, target).liberties;
        const out = exit === undefined ? null : tryPlace(hit.board, exit, 2);
        if (!out?.ok || groupOf(out.board, target).liberties.length < 2)
          shut.push(`${p.id} ${named(side)}`);
      }
    }
    expect(shut).toEqual([]);
  });
});
