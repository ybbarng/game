import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import {
  STANDARD_RULES as CHESS,
  type ChessState,
  seatToMove as chessSeat,
  step as chessStep,
  createMatch as createChess,
} from "@game/chess-engine";
import { TIME_PRESETS } from "@game/core";
import {
  boardOfSky,
  createMatch as createGalaxy,
  STANDARD_RULES as GALAXY,
  type GalaxyRules,
  NUMBERS,
  turnLimitOf,
} from "@game/galaxy-engine";
import {
  type Bikjang,
  createJanggiScenario,
  STANDARD_RULES as JANGGI,
  pointAt as janggiPoint,
  step as janggiStep,
} from "@game/janggi-engine";
import {
  type Cell,
  createMatch as createOmok,
  emptyBoard,
  forbiddenReason,
  indexOf,
  STANDARD_RULES as OMOK,
  type OmokRules,
  step as omokStep,
  winningLine,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { badukOnline } from "@/baduk/online";
import { baseballOnline } from "@/baseball/online";
import { chessOnline } from "@/chess/online";
import { galaxyOnline, galaxyTimers } from "@/galaxy/online";
import { janggiOnline } from "@/janggi/online";
import { omokOnline } from "@/omok/online";

/*
 * 방 규칙 요약이 엔진이 실제로 하는 일과 같은지. 글끼리 다른지만 보면(`rule-list.test.ts`) 두 글이 맞바뀌어도 모른다
 */

describe("오목", () => {
  const O = 7;
  /** 가로로 돌 다섯을 두고 가운데 빈칸을 채워 여섯이 되는 자리 */
  const six = (stone: 1 | 2) => {
    const board: Cell[] = emptyBoard();
    for (const x of [3, 4, 5, 7, 8]) board[indexOf(x, O)] = stone;
    return { board, at: indexOf(6, O) };
  };
  /** 가로와 세로로 열린 삼을 한 번에 만드는 자리 */
  const doubleThree = (stone: 1 | 2) => {
    const board: Cell[] = emptyBoard();
    for (const d of [1, 2]) {
      board[indexOf(O + d, O)] = stone;
      board[indexOf(O, O + d)] = stone;
    }
    return { board, at: indexOf(O, O) };
  };
  const engine = (variant: OmokRules["variant"], stone: 1 | 2) => {
    const three = doubleThree(stone);
    const over = six(stone);
    const blocked = forbiddenReason(over.board, over.at, stone, variant);
    over.board[over.at] = stone;
    return {
      threeForbidden:
        forbiddenReason(three.board, three.at, stone, variant) === "3·3",
      six: blocked
        ? "금지"
        : winningLine(over.board, over.at, variant)
          ? "이김"
          : "이기지 않음",
    };
  };
  /** 요약을 읽은 사람이 아는 것 */
  const read = (text: string, stone: 1 | 2) => {
    const black = stone === 1;
    return {
      threeForbidden:
        /흑백 모두 3·3 금지/.test(text) || (black && /흑만 3·3/.test(text)),
      six:
        black && /흑만 [^가-힣]*여섯 이상 금지/.test(text)
          ? "금지"
          : /여섯 이상은 이기지 않음/.test(text)
            ? "이기지 않음"
            : "이김",
    };
  };

  it.each(["standard", "free", "renju"] as const)("%s", (variant) => {
    const text = omokOnline.rulesSummary({ ...OMOK, variant });
    expect({ black: read(text, 1), white: read(text, 2) }).toEqual({
      black: engine(variant, 1),
      white: engine(variant, 2),
    });
  });
});

it.each<[Bikjang, RegExp]>([
  ["score", /마주 봄\)이면 판을 끝내고 남은 기물 점수로 승패를 가림/],
  ["forbidden", /마주 봄\)이 되는 수는 둘 수 없음/],
])("장기 빅장 %s", (bikjang, said) => {
  const rules = { ...JANGGI, bikjang };
  // 두 궁 사이를 막던 초 차가 옆으로 비켜 마주 보게 된다
  const state = createJanggiScenario({
    rules,
    pieces: { "95": "cK", "55": "cR", "25": "hK" },
  });
  const moved = janggiStep(state, 0, {
    type: "move",
    from: janggiPoint("55"),
    to: janggiPoint("54"),
  });
  const engine = !moved.ok
    ? "forbidden"
    : moved.state.result?.kind === "score" &&
        moved.state.result.reason === "bikjang"
      ? "score"
      : "그대로 둠";
  expect(engine).toBe(bikjang);
  expect(janggiOnline.rulesSummary(rules)).toMatch(said);
});

