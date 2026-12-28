import type {
  CheckResult,
  PublicLedger,
  RoundRecord,
  ScheduleEntry,
  TicketFinding,
} from "@game/stardraw-core";
import { expect, it } from "vitest";

import { ticketLines } from "./report";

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
