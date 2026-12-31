import { type KeyRelease, UNDONE_DIFFERS } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import {
  DECK_TOO_EARLY,
  deckUndoneBy,
  type EndingRules,
  type ReleaseCheck,
  releaseProblem,
} from "./release-check";

/** 두 판짜리 진행: 1판을 2번 자리의 스톱(기록 1번째)이 끝낸다 */
const STATES = [
  { roundNumber: 1, step: 0 },
  { roundNumber: 1, step: 1 },
  { roundNumber: 1, step: 2, over: true },
  { roundNumber: 2, step: 3 },
];
const DISCARD = { seat: 1, action: { type: "discard", card: "01a" } };
const STOP = { seat: 2, action: { type: "stop" } };
const LOG = [DISCARD, STOP, { seat: 0, action: { type: "nextRound" } }];
const FAKE = { roundNumber: 1, step: 9 };
/** 기록 1번째 걸음에 쓴다는 말 */
const PROMISED = { at: 1, ...STOP };

const ending: EndingRules = {
  over: (s, round) => {
    const state = s as { roundNumber: number; over?: boolean };
    return state.roundNumber > round || state.over === true;
  },
  ends: (_state, _seat, action) => (action as { type: string }).type === "stop",
};

const PASS = { ok: true };
const FALSE_SCREEN = {
  ok: false,
  seat: 0,
  reason: "방장이 실제 진행과 다른 화면을 보내 카드를 미리 열게 했어요.",
};
const NOT_ENDED = {
  ok: false,
  seat: 0,
  reason: "방장이 모두의 카드를 열어 달라고 한 뒤 판을 끝내지 않았어요.",
};

const check = (
  view: object,
  release: Partial<KeyRelease> = {},
  more: Partial<ReleaseCheck> = {},
) =>
  releaseProblem({
    releases: [{ round: 1, view: JSON.stringify(view), all: true, ...release }],
    decks: [],
    openView: (v) => v,
    states: STATES,
    replayed: STATES.map((s) => JSON.stringify(s)),
    complete: Number.POSITIVE_INFINITY,
    log: LOG,
    byHost: (seat) => seat === 0,
    realAction: (action) => action,
    ...more,
  });

describe("믿은 화면", () => {
  it("다시 계산한 진행에 있던 화면이면 괜찮고, 없던 화면이면 짚는다", () => {
    expect(check(STATES[2] as object)).toEqual(PASS);
    expect(check(FAKE)).toEqual(FALSE_SCREEN);
  });

  it("카드가 다 열렸는데도 열지 못하는 화면은 거짓 화면으로 짚는다", () => {
    expect(check(STATES[2] as object, {}, { openView: () => null })).toEqual(
      FALSE_SCREEN,
    );
  });

  it("끝까지 다시 계산하지 못한 판의 화면은 가리지 않고, 그 앞 판의 거짓 화면은 짚는다", () => {
    expect(check({ roundNumber: 2, step: 9 }, {}, { complete: 1 })).toEqual(
      PASS,
    );
    expect(check(FAKE, {}, { complete: 1 })).toEqual(FALSE_SCREEN);
  });
});

describe("방장이 돌아가 되돌려진 것(undone)", () => {
  const UNNAMED = { ok: false, seat: null, reason: UNDONE_DIFFERS };
  const undone = { undone: true as const };
  const deck = { round: 1, by: PROMISED, view: JSON.stringify(FAKE) };

  it.each([
    ["화면", FAKE, undone, {}],
    [
      "약속",
      STATES[1] as object,
      { ...undone, end: { at: 1, seat: 0, action: { type: "stop" } } },
      { ending },
    ],
    [
      "더미를 연 때",
      STATES[2] as object,
      {},
      { decks: [{ ...deck, ...undone }] },
    ],
  ])("%s: 기록과 다르면 누구도 짚지 않는다", (_name, view, release, more) => {
    expect(check(view, release, more)).toEqual(UNNAMED);
  });

  it("더미를 연 화면에서 누른 때에 따른 칸만 다르면 괜찮고, 되돌려지지 않았거나 다른 칸도 다르면 아니다", () => {
    const untimedView = (view: unknown) => ({ ...(view as object), left: 0 });
    const opened = (view: object, more: object = undone) =>
      check(
        STATES[2] as object,
        {},
        {
          untimedView,
          decks: [{ ...deck, view: JSON.stringify(view), ...more }],
        },
      );
    const timed = { ...(STATES[1] as object), left: 2000 };
    expect(opened(timed)).toEqual(PASS);
    expect(opened({ ...FAKE, left: 2000 })).toEqual(UNNAMED);
    expect(opened(timed, {})).toMatchObject({
      seat: 0,
      reason: DECK_TOO_EARLY,
    });
  });

  it("기록에 있는 화면이면 괜찮다", () => {
    expect(check(STATES[2] as object, undone)).toEqual(PASS);
  });

  it("되돌려지지 않은 것도 다르면 방장을 짚는다", () => {
    const fake = { round: 1, view: JSON.stringify(FAKE), all: true };
    const releases = [{ ...fake, ...undone }, fake];
    expect(check(FAKE, {}, { releases })).toEqual(FALSE_SCREEN);
    expect(check(FAKE, undone, { decks: [deck] })).toMatchObject({
      seat: 0,
      reason: DECK_TOO_EARLY,
    });
  });
});

