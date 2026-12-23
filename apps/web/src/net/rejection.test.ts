// @vitest-environment node
// 거절 하나가 거짓인지 가리는 규칙. 방 시험은 게임마다 둔다(nyrongppong·gostop·onecard의 거짓 거절 시험)
import { describe, expect, it } from "vitest";

import {
  FALSE_REJECTION,
  type Rejection,
  refutes,
  rejectionProblem,
} from "./rejection";

/**
 * 기록 넷(내 행동은 둘째와 넷째). 상태 2에서만 내 행동을 받아들인다. 받은 화면은 상태마다 하나씩이다.
 * 내 둘째 행동을 상태 2의 화면을 보고 보냈다가 거절당했다
 */
const problem = (change: Partial<Rejection>, log = [0, 1, 0, 1]) =>
  rejectionProblem(
    {
      action: '{"type":"call"}',
      before: 1,
      at: 2,
      sawBefore: 3,
      sawAfter: 3,
      refuted: false,
      ...change,
    },
    {
      log: log.map((seat) => ({ seat, action: { type: "play" } })),
      mineBefore: (at) => log.slice(0, at).filter((s) => s === 1).length,
      where: [0, 1, 2, 3, 4],
      acceptsAt: (at) => at === 2,
    },
  );

describe("엔진이 거절했다는 말", () => {
  it("그 상태에서 엔진이 받아들이면 거짓이고, 받아들이지 않으면 짚지 않는다", () => {
    expect(problem({ at: 2 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 3 })).toBeNull();
  });

  it("보낼 때 본 화면보다 짧은 기록을 대면 거짓이다", () => {
    expect(problem({ at: 2, sawBefore: 4 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 3, sawBefore: 4 })).toBeNull();
  });

  it("그 기록에 든 내 행동 수가 다르거나 끝난 기록보다 길면 거짓이다", () => {
    expect(problem({ at: 4 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 1, before: 0, sawBefore: null })).toBeNull();
    expect(problem({ at: 5, before: 2 })).toBe(FALSE_REJECTION);
  });
});

describe("엔진이 아닌 까닭", () => {
  it("보내지 못한 화면이 있다는데 그 화면을 이미 받았으면 거짓이다", () => {
    expect(problem({ why: "held", at: 2, sawAfter: 3 })).toBe(FALSE_REJECTION);
    expect(problem({ why: "held", at: 3, sawAfter: 3 })).toBeNull();
    expect(problem({ why: "held", at: 2, sawAfter: null })).toBeNull();
  });

  it("내 기기가 아는 사실과 맞지 않을 때만 짚는다", () => {
    for (const why of ["keys", "busy", "resuming", "stopped"] as const) {
      expect(problem({ why, refuted: true })).toBe(FALSE_REJECTION);
      expect(problem({ why, refuted: false })).toBeNull();
    }
  });

  it("이어 가지 못한 방장은 기록 길이를 몰라 보지 않는다", () => {
    expect(problem({ why: "resuming", at: 0 })).toBeNull();
  });
});

describe("refutes: 까닭이 내 기기가 아는 사실과 맞지 않는가", () => {
  const facts = { waitedMs: 0, steady: true, hostStopped: false };

  it("열쇠는 기다리는 시간(15초)이 다 됐을 때만 믿는다", () => {
    expect(refutes("keys", { ...facts, waitedMs: 9_999 })).toBe(true);
    expect(refutes("keys", { ...facts, waitedMs: 15_000 })).toBe(false);
  });

  it("준비 중·이어 가는 중은 끊긴 적이 있거나 새로고침했으면 믿는다", () => {
    for (const why of ["busy", "resuming"] as const) {
      expect(refutes(why, facts)).toBe(true);
      expect(refutes(why, { ...facts, steady: false })).toBe(false);
    }
  });

  it("멈췄다는 말은 방장이 부정을 알렸으면 믿는다", () => {
    expect(refutes("stopped", facts)).toBe(true);
    expect(refutes("stopped", { ...facts, hostStopped: true })).toBe(false);
  });
});
