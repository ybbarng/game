// @vitest-environment node
/** 판이 끝난 뒤 받은 화면은, 기록 뒤로 「다음 판」을 누르거나 게임을 그만두기만 한 것일 때만 받아들인다 */
import type { FairLogged } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { STANDING_KEYS, verifyFairLog } from "@/net/fair-verify";

import { simulateCardTable } from "./card-table-sim";
import { hwatuFairTable } from "./fair-table";
import { GAMES } from "./hwatu-games-fixture";

const ME = 1;
const retire: FairLogged = { seat: 0, action: { type: "retire" } };
const press = (seat: number): FairLogged => ({
  seat,
  action: { type: "continue" },
});

describe.each(GAMES)("$name", ({ kit, spec, bot, ...given }) => {
  const rules = { ...given.rules, rounds: 3 };
  const seed = 1;
  const sim = simulateCardTable({ kit, spec, rules, seed, bot } as never);
  const deals = new Map([...sim.deals].filter(([round]) => round <= 2));
  /** 둘째 판을 끝낸 걸음까지의 기록 */
  const log = sim.log.slice(
    0,
    sim.steps.findIndex(
      ({ state }) =>
        spec.roundOf(state as never) === 2 && spec.roundOver(state as never),
    ) + 1,
  ) as FairLogged[];
  /** 방장이 연 더미 자리와 그 카드를 쓴 걸음 */
  const deckRequests = (round: number) =>
    sim.steps
      .filter((step) => step.round === round)
      .flatMap(({ index: at, seat, action, opened }) =>
        opened
          .filter(({ why }) => why === "deck")
          .map(({ slot, to }) => ({ slot, to, by: { at, seat, action } })),
      );
  /** 다시 계산한 기록의 길이 */
  const replayedLogs: number[] = [];
  const real = hwatuFairTable(spec as never).replay({
    kit,
    seat: {
      seat: ME,
      deviceOf: (s: number) => s,
      coordinator: { requestsOf: deckRequests },
    },
  } as never);
  const game: typeof real = {
    ...real,
    check: (...args) => {
      replayedLogs.push(args[2].length);
      return real.check(...args);
    },
  };

  /** 기록 뒤로 이 행동들이 이어졌을 때 내가 받는 화면들 */
  const screensAfter = (...more: FairLogged[]): string[] => {
    const checked = game.check(rules, seed, [...log, ...more], deals);
    if (!checked.ok) throw new Error(checked.reason);
    return checked.states.map((s) => JSON.stringify(game.viewOf(s, ME)));
  };
  /** 기록 뒤로 이 차례대로 눌렀을 때 내가 받는 화면들 */
  const screens = (...seats: number[]) => screensAfter(...seats.map(press));
  /** 판을 끝낸 화면은 놓쳤다 */
  const missedEnd = screens().slice(0, -1);
  const edited = (view: string | undefined, change: object) =>
    JSON.stringify({ ...JSON.parse(view as string), ...change });

  const verify = (
    seen: readonly string[],
    options: {
      pressed?: boolean;
      unsavedAfter?: number;
      log?: FairLogged[];
    } = {},
  ) => {
    const entries = options.log ?? log;
    const sent = entries
      .filter((e) => e.seat === ME && !game.byClock?.(e.action))
      .map((e) => JSON.stringify(game.sentForm?.(e.action) ?? e.action));
    if (options.pressed) sent.push(JSON.stringify(press(ME).action));
    return verifyFairLog({
      game,
      rules,
      seed,
      seat: ME,
      log: entries,
      deals: deals as never,
      botSeats: new Set(),
      bot: null,
      sent,
      seen,
      inFlight: true,
      ...(options.unsavedAfter === undefined
        ? {}
        : { unsavedAfter: options.unsavedAfter }),
    });
  };
  const named = (nth: number) => ({
    ok: false,
    seat: 0,
    reason: `게임 중 받은 ${nth}번째 화면이 진짜 카드로 다시 계산한 것과 달라요.`,
  });

  it.each([[[0]], [[2]], [[0, 2]], [[2, 0]]])(
    "마지막 화면을 놓치고 자리 %j가 누른 화면부터 받아도 짚지 않는다",
    async (seats) => {
      const pressed = screens(...seats).at(-1) as string;
      expect(await verify([...missedEnd, pressed])).toEqual({ ok: true });
    },
  );

  it("기록에 이미 누른 자리가 있으면 그 뒤로 누른 자리만 잇는다", async () => {
    const both = screens(0, 2).at(-1) as string;
    expect(
      await verify([...missedEnd, both], { log: [...log, press(0)] }),
    ).toEqual({ ok: true });
  });

  it("끝나지 않은 판에서 눌렀다는 화면은 짚는다", async () => {
    const pressed = screens(0).at(-1) as string;
    const seen = [...missedEnd.slice(0, -1), pressed];
    expect(await verify(seen, { log: log.slice(0, -1) })).toEqual(
      named(seen.length),
    );
  });

  it("내가 눌렀다는 화면은 내가 눌렀을 때만 받아들인다", async () => {
    const seen = [...missedEnd, screens(ME).at(-1) as string];
    expect(await verify(seen, { pressed: true })).toEqual({ ok: true });
    expect(await verify(seen)).toEqual(named(seen.length));
  });

  it("새로고침하며 내 기록을 잃은 정직한 방은 짚지 않는다", async () => {
    const seen = [...missedEnd, screens(ME).at(-1) as string];
    expect(await verify(seen, { unsavedAfter: 1 })).toEqual({ ok: true });
  });

  it("누른 자리 말고 다른 것도 다른 화면은 짚는다", async () => {
    const [standing] = STANDING_KEYS[kit.id] as [string];
    const [early] = missedEnd.slice(-1);
    for (const view of [
      edited(screens(0).at(-1), { [standing]: [99, 0, 0] }),
      edited(early, { continued: [true, false, false] }),
    ])
      expect(await verify([...missedEnd, view])).toEqual(
        named(missedEnd.length + 1),
      );
  });

  it("모두 눌렀다는 화면은 다음 판을 나누지 않고 짚는다", async () => {
    const all = edited(screens(0).at(-1), {
      continued: Array(rules.players).fill(true),
    });
    replayedLogs.length = 0;
    expect(await verify([...missedEnd, all], { pressed: true })).toEqual(
      named(missedEnd.length + 1),
    );
    expect(replayedLogs).toEqual([log.length]);
  });

  it.each([[[]], [[0]], [[0, 2]]])(
    "자리 %j가 누른 뒤 그만둔 끝 화면부터 받아도 짚지 않는다",
    async (seats) => {
      const ended = screensAfter(...seats.map(press), retire).at(-1) as string;
      expect(await verify([...missedEnd, ended])).toEqual({ ok: true });
    },
  );

  it("그만둔 끝 화면의 점수나 누른 자리가 다르면 짚는다", async () => {
    const ended = screensAfter(retire).at(-1);
    const [standing] = STANDING_KEYS[kit.id] as [string];
    const mine = screensAfter(press(ME), retire).at(-1) as string;
    for (const view of [edited(ended, { [standing]: [99, 0, 0] }), mine])
      expect(await verify([...missedEnd, view])).toEqual(
        named(missedEnd.length + 1),
      );
  });

  it("도중부터 판 끝까지 다른 화면만 받았으면 처음 다른 화면을 짚는다", async () => {
    const kept = screens().slice(0, 3);
    const wrong = [...screens().slice(3), ...screens(0).slice(-1)].map((v) =>
      edited(v, { [(STANDING_KEYS[kit.id] as [string])[0]]: [99, 0, 0] }),
    );
    expect(await verify([...kept, ...wrong])).toEqual(named(4));
  });
});
