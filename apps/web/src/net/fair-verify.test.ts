import { UNDONE_DIFFERS } from "@game/fair-play";
import {
  createMatch as createHearts,
  viewOf as heartsView,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import {
  createMatch as createMighty,
  viewOf as mightyView,
  presetRules,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  endsWithRetire,
  type FairReplayGame,
  type FairVerifyInput,
  finishedRoundOf,
  type HostRounds,
  pickStanding,
  STANDING_KEYS,
  STANDING_MISMATCH,
  standingProblem,
  unopenedRoundProblem,
  verifyFairLog,
} from "./fair-verify";

/** 받은 화면: 판 번호만 있으면 된다 */
const views = (...rounds: number[]) =>
  rounds.map((roundNumber) => JSON.stringify({ roundNumber }));
const play = { seat: 1, action: { type: "play" } };
const retire = { seat: 0, action: { type: "retire" } };
const opened = (...rounds: number[]) =>
  new Map(rounds.map((r) => [r, { cards: new Map() }]));
/** 방장 원본 화면에서 본 판: 가장 큰 판과 판 끝까지 간 판 */
const rounds = (last: number | null, ...finished: number[]): HostRounds => ({
  last,
  finished: new Set(finished),
});
const hidden = (round: number) =>
  `${round}판은 끝났는데 카드가 다 열리지 않아 다시 계산하지 못했어요.`;

describe("게임 끝: 패를 모르는 판이 끝까지 치지 않은 판인가(unopenedRoundProblem)", () => {
  it("첫 판 도중에 그만둔 게임은 첫 판 패를 몰라도 문제없다(끝까지 치지 않은 판)", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(),
        log: [play, retire],
        rounds: rounds(1),
        watchedFrom: 1,
      }),
    ).toBeNull();
  });

  it("둘째 판 도중에 그만둔 게임은 첫 판(끝낸 판) 패를 알면 문제없다", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(1),
        log: [play, play, retire],
        rounds: rounds(2, 1),
        watchedFrom: 1,
      }),
    ).toBeNull();
  });

  it("끝낸 첫 판의 패를 모른 채 둘째 판에서 그만두면 그 판을 짚는다(불리한 판을 숨기고 그만두기)", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(),
        log: [play, play, retire],
        rounds: rounds(2),
        watchedFrom: 1,
      }),
    ).toBe(hidden(1));
  });

  it("판 끝까지 친 직후 다음 판 화면 전에 그만두면, 마지막 판이어도 그 판 패를 몰라 짚는다", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(),
        log: [play, play, retire],
        rounds: rounds(1, 1),
        watchedFrom: 1,
      }),
    ).toBe(hidden(1));
  });

  it("끝까지 친 게임(기록 끝이 끝내기가 아님)은 마지막 판 패를 몰라도 짚는다", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(1),
        log: [play, play],
        rounds: rounds(2),
        watchedFrom: 1,
      }),
    ).toBe(hidden(2));
  });

  it("새로고침해 둘째 판부터 지켜본 기기는 첫 판 패를 몰라도 짚지 않는다(이 기기가 다시 계산할 수 없는 판)", () => {
    expect(
      unopenedRoundProblem({
        deals: opened(),
        log: [play, play, retire],
        rounds: rounds(3, 1),
        watchedFrom: 2,
      }),
    ).toBeNull();
  });

  it("판 번호가 없는 게임(원카드)은 판 끝 신호만 본다: 그만둔 게임이면 통과, 판 끝까지 갔으면 짚는다", () => {
    const input = { deals: opened(), log: [play, retire], watchedFrom: 1 };
    expect([
      unopenedRoundProblem({ ...input, rounds: rounds(null) }),
      unopenedRoundProblem({ ...input, rounds: rounds(null, 1) }),
    ]).toEqual([null, hidden(1)]);
  });
});