describe("되돌려진 더미 요청의 걸음이 기록에서 달라졌나(deckUndoneBy)", () => {
  const by = { at: 1, seat: 0, action: { type: "draw" } };
  const undoneBy = (index: number, more: object = {}) =>
    deckUndoneBy(index, {
      decks: [{ round: 1, by, undone: true, ...more }],
      log: LOG,
      realAction: (action) => action,
    });

  it("그 걸음부터 달라진 것으로 보고, 그 앞은 그대로다", () => {
    expect([0, 1, 2].map((index) => undoneBy(index))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("기록이 그 걸음 앞에서 끝났어도 달라진 것이다", () => {
    expect(undoneBy(3, { by: { ...by, at: 3 } })).toBe(true);
  });

  it("기록이 그 걸음과 같거나 되돌려지지 않았으면 달라지지 않았다", () => {
    expect(undoneBy(2, { by: PROMISED })).toBe(false);
    expect(
      deckUndoneBy(2, {
        decks: [{ round: 1, by }],
        log: LOG,
        realAction: (action) => action,
      }),
    ).toBe(false);
  });
});

describe("판이 끝나는 걸음 전에 연 판: 약속대로 끝냈나", () => {
  const promised = (
    end: Partial<NonNullable<KeyRelease["end"]>>,
    more: Partial<ReleaseCheck> = {},
  ) =>
    check(
      STATES[1] as object,
      { end: { at: 1, ...STOP, ...end } },
      { ending, ...more },
    );

  it("약속한 걸음으로 판이 끝났으면 괜찮다", () => {
    expect(promised({})).toEqual(PASS);
  });

  it("약속한 뒤 그만뒀거나, 그 걸음을 넣기 전에 기록이 끝났으면 괜찮다", () => {
    const quit = { seat: 0, action: { type: "retire" } };
    expect(promised({}, { log: [DISCARD, quit] })).toEqual(PASS);
    expect(promised({}, { log: [DISCARD] })).toEqual(PASS);
  });

  it.each([
    ["다른 행동", { seat: 2, action: { type: "draw" } }],
    ["다른 사람의 같은 행동", { seat: 1, action: { type: "stop" } }],
  ])("약속과 다르게 이어 갔으면 짚는다: %s", (_name, instead) => {
    expect(promised({}, { log: [DISCARD, instead] })).toEqual(NOT_ENDED);
  });

  it("약속한 걸음을 뒀어도 판이 이어졌으면 짚는다", () => {
    const states = [STATES[0], STATES[1], { roundNumber: 1, step: 2 }];
    expect(
      promised({}, { states, replayed: states.map((s) => JSON.stringify(s)) }),
    ).toEqual(NOT_ENDED);
  });

  it("걸음을 앞당겨 열쇠를 받아 갔으면, 나중에 약속대로 끝냈어도 짚는다", () => {
    const release = { end: { at: 1, ...STOP } };
    expect(check(STATES[0] as object, release, { ending })).toEqual(NOT_ENDED);
  });

  it("진짜 카드로는 끝나지 않는 행동이면 그만뒀어도 짚는다. 참가자의 행동이면 누구 탓인지 가리지 않는다", () => {
    const quit = { seat: 0, action: { type: "retire" } };
    const draw = { action: { type: "draw" } };
    const log = [DISCARD, quit];
    expect(promised({ ...draw, seat: 0 }, { log })).toEqual(NOT_ENDED);
    expect(promised({ ...draw, seat: 2 }, { log })).toEqual({
      ok: false,
      seat: null,
      reason: "판을 끝낸다고 한 행동이 진짜 카드로는 규칙에 맞지 않아요.",
    });
  });
});

describe("더미를 연 때", () => {
  /** 기록 1번째 걸음에 쓸 더미를 `view`를 보던 때 열었다 */
  const opened = (view: object, more: Partial<ReleaseCheck> = {}) =>
    check(
      STATES[2] as object,
      {},
      {
        decks: [{ round: 1, by: PROMISED, view: JSON.stringify(view) }],
        ...more,
      },
    );

  it("어느 화면에서 연 것인지 모르면 짚지 않는다", () => {
    const decks = [{ round: 1, by: PROMISED }];
    expect(check(STATES[2] as object, {}, { decks })).toEqual(PASS);
  });

  it("그 카드를 쓰는 걸음 바로 앞의 화면이면 괜찮고, 다른 화면이면 방장을 짚는다", () => {
    expect(opened(STATES[1] as object)).toEqual(PASS);
    expect(opened(STATES[0] as object)).toEqual({
      ok: false,
      seat: 0,
      reason: DECK_TOO_EARLY,
    });
  });

  it("그 걸음까지 다시 계산하지 못했으면 짚지 않는다", () => {
    const replayed = [JSON.stringify(STATES[0])];
    expect(opened(STATES[0] as object, { replayed, complete: 0 })).toEqual(
      PASS,
    );
  });
});

describe("약속 없이 낸 열쇠", () => {
  it("판 끝 화면을 믿고 냈으면 괜찮고, 끝나지 않은 화면이면 짚는다", () => {
    expect(check(STATES[2] as object, {}, { ending })).toEqual(PASS);
    expect(check(STATES[1] as object, {}, { ending })).toEqual(NOT_ENDED);
  });

  it("몇 장만 낸 것은 화면만 본다", () => {
    expect(check(STATES[0] as object, { all: false }, { ending })).toEqual(
      PASS,
    );
  });
});
