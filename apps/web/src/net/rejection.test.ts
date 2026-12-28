// @vitest-environment node
// 거절 하나가 거짓인지 가리는 규칙. 방 시험은 게임마다 둔다(nyrongppong·gostop·onecard의 거짓 거절 시험)
import { describe, expect, it } from "vitest";

import {
  FALSE_REJECTION,
  type Rejection,
  refutes,
  rejectionProblem,
  screenFinder,
  screenPrint,
  tellsRejectAt,
} from "./rejection";

/** 기록에서 「방장이 그만뒀다」를 나타내는 자리 */
const RETIRE = -1;

/**
 * 기록 넷(내 행동은 둘째와 넷째). 상태 2에서만 내 행동을 받아들인다. 받은 화면은 상태마다 하나씩이다.
 * 내 둘째 행동을 상태 2의 화면을 보고 보냈다가 거절당했다
 */
const problem = (
  change: Partial<Rejection>,
  log = [0, 1, 0, 1],
  unsaved = false,
  place = 0,
) =>
  rejectionProblem(
    {
      action: '{"type":"call"}',
      before: 1,
      at: 2,
      saw: 3,
      screen: "화면 2",
      refuted: false,
      ...change,
    },
    {
      log: log.map((seat) => ({
        seat,
        action: { type: seat === RETIRE ? "retire" : "play" },
      })),
      mineBefore: (at) => log.slice(0, at).filter((s) => s === 1).length,
      unsaved,
      where: [0, 1, 2, 3, 4],
      place,
      acceptsAt: (at) => at === 2,
    },
  );

describe("엔진이 거절했다는 말", () => {
  it("그 상태에서 엔진이 받아들이면 거짓이고, 받아들이지 않으면 짚지 않는다", () => {
    expect(problem({ at: 2 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 3 })).toBeNull();
  });

  it("보낼 때 본 화면보다 짧은 기록을 대면 거짓이다", () => {
    expect(problem({ at: 2, saw: 4 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 3, saw: 4 })).toBeNull();
  });

  it("새로고침했으면 남겨 둔 화면을 찾은 자리로 보고, 찾지 못했으면 보지 않는다", () => {
    const refused = { at: 1, before: 0, saw: null };
    const at = (place: number) => problem(refused, [0, 0, 1], false, place);
    expect([2, 1, -1].map(at)).toEqual([FALSE_REJECTION, null, null]);
  });

  it("그 기록에 든 내 행동 수가 다르거나 끝난 기록보다 길면 거짓이다", () => {
    expect(problem({ at: 4 })).toBe(FALSE_REJECTION);
    expect(problem({ at: 1, before: 0, saw: 1 })).toBeNull();
    expect(problem({ at: 5, before: 2 })).toBe(FALSE_REJECTION);
  });

  it("새로고침하며 잊은 행동이 있을 수 있으면 그 기록에 든 내 행동이 더 적을 때만 거짓이다", () => {
    const log = [0, 1, 0, 1];
    expect(problem({ at: 4 }, log, true)).toBeNull();
    expect(problem({ at: 1, saw: 1 }, log, true)).toBe(FALSE_REJECTION);
  });

  it("모르는 까닭을 대도 엔진이 거절했다는 말로 본다", () => {
    const why = "held" as Rejection["why"] & string;
    expect(problem({ why, at: 2 })).toBe(FALSE_REJECTION);
    expect(problem({ why, at: 3 })).toBeNull();
  });
});

it("남겨 둔 화면은 지문으로도, 예전 화면이 남긴 JSON으로도 찾는다", async () => {
  const placeOf = screenFinder(["화면 0", "화면 1", "화면 1"]);
  const kept = [
    await screenPrint("화면 1"),
    "화면 1",
    await screenPrint("가린 화면"),
    "가린 화면",
  ];
  expect(await Promise.all(kept.map(placeOf))).toEqual([1, 1, -1, -1]);
});

describe("기록 길이가 없는 거절", () => {
  it("예전 화면의 방장이면 짚지 않는다", () => {
    expect(
      problem({ at: null, refuted: tellsRejectAt({ roomPlan: 1 }) }),
    ).toBeNull();
    expect(problem({ at: null, refuted: tellsRejectAt({}) })).toBeNull();
  });

  it("기록 길이를 싣는 화면의 방장이면 거짓이다", () => {
    expect(problem({ at: null, refuted: tellsRejectAt({ roomPlan: 2 }) })).toBe(
      FALSE_REJECTION,
    );
  });
});

describe("엔진이 아닌 까닭", () => {
  it("판을 멈췄다는 말은 그 기록이 게임을 그만둔 뒤이면 믿는다", () => {
    const why = "stopped";
    const refuted = true;
    expect(problem({ why, refuted, at: 3 }, [0, 1, RETIRE])).toBeNull();
    expect(problem({ why, refuted, at: 2 }, [0, 1, RETIRE])).toBe(
      FALSE_REJECTION,
    );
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
  const facts = {
    waitedMs: 0,
    hostPlaying: true,
    sentHere: true,
    hostStopped: false,
  };

  it("열쇠는 기다리는 시간(15초)이 다 됐을 때만 믿는다", () => {
    expect(refutes("keys", { ...facts, waitedMs: 9_999 })).toBe(true);
    expect(refutes("keys", { ...facts, waitedMs: 15_000 })).toBe(false);
  });

  it("이어 가는 중이라는 말은 이어진 뒤 화면을 받기 전에만 믿는다", () => {
    expect(refutes("resuming", facts)).toBe(true);
    expect(refutes("resuming", { ...facts, hostPlaying: false })).toBe(false);
  });

  it("이어 가는 중이라는 말은 이번 연결에서 보낸 행동에만 믿는다", () => {
    expect(
      refutes("resuming", { ...facts, hostPlaying: false, sentHere: false }),
    ).toBe(true);
  });

  it("앞 행동을 준비하는 중이라는 말은 끊겼다 이어진 뒤에도 믿지 않는다", () => {
    expect(refutes("busy", facts)).toBe(true);
    expect(refutes("busy", { ...facts, hostPlaying: false })).toBe(true);
  });

  it("새로고침하며 잊은 행동이 있을 수 있으면 앞 행동을 준비하는 중이라는 말을 믿는다", () => {
    expect(refutes("busy", { ...facts, mayWaitForgotten: true })).toBe(false);
  });

  it("멈췄다는 말은 방장이 부정을 알렸으면 믿는다", () => {
    expect(refutes("stopped", facts)).toBe(true);
    expect(refutes("stopped", { ...facts, hostStopped: true })).toBe(false);
  });
});
