import type {
  CheckResult,
  PublicLedger,
  RoundRecord,
  ScheduleEntry,
  TicketFinding,
} from "@game/stardraw-core";
import { expect, it } from "vitest";

import { resultText, ticketLines } from "./report";

const TRIAL: ScheduleEntry = {
  fromRound: 1,
  length: 3600,
  closeMargin: 5,
  powTarget: 2 ** 26,
  registerPowTarget: 2 ** 20,
  phase: "trial",
};

/** 1회차 기록이 3회차부터 정식 단계로 바꾼 장부 */
const LEDGER = {
  genesis: { epoch: 1793321700, entries: [TRIAL] },
  records: [1, 2, 3].map((round) => ({
    round,
    drandRound: 33_500_000 + round,
    scheduleChanges:
      round === 1 ? [{ ...TRIAL, fromRound: 3, phase: "live" }] : [],
  })) as unknown as RoundRecord[],
} as PublicLedger;

const FOUND = {
  found: true,
  round: 3,
  id: "abcd",
  ticket: { numbers: [1, 2, 3, 4, 5, 6] },
  included: true,
  rank: null,
  void: false,
} as unknown as TicketFinding;

const linesOf = (stopped: boolean) =>
  ticketLines("3-abcd", FOUND, {
    stopped,
    ledger: LEDGER,
  } as CheckResult & { ledger: PublicLedger }).join("\n");

it.each<[string, Partial<Parameters<typeof resultText>[0]>, string, string]>([
  [
    "장부만 검사했을 때",
    {},
    "모든 확인을 통과했습니다(건너뜀은 확인할 수단이 없거나, 받지 못했거나, 표본 밖인 것)",
    "실패한 항목은 없지만 주의할 것이 2개 있습니다",
  ],
  [
    "예측서를 찾지 못했을 때",
    { ticketFailed: true },
    "장부는 모든 확인을 통과했지만, 확인하려던 예측서를 장부에서 찾지 못했습니다",
    "장부에 실패한 항목은 없고 주의할 것이 2개 있지만, 확인하려던 예측서를 장부에서 찾지 못했습니다",
  ],
  [
    "다른 원천을 받지 못했을 때",
    { compare: "unread" },
    "이 장부는 모든 확인을 통과했지만, 다른 원천을 받지 못해 대조하지 못했습니다",
    "이 장부에 실패한 항목은 없고 주의할 것이 2개 있지만, 다른 원천을 받지 못해 대조하지 못했습니다",
  ],
])(
  "결과 줄은 %s 주의가 있으면 모든 확인을 통과했다고 하지 않는다",
  (_name, found, clean, warned) => {
    const base = { failed: false, compare: null, ticketFailed: false };
    expect(resultText({ ...base, ...found, warned: 0 })).toBe(clean);
    expect(resultText({ ...base, ...found, warned: 2 })).toBe(warned);
  },
);

it("내 예측서의 회차 이름은 바뀐 일정표까지 따라가 정한다", () => {
  const text = linesOf(false);
  expect(text).toContain("정식 1회(사슬 3) 예측서 abcd");
  expect(text).toContain("작업 증명도 전부 계산했습니다");
});

it("검사가 처음 일정표에서 멈췄으면 작업 증명을 계산했다고 적지 않는다", () => {
  const text = linesOf(true);
  expect(text).toContain("3회(사슬 3) 예측서 abcd");
  expect(text).not.toMatch(/정식|시험/);
  expect(text).toContain("작업 증명은 계산하지 않았습니다");
});
