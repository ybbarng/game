import { describe, expect, it } from "vitest";

import { type ReleaseCheck, releaseProblem } from "./release-check";

/** 두 판짜리 진행: 1판 세 걸음(둘째에서 다음에 끝날 수 있다), 2판 두 걸음 */
const STATES = [
  { roundNumber: 1, step: 0 },
  { roundNumber: 1, step: 1, near: true },
  { roundNumber: 1, step: 2 },
  { roundNumber: 2, step: 3 },
  { roundNumber: 2, step: 4 },
];
const FAKE = { roundNumber: 1, step: 9 };

const check = (
  view: object,
  more: Partial<ReleaseCheck> = {},
  release: { all?: boolean; past?: true } = {},
) =>
  releaseProblem({
    releases: [{ round: 1, view: JSON.stringify(view), all: true, ...release }],
    openView: (v) => v,
    states: STATES,
    replayed: STATES.map((s) => JSON.stringify(s)),
    complete: Number.POSITIVE_INFINITY,
    ...more,
  });

const FALSE_SCREEN =
  "방장이 실제 진행과 다른 화면을 보내 열쇠를 미리 받아 갔어요.";
const NOT_ENDING =
  "방장이 판이 끝날 수 없는 때에 모든 열쇠를 미리 받아 갔어요.";

const ending: Partial<ReleaseCheck> = {
  mayGiveAll: (s, round) => {
    const state = s as { roundNumber: number; near?: boolean };
    return state.roundNumber > round || state.near === true;
  },
};

describe("방장 화면을 믿고 낸 열쇠 확인", () => {
  it("다시 계산한 진행에 있던 화면이면 괜찮고, 없던 화면이면 짚는다", () => {
    expect(check(STATES[2] as object)).toBeNull();
    expect(check(FAKE)).toBe(FALSE_SCREEN);
  });

  it("카드가 다 열렸는데도 열지 못하는 화면은 거짓 화면으로 짚는다", () => {
    expect(check(STATES[2] as object, { openView: () => null })).toBe(
      FALSE_SCREEN,
    );
  });

  it("끝까지 다시 계산하지 못한 판의 화면은 가리지 않고, 그 앞 판의 거짓 화면은 짚는다", () => {
    expect(check({ roundNumber: 2, step: 9 }, { complete: 1 })).toBeNull();
    expect(check(FAKE, { complete: 1 })).toBe(FALSE_SCREEN);
  });

  it("끝나는 걸음 전에 여는 게임은 그 화면에서 끝날 수 있었는지도 본다", () => {
    expect(check(STATES[0] as object, ending)).toBe(NOT_ENDING);
    expect(check(STATES[1] as object, ending)).toBeNull();
    expect(check(STATES[3] as object, ending)).toBeNull();
  });

  it("몇 장만 낸 것은 화면만 본다", () => {
    expect(check(STATES[0] as object, ending, { all: false })).toBeNull();
  });

  it("끊긴 사이에 온 요청은 그 화면까지의 어느 걸음에서든 끝날 수 있었으면 괜찮다", () => {
    expect(check(STATES[2] as object, ending)).toBe(NOT_ENDING);
    expect(check(STATES[2] as object, ending, { past: true })).toBeNull();
    expect(check(STATES[0] as object, ending, { past: true })).toBe(NOT_ENDING);
  });
});