describe("판 수와 두는 차례", () => {
  /** 비기는 판이 나오면 몇 판을 이기는 규칙이든 게임이 끝나지 않고 먼저 두는 자리가 바뀌는지 */
  const omokReplays = () => {
    const start = createOmok({ ...OMOK, variant: "free" }, 1).state;
    // 다섯이 어디에도 없게 판을 채우고 흑 자리 하나만 남긴다
    const stones = emptyBoard().map((_, at): Cell => {
      const [x, y] = [at % 15, Math.floor(at / 15)];
      return (x + 2 * y) % 4 < 2 ? 1 : 2;
    });
    const last = 0;
    const board = stones.map((s, at) => (at === last ? 0 : s));
    const full = {
      ...start,
      board,
      moves: board.flatMap((s, at) => (s === 0 ? [] : [at])),
    };
    let result = omokStep(full, start.blackSeat, { type: "place", at: last });
    for (const seat of [0, 1])
      if (result.ok)
        result = omokStep(result.state, seat, { type: "continue" });
    if (!result.ok) throw new Error(result.error);
    return (
      result.state.phase === "play" &&
      result.state.blackSeat === 1 - start.blackSeat
    );
  };
  const chessReplays = () => {
    const start = createChess(CHESS, 1).state;
    let state: ChessState = start;
    const act = (seat: number, action: Parameters<typeof chessStep>[2]) => {
      const result = chessStep(state, seat, action);
      if (!result.ok) throw new Error(result.error);
      state = result.state;
    };
    const white = chessSeat(start) as number;
    act(white, { type: "move", from: 52, to: 36 });
    act(white, { type: "offerDraw" });
    act(1 - white, { type: "acceptDraw" });
    act(0, { type: "continue" });
    act(1, { type: "continue" });
    return state.phase === "play" && state.whiteSeat === 1 - white;
  };

  it("한 판 오목·체스는 비기면 바꿔서 다시 둔다", () => {
    expect([OMOK.winsToFinish, CHESS.winsToFinish]).toEqual([1, 1]);
    expect([omokReplays(), chessReplays()]).toEqual([true, true]);
    expect(omokOnline.rulesSummary(OMOK)).toMatch(
      /^한 판 · .+ · 흑\(먼저 둠\)은 무작위 · 비기면 흑백 바꿔서 다시$/,
    );
    expect(chessOnline.rulesSummary(CHESS)).toBe(
      "한 판 · 백(먼저 둠)은 무작위 · 비기면 백·흑 바꿔서 다시",
    );
  });

  it("비기는 판이 없는 한 판은 누가 먼저인지만 적는다", () => {
    const texts = [
      janggiOnline.rulesSummary({ ...JANGGI, winsToFinish: 1 }),
      badukOnline.rulesSummary({ ...BADUK, winsToFinish: 1 }),
      baseballOnline.rulesSummary({
        ...BASEBALL,
        winsToFinish: 1,
        fair: false,
      }),
    ];
    expect(texts.filter((t) => !t.endsWith("무작위"))).toEqual([]);
    expect(
      baseballOnline.rulesSummary({ ...BASEBALL, winsToFinish: 1, fair: true }),
    ).toMatch(/비기면 선 바꿔서 다시$/);
  });

  it.each([
    [2, "3판 2승"],
    [3, "5판 3승"],
  ])("%i번 이겨야 끝나면 「%s」이고 판마다 바꾼다", (winsToFinish, label) => {
    const games = [
      omokOnline.rulesSummary({ ...OMOK, winsToFinish }),
      janggiOnline.rulesSummary({ ...JANGGI, winsToFinish }),
      badukOnline.rulesSummary({ ...BADUK, winsToFinish }),
      chessOnline.rulesSummary({ ...CHESS, winsToFinish }),
      baseballOnline.rulesSummary({ ...BASEBALL, winsToFinish }),
    ];
    for (const text of games) {
      expect(text.startsWith(`${label} · `)).toBe(true);
      expect(text).toMatch(/첫 판 .+ 무작위 · 판마다 .+ 바꿈$/);
    }
  });
});

it.each(["fast", "normal"] as const)("개인 시간 %s", (time) => {
  const { base, byoyomi, periods } = TIME_PRESETS[time];
  const said = /^\S+ (\d+)분\(초읽기 (\d+)초씩 (\d+)번\) · /.exec(
    badukOnline.rulesSummary({ ...BADUK, time }),
  );
  expect(said?.slice(1).map(Number)).toEqual([
    base / 60_000,
    byoyomi / 1000,
    periods,
  ]);
});

describe("은하", () => {
  const number = (text: string, pattern: RegExp) => {
    const found = pattern.exec(text)?.[1];
    return found === undefined ? null : Number(found);
  };

  it.each(["short", "standard", "long"] as const)(
    "%s: 차례 수, 시간 상한, 나눠 받는 별",
    (length) => {
      const rules: GalaxyRules = { ...GALAXY, length };
      const text = galaxyOnline.rulesSummary(rules);
      const cap = NUMBERS.timeCap[length];
      expect({
        turns: number(text, /한 사람에 (\d+)차례/),
        minutes: number(text, /(\d+)분이 지나면 그 돌림에서 끝/),
        stars: number(text, /시작할 때 별 (\d+)개씩/) ?? 0,
        last: text.includes("한 사람만 남을 때까지"),
      }).toEqual({
        turns: turnLimitOf(rules),
        minutes: cap === null ? null : cap / 60_000,
        stars: NUMBERS.dealStars[length],
        last: turnLimitOf(rules) === null,
      });
    },
  );

  it.each([undefined, "fast"] as const)(
    "개인 시간 %s: 차례 결정을 재는 시간",
    (time) => {
      const rules: GalaxyRules = { ...GALAXY, ...(time ? { time } : {}) };
      const { state } = createGalaxy(rules, 1, boardOfSky(rules.sky));
      const timer = galaxyTimers({ ...state, phase: "turn" }).find((t) =>
        t.key.startsWith("decide:"),
      );
      const text = galaxyOnline.rulesSummary(rules);
      expect(number(text, / · 결정마다 (\d+)초$/)).toBe(
        timer ? timer.ms / 1000 : null,
      );
      expect(text.endsWith(" · 봉투 입찰마다 20초")).toBe(!timer);
    },
  );
});