describe("방장 원본 화면의 판 끝 신호(finishedRoundOf)", () => {
  it("마이티: 정산한 판(roundEnd, 정산 뒤 게임 끝)은 판 끝, 판 도중 그만둔 게임 끝은 아니다", () => {
    expect([
      finishedRoundOf("mighty", { roundNumber: 2, phase: "play" }),
      finishedRoundOf("mighty", { roundNumber: 2, phase: "roundEnd" }),
      finishedRoundOf("mighty", {
        roundNumber: 2,
        phase: "gameOver",
        result: { goal: 13 },
      }),
      finishedRoundOf("mighty", {
        roundNumber: 2,
        phase: "gameOver",
        result: null,
      }),
    ]).toEqual([null, 2, 2, null]);
  });

  it("하트: 정산한 판(roundEnd, 판 점수가 있는 게임 끝)은 판 끝, 판 도중 그만둔 게임 끝은 아니다", () => {
    expect([
      finishedRoundOf("hearts", { roundNumber: 1, phase: "play" }),
      finishedRoundOf("hearts", { roundNumber: 1, phase: "roundEnd" }),
      finishedRoundOf("hearts", {
        roundNumber: 1,
        phase: "gameOver",
        roundPoints: [0, 26, 0, 0],
      }),
      finishedRoundOf("hearts", {
        roundNumber: 1,
        phase: "gameOver",
        roundPoints: null,
      }),
    ]).toEqual([null, 1, 1, null]);
  });

  it("화투: 게임이 정한 판 끝(viewRoundOver)이고 그만둔 화면이 아니면 판 끝", () => {
    const hwatu = {
      viewRoundOver: (v: { phase: string }) =>
        v.phase === "roundEnd" || v.phase === "gameOver",
    };
    expect([
      finishedRoundOf(hwatu, { roundNumber: 1, phase: "play" }),
      finishedRoundOf(hwatu, { roundNumber: 1, phase: "roundEnd" }),
      finishedRoundOf(hwatu, {
        roundNumber: 1,
        phase: "gameOver",
        retired: true,
      }),
    ]).toEqual([null, 1, null]);
  });

  it("원카드: 끝났고 그만둔 것이 아니면 판 1이 판 끝", () => {
    expect([
      finishedRoundOf("onecard", { phase: "play" }),
      finishedRoundOf("onecard", { phase: "over" }),
      finishedRoundOf("onecard", { phase: "over", retired: true }),
    ]).toEqual([null, 1, null]);
  });
});

describe("그만둔 끝 화면의 쌓인 값(standingProblem)", () => {
  /** 상태가 곧 화면인 작은 게임: 누적 점수 `totals`만 쌓인다 */
  const toy: FairReplayGame = {
    check: () => ({ ok: true, states: [], upTo: 0 }),
    viewOf: (state) => state,
    realAction: (a) => a,
    accepts: () => false,
    standing: pickStanding(["totals"]),
    initial: () => ({ totals: [0, 0], hand: ["H3"] }),
  };
  const base = { game: toy, rules: null, seed: 1, seat: 1 };

  it("끝 화면의 쌓인 값이 확인한 마지막 상태와 같으면 문제없다(이번 판 칸은 달라도)", () => {
    expect(
      standingProblem({
        ...base,
        verified: { totals: [12, -12], hand: [] },
        finalView: { totals: [12, -12], hand: ["?_3"] },
      }),
    ).toBeNull();
  });

  it("끝 화면의 쌓인 값이 확인한 마지막 상태와 다르면 짚는다", () => {
    expect(
      standingProblem({
        ...base,
        verified: { totals: [12, -12] },
        finalView: { totals: [62, -12] },
      }),
    ).toBe(STANDING_MISMATCH);
  });

  it("다시 계산한 상태가 없으면(첫 판도 안 열림) 게임 첫 상태와 견준다", () => {
    expect([
      standingProblem({
        ...base,
        verified: undefined,
        finalView: { totals: [0, 0] },
      }),
      standingProblem({
        ...base,
        verified: undefined,
        finalView: { totals: [30, -30] },
      }),
    ]).toEqual([null, STANDING_MISMATCH]);
  });

  it("쌓인 값이 없는 게임(원카드)은 보지 않는다", () => {
    const { standing: _, ...plain } = toy;
    expect(
      standingProblem({
        ...base,
        game: plain,
        verified: undefined,
        finalView: { totals: [30, -30] },
      }),
    ).toBeNull();
  });

  it("게임마다 쌓인 칸: 판 하나의 칸(마이티 result·history)은 넣지 않는다", () => {
    expect(STANDING_KEYS).toEqual({
      mighty: ["money", "records"],
      hearts: ["scores", "history"],
      minhwatu: ["totals", "history"],
      gostop: ["scores", "history"],
      nyrongppong: ["totals"],
    });
  });
});

