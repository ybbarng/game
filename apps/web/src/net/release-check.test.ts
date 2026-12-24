import type { KeyRelease } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import {
  type EndingRules,
  type ReleaseCheck,
  releaseProblem,
  withheldProblem,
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

describe("약속 없이 달라고 한 옛 방장", () => {
  it("판 끝 화면이거나 바로 다음 걸음이 판을 끝냈으면 괜찮고, 아니면 짚는다", () => {
    expect(check(STATES[2] as object, {}, { ending })).toEqual(PASS);
    expect(check(STATES[1] as object, {}, { ending })).toEqual(PASS);
    expect(check(STATES[0] as object, {}, { ending })).toEqual(NOT_ENDED);
  });

  it("몇 장만 낸 것은 화면만 본다", () => {
    expect(check(STATES[0] as object, { all: false }, { ending })).toEqual(
      PASS,
    );
  });
});

describe("내 열쇠를 모두 냈는데 열리지 않은 판", () => {
  const gave = (more: Partial<KeyRelease> = {}): KeyRelease => ({
    round: 1,
    view: "{}",
    all: true,
    ...more,
  });
  const withheld = (owing: number[], release = gave()) =>
    withheldProblem({
      releases: [release],
      owing: () => owing,
      nameOf: (seat) => ["민준", "서연", "지호", "하은"][seat] ?? "",
    });

  it("방장의 열쇠가 없으면 방장을 짚는다", () => {
    expect(withheld([0, 2])).toEqual({
      ok: false,
      seat: 0,
      reason: "방장 기기가 카드를 열어 주지 않았어요.",
    });
  });

  it("참가자의 열쇠만 없으면 누구 것인지 알리되 짚지 않는다", () => {
    expect(withheld([3, 2])).toEqual({
      ok: false,
      seat: null,
      reason:
        "지호·하은님 기기가 카드를 열어 주지 않아 이 판을 확인하지 못했어요.",
    });
  });

  it("다 모였거나, 이미 확인한 판이거나, 몇 장만 낸 판이면 괜찮다", () => {
    expect(withheld([])).toEqual(PASS);
    expect(withheld([0], gave({ checked: true }))).toEqual(PASS);
    expect(withheld([0], gave({ all: false }))).toEqual(PASS);
  });
});