it("마이티와 하트 화면에는 누가 「다음 판」을 눌렀는지 없다", () => {
  const mighty = createMighty({ rules: presetRules("standard5"), seed: 1 });
  const hearts = createHearts({ rules: WINDOWS_RULES, seed: 1 });
  expect(mightyView(mighty.state, 0)).not.toHaveProperty("continued");
  expect(heartsView(hearts.state, 0)).not.toHaveProperty("continued");
});

describe("그만둔 게임인가(endsWithRetire)", () => {
  it("기록 끝이 끝내기면 true, 아니거나 빈 기록이면 false", () => {
    expect([
      endsWithRetire([play, retire]),
      endsWithRetire([retire, play]),
      endsWithRetire([]),
    ]).toEqual([true, false, false]);
  });

  it("끝내기 뒤에 들어간 청구 묶음은 넘기고 본다", () => {
    const claims = {
      seat: 0,
      action: { type: "claims", batch: 1, shouts: [] },
    };
    expect([
      endsWithRetire([play, retire, claims]),
      endsWithRetire([play, claims]),
      endsWithRetire([retire, play, claims]),
    ]).toEqual([true, false, false]);
  });
});

describe("verifyFairLog: 다시 계산이 판 도중에 멈췄을 때", () => {
  /** 패를 모르는 첫 판에서 멈춘 다시 계산(게임 쪽 다시 계산은 첫 판 패가 없으면 처음에서 멈춘다) */
  const stoppedAtStart: FairReplayGame = {
    check: () => ({ ok: true, states: [], upTo: 0 }),
    viewOf: () => null,
    realAction: (action) => action,
    accepts: () => false,
  };
  const input = (
    log: (typeof play)[],
    seen: string[],
    options: { inFlight?: boolean; sent?: string[] } = {},
  ): FairVerifyInput => ({
    game: stoppedAtStart,
    rules: {} as never,
    seed: 1,
    seat: 1,
    log: log as never,
    deals: opened(),
    botSeats: new Set<number>(),
    bot: null,
    sent: options.sent ?? [JSON.stringify(play.action)],
    seen,
    inFlight: options.inFlight ?? false,
  });

  it("게임 끝 검증은 첫 판 도중에 그만둔 게임을 통과시킨다", async () => {
    expect(await verifyFairLog(input([play, retire], views(1)))).toEqual({
      ok: true,
    });
  });

  it("게임 끝 검증은 끝낸 판의 패를 모르면 누가 했는지 모른 채 짚는다", async () => {
    expect(
      await verifyFairLog(input([play, play, retire], views(1, 2))),
    ).toEqual({ ok: false, seat: null, reason: hidden(1) });
  });

  it("게임 중 검증(판 끝마다)은 다음 판 패를 아직 모르는 것이 정상이라 짚지 않는다", async () => {
    expect(
      await verifyFairLog(
        input([play, play], views(1, 2), {
          inFlight: true,
          sent: [JSON.stringify(play.action), JSON.stringify(play.action)],
        }),
      ),
    ).toEqual({ ok: true });
  });

  it("다시 계산하지 못한 뒤쪽에 내가 보내지 않은 내 수가 있으면 짚는다(방장이 내 수를 지어내 판을 끝낸 것처럼 꾸미기)", async () => {
    expect(await verifyFairLog(input([play, play, retire], views(1)))).toEqual({
      ok: false,
      seat: 0,
      reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
    });
  });

  it("끝까지 다시 계산한 게임 끝에서는 끝 화면 뒤에 받은 다른 화면을 짚고, 게임 중 검증은 그 뒤의 진행으로 본다", async () => {
    const views = ["시작", "끝"];
    const after = {
      ...input(
        [play],
        [...views, "꾸민 끝"].map((v) => JSON.stringify(v)),
        {
          sent: [JSON.stringify(play.action)],
        },
      ),
      game: {
        ...stoppedAtStart,
        check: () => ({
          ok: true as const,
          states: views.map((view) => ({ roundNumber: 1, view })),
          upTo: 1,
        }),
        viewOf: (state: unknown) => (state as { view: string }).view,
      },
    };
    expect(await verifyFairLog(after)).toEqual({
      ok: false,
      seat: 0,
      reason: "게임 중 받은 3번째 화면이 진짜 카드로 다시 계산한 것과 달라요.",
    });
    expect(await verifyFairLog({ ...after, inFlight: true })).toEqual({
      ok: true,
    });
    for (const [screens, seat] of [
      [2, null],
      [3, 0],
    ] as const)
      expect(
        await verifyFairLog({ ...after, kept: { screens, moves: 1 } }),
      ).toMatchObject({ ok: false, seat });
  });

  describe("방장이 앞으로 돌아간 적이 있으면", () => {
    const first = { seat: 1, action: { type: "play", card: "test-1" } };
    const second = { seat: 1, action: { type: "play", card: "test-2" } };
    const sent = [first, second].map(({ action }) => JSON.stringify(action));
    /** 둘을 보냈는데 `log`가 왔을 때 짚은 자리 */
    const namedIn = async (
      log: Parameters<typeof input>[0],
      moves: number,
      options: { unsavedAfter?: number; sent?: string[] } = {},
    ) => {
      const verdict = await verifyFairLog({
        ...input(log, views(1), { sent }),
        ...options,
        kept: { screens: 1, moves },
      });
      expect(verdict).toMatchObject({
        ok: false,
        reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
      });
      return verdict.ok ? undefined : verdict.seat;
    };

    it("그 자리까지의 내 행동이 다를 때만 방장을 짚는다", async () => {
      const log = [first, play, retire];
      expect(await namedIn(log, 2)).toBe(0);
      expect(await namedIn(log, 1)).toBeNull();
    });

    it("기록에 내 행동이 더 있어도 보낸 것이 끝나는 자리로 가른다", async () => {
      const log = [first, second, play, retire];
      expect(await namedIn(log, 3)).toBe(0);
      expect(await namedIn(log, 2)).toBeNull();
    });

    it("보낸 행동을 다 남기지 못했으면 빠진 데보다 앞이 다를 때만 짚는다", async () => {
      const log = [play, second, retire];
      expect(await namedIn(log, 2, { unsavedAfter: 2 })).toBe(0);
      const longer = {
        unsavedAfter: 1,
        sent: [...sent, JSON.stringify(first.action)],
      };
      expect(await namedIn([first, play, play, retire], 3, longer)).toBeNull();
    });

    it("다시 계산이 어긋난 자리가 되돌려진 더미 요청의 걸음보다 앞이면 방장을 짚는다", async () => {
      const by = { at: 1, ...second };
      const failedAt = (index: number) =>
        verifyFairLog({
          ...input([first, first, retire], views(1), { sent }),
          game: {
            ...stoppedAtStart,
            check: () => ({
              ok: false,
              index,
              seat: 0,
              reason: "더미가 달라요.",
            }),
          },
          released: {
            decks: [{ round: 1, at: 1, view: "{}", by, undone: true }],
          } as never,
        });
      expect(await failedAt(0)).toEqual({
        ok: false,
        seat: 0,
        reason: "기록 1번째: 더미가 달라요.",
      });
      expect(await failedAt(1)).toEqual({
        ok: false,
        seat: null,
        reason: `기록 2번째: ${UNDONE_DIFFERS}`,
      });
    });
  });

  describe("둘째 판 도중에 그만둬 첫 판까지만 다시 계산했을 때", () => {
    /** 그 판의 한 걸음에서 받은 화면. 첫 판의 점수 `totals`는 둘째 판이 끝날 때까지 그대로다 */
    const at = (roundNumber: unknown, step: number, totals = [12, -12]) => ({
      roundNumber,
      step,
      totals,
    });
    const FIRST = [at(1, 0), at(1, 1), at(1, 2)];
    const audit = (
      seen: ReturnType<typeof at>[],
      options: {
        inFlight?: boolean;
        watchedFrom?: number;
        kept?: { screens: number; moves: number };
      } = {},
    ) =>
      verifyFairLog({
        ...(options.kept ? { kept: options.kept } : {}),
        ...input(
          [play, play, play, retire],
          seen.map((v) => JSON.stringify(v)),
          { sent: Array(3).fill(JSON.stringify(play.action)), ...options },
        ),
        ...(options.watchedFrom ? { watchedFrom: options.watchedFrom } : {}),
        deals: opened(1),
        hostRounds: rounds(2, 1),
        game: {
          ...stoppedAtStart,
          check: () => ({
            ok: true as const,
            states: FIRST as unknown as { roundNumber: number }[],
            upTo: 2,
          }),
          viewOf: (state: unknown) => state,
          standing: pickStanding(["totals"]),
        },
      });
    const forged = (nth: number) => ({
      ok: false,
      seat: 0,
      reason: `게임 중 받은 ${nth}번째 화면이 진짜 카드로 다시 계산한 것과 달라요.`,
    });

    it.each([
      ["첫 화면이", [at(1, 9), ...FIRST], 1],
      ["가운데 화면이", [at(1, 0), at(1, 9), at(1, 2)], 2],
      ["마지막 화면이", [...FIRST, at(1, 9)], 4],
      ["화면이 둘째 판 뒤에 또 오고", [...FIRST, at(2, 0), at(1, 9)], 5],
    ])("첫 판의 %s 다르면 짚는다", async (_name, seen, nth) => {
      expect(await audit(seen)).toEqual(forged(nth));
    });

    it.each([
      ["없으면", undefined],
      ["글자면", "2"],
      ["소수면", 1.5],
      ["0이면", 0],
      ["음수면", -1],
    ])(
      "화면의 판 번호가 %s 게임 끝에도 게임 중에도 짚는다",
      async (_name, round) => {
        const seen = [...FIRST, at(round, 9)];
        expect(await audit(seen)).toEqual(forged(4));
        expect(await audit(seen, { inFlight: true })).toEqual(forged(4));
      },
    );

    it("게임 중 확인도 마친 판의 화면이 다르면 짚는다", async () => {
      const seen = [...FIRST, at(2, 0), at(1, 9)];
      expect(await audit(seen, { inFlight: true })).toEqual(forged(5));
    });

    it("둘째 판 화면의 누적 점수가 첫 판까지와 다르면 짚는다", async () => {
      const seen = [...FIRST, at(2, 0, [62, -62]), at(2, 1)];
      const reason =
        "게임 중 받은 4번째 화면의 점수가 확인한 판까지의 점수와 달라요.";
      expect(await audit(seen)).toEqual({ ok: false, seat: 0, reason });
      for (const [screens, seat] of [
        [3, null],
        [4, 0],
      ] as const)
        expect(await audit(seen, { kept: { screens, moves: 3 } })).toEqual({
          ok: false,
          seat,
          reason,
        });
    });

    it("새로고침해 처음부터 보지 못한 판의 누적 점수는 견주지 않는다", async () => {
      const seen = [at(2, 9, [20, -20])];
      expect(await audit(seen, { watchedFrom: 3 })).toEqual({ ok: true });
    });

    it("둘째 판 화면은 다시 계산하지 못해도 짚지 않는다", async () => {
      expect(await audit([...FIRST, at(2, 0), at(2, 1)])).toEqual({ ok: true });
    });

    it("몇 화면을 받지 못했어도 받은 것이 맞으면 짚지 않는다", async () => {
      expect(await audit([at(1, 1), at(2, 1)])).toEqual({ ok: true });
    });
  });

  describe("그만둔 판이 다 열려 기록을 끝까지 다시 계산했을 때", () => {
    /** 상태는 앞에 둔 행동 수. `open`이면 그 상태에서 내 행동을 받아들인다 */
    const opened = (
      log: (typeof play)[],
      sent: number,
      open: (played: number) => boolean = () => true,
    ) => ({
      ...input(log, [], {
        sent: Array.from({ length: sent }, () => JSON.stringify(play.action)),
      }),
      game: {
        ...stoppedAtStart,
        check: () => ({
          ok: true as const,
          states: Array.from({ length: log.length + 1 }, (_, played) => ({
            roundNumber: 1,
            played,
          })),
          upTo: log.length,
        }),
        accepts: (state: unknown) => open((state as { played: number }).played),
      },
    });
    const forged = {
      ok: false,
      seat: 0,
      reason: "기록 속 내 행동이 내가 보낸 것과 달라요.",
    };

    it("끝내기 바로 앞 상태가 받아들이는 내 행동 하나가 빠졌으면 그만두기에 밀린 것이라 짚지 않는다", async () => {
      expect(
        await verifyFairLog(
          opened([play, retire], 2, (played) => played === 1),
        ),
      ).toEqual({ ok: true });
    });

    it("끝내기 바로 앞 상태가 받아들이지 않는 행동이 빠졌으면 짚는다(방장이 삼키고 판을 이어 갔다)", async () => {
      expect(
        await verifyFairLog(
          opened([play, retire], 2, (played) => played === 0),
        ),
      ).toEqual(forged);
    });

    it("둘 이상 빠졌으면 짚는다(결과가 오기 전에는 다음 행동을 보내지 않는다)", async () => {
      expect(await verifyFairLog(opened([play, retire], 3))).toEqual(forged);
    });

    it("열쇠가 늦게 와 나중에 하는 판 검증(inFlight)에서도 그만둔 기록이면 똑같이 본다", async () => {
      expect(
        await verifyFairLog({
          ...opened([play, retire], 2, () => false),
          inFlight: true,
        }),
      ).toEqual(forged);
    });

    it("새로고침한 기기의 판 검증은 빠진 행동을 짚지 않는다(새로고침하며 잃은 행동의 결과를 모른다)", async () => {
      expect(
        await verifyFairLog({
          ...opened([play, retire], 2, () => false),
          inFlight: true,
          restored: true,
        }),
      ).toEqual({ ok: true });
    });

    it("그만두지 않은 게임에서 내 행동이 빠졌거나, 그만둔 게임에 내가 보내지 않은 수가 있으면 짚는다", async () => {
      expect(await verifyFairLog(opened([play], 2))).toEqual(forged);
      expect(await verifyFairLog(opened([play, play, retire], 1))).toEqual(
        forged,
      );
    });

    describe("다 남기지 못한 채 새로고침했을 때", () => {
      /**
       * 숫자 하나가 내 행동 하나. `restored`개는 새로고침한 뒤 되살린 것이다. `quit`으로 끝나면 첫 판의 카드가 열리지 않아
       * 다시 계산하지 못한다
       */
      const verify = (
        log: number[],
        sent: number[],
        restored?: number,
        quit?: typeof retire,
      ) => {
        const act = (card: number) => ({ type: "play", card });
        const mine = log.map((card) => ({ ...play, action: act(card) }));
        return verifyFairLog({
          ...(quit ? input([...mine, quit], views(1)) : opened(mine, 0)),
          sent: sent.map((card) => JSON.stringify(act(card))),
          ...(restored === undefined ? {} : { unsavedAfter: restored }),
        } as FairVerifyInput);
      };

      it.each([
        ["되살린 행동 뒤에서 하나가 빠졌다", [1, 2, 3, 4], [1, 2, 4], 2],
        ["되살린 행동 뒤에서 둘이 빠졌다", [1, 2, 3, 4], [1, 4], 1],
        ["하나도 되살리지 못했다", [1, 2, 3], [3], 0],
        ["되살린 마지막 행동은 거절됐다", [1, 2, 3], [1, 3], 2],
        ["거절을 남기지 못했고 다음 행동도 빠졌다", [1, 5, 4], [1, 2, 4], 2],
        ["그 뒤로 보낸 행동이 없다", [1, 5], [1, 2], 2],
      ])("%s", async (_, log, sent, restored) => {
        expect(await verify(log, sent, restored)).toEqual({ ok: true });
        expect(await verify(log, sent)).toEqual(forged);
      });

      it.each([
        ["되살린 행동", [9, 2, 3, 4], [1, 2, 4], 2],
        ["새로고침한 뒤 보낸 행동", [1, 2, 3, 9], [1, 2, 4], 2],
      ])("%s이 기록과 다르면 짚는다", async (_, log, sent, restored) => {
        expect(await verify(log, sent, restored)).toEqual(forged);
      });

      it.each([
        ["결과를 기다리던 하나까지는 짚지 않는다", [1, 2, 3], [1, 2, 4], true],
        ["둘이면 짚는다", [1, 2, 8, 9], [1, 2, 3, 4], false],
      ])(
        "도중에 그만둔 게임의 기록에 없는 내 행동이 %s",
        async (_, log, sent, ok) => {
          expect(await verify(log, sent, 2, retire)).toEqual(
            ok ? { ok } : forged,
          );
        },
      );
    });
  });
});
