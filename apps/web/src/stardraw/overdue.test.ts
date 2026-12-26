import {
  acceptFrom,
  DRAND_DELAY,
  roundAt,
  roundTimes,
  type Schedule,
} from "@game/stardraw-core";
import { describe, expect, it } from "vitest";

import { gateClock, gateStatusLine } from "./gate-status";
import type { LedgerStatus } from "./local-ledger";
import { overdueDraw, overdueHeadline, overdueNext } from "./overdue";
import { roundCardText } from "./round-card";
import { timetable } from "./timetable";

// 서버 시험 운영과 같은 20분 회차: 관측 x:00·x:20·x:40, 마감은 그 5분 앞. 1회 관측 2026-12-23 21:40 KST
const MIN = 60;
const at = (time: string) => Date.parse(`2026-12-${time}:00+09:00`) / 1000;
const SCHEDULE: Schedule = {
  epoch: at("23T21:15"),
  entries: [
    {
      fromRound: 1,
      length: 20 * MIN,
      closeMargin: 60,
      powTarget: 2 ** 26,
      registerPowTarget: 2 ** 20,
      phase: "trial",
    },
  ],
};

/** 기록이 `records`회까지 있을 때의 장부 상태(RemoteLedger.status와 같은 규칙). 서버에는 방금 물었다 */
function statusAt(now: number, records: number, checkedAt = now): LedgerStatus {
  const round = roundAt(SCHEDULE, now) as number;
  const times = roundTimes(SCHEDULE, round);
  const ready = records >= round - 1 && now >= acceptFrom(SCHEDULE, round);
  return {
    round,
    times,
    phase: !ready ? "waiting" : now >= times.entryDeadline ? "closing" : "open",
    now,
    nextDrawAt: roundTimes(SCHEDULE, records + 1).closesAt + DRAND_DELAY,
    nextDrawRound: records + 1,
    checkedAt,
    entries: 0,
  };
}

const card = (s: LedgerStatus) => roundCardText(SCHEDULE, s, () => false);
const line = (s: LedgerStatus) => gateStatusLine(SCHEDULE, s, null);
const rows = (s: LedgerStatus) =>
  timetable(
    SCHEDULE,
    s.nextDrawRound - 1,
    s.now,
    s.round,
    s.phase === "waiting" ? s.nextDrawRound : null,
    false,
    overdueDraw(SCHEDULE, s),
  ).rows.map((r) => [r.round, r.state]);

describe("관측이 늦어질 때", () => {
  it("12월 23일처럼 22:00 관측부터 멈추면: 1분까지는 관측 중, 그 뒤로는 시각을 말하지 않는다", () => {
    // 2회 관측이 22:00이다
    const before = statusAt(at("23T22:01") - 1, 1);
    expect(card(before)).toMatchObject({ round: 2, state: "observing" });
    expect(line(before)).toBe(
      `지금 시험 2회 관측 중이에요 · 시험 3회 예측은 ${gateClock(at("23T22:01"))}부터`,
    );

    const late = statusAt(at("23T22:01"), 1);
    expect(card(late)).toMatchObject({
      round: 2,
      state: "overdue",
      headline: "시험 2회 관측이 늦어지고 있어요.",
      note: "관측이 끝나야 시험 3회를 예측할 수 있어요.",
      countdown: null,
      foot: null,
    });
    expect(line(late)).toBe(
      "시험 2회 관측이 늦어지고 있어요 · 시험 3회 예측은 관측이 끝난 뒤부터",
    );
    expect(rows(late).slice(0, 3)).toEqual([
      [2, "late"],
      [3, "upcoming"],
      [4, "upcoming"],
    ]);
  });

  it("여럿 밀리면 가장 앞 회차를 말하고, 모두 끝나야 지금 회차를 예측할 수 있다고 한다", () => {
    // 23:48에 풀리기 직전: 22:00~23:40 관측 여섯이 밀렸다
    const s = statusAt(at("23T23:47"), 1);
    expect(card(s)).toMatchObject({
      round: 2,
      headline: "시험 2회 관측이 늦어지고 있어요.",
      note: "관측이 모두 끝나야 시험 8회를 예측할 수 있어요.",
    });
    expect(line(s)).toBe(
      "시험 2회 관측이 늦어지고 있어요 · 시험 8회 예측은 관측이 모두 끝난 뒤부터",
    );
    expect(rows(s)).toEqual([
      ...[2, 3, 4, 5, 6, 7].map((r) => [r, "late"]),
      ...rows(s).slice(6),
    ]);
    expect(rows(s)[6]).toEqual([8, "upcoming"]);
    // 밀린 기록이 모두 들어오면 바로 평소 글이다
    const back = statusAt(at("23T23:48"), 7);
    expect(card(back)).toMatchObject({ round: 8, state: "open" });
    expect(rows(back)[0]).toEqual([8, "open"]);
  });

  it("많이 밀려도 관측 시간표에 지금 회차가 보인다", () => {
    const s = statusAt(at("24T09:10"), 1);
    expect(rows(s)).toContainEqual([s.round, "upcoming"]);
  });

  it("지금 회차의 마감도 지났으면 예측할 수 있는 것은 그다음 회차다", () => {
    const deadline = roundTimes(SCHEDULE, 3).entryDeadline;
    const s = statusAt(deadline, 1);
    expect(s.round).toBe(3);
    expect(card(s).note).toBe(
      "관측이 모두 끝나야 시험 4회를 예측할 수 있어요.",
    );
    expect(rows(s)[1]).toEqual([3, "closed"]);
  });

  it("관측 시각 뒤로 서버에 다시 묻지 못했으면 기록을 기다린다고만 한다(이미 끝났을 수 있다)", () => {
    const s = statusAt(at("23T22:30"), 1, at("23T21:50"));
    expect(card(s)).toMatchObject({
      headline: "시험 2회 관측 기록을 기다리고 있어요.",
      note: null,
      foot: null,
    });
    expect(line(s)).toBe("시험 2회 관측 기록을 기다리고 있어요.");
    expect(rows(s)[0]).toEqual([2, "closed"]);
  });

  it("관측 1분이 끝나기 몇 초 전에 들은 답이면 1분이 되는 순간 바로 늦어진다고 한다", () => {
    const heard = (t: number) =>
      overdueDraw(SCHEDULE, statusAt(at("23T22:01"), 1, t))?.late;
    expect(heard(at("23T22:01") - 10)).toBe(true);
    expect(heard(at("23T22:01") - 11)).toBe(false);
  });

  it("기록이 11초 뒤에 오는 평소 회차에서는 늦어진다는 글이 한 번도 나오지 않는다", () => {
    const observe = at("23T22:00");
    const states = new Set<string>();
    for (let now = observe - 10 * MIN; now < observe + 5 * MIN; now++)
      states.add(card(statusAt(now, now < observe + 11 ? 1 : 2)).state);
    expect([...states]).toEqual(["open", "drawing", "observing"]);
  });

  it("우주국 말로는 「~습니다」", () => {
    const o = overdueDraw(SCHEDULE, statusAt(at("23T22:10"), 1));
    if (!o) throw new Error("늦어진 회차가 없다");
    expect(
      `${overdueHeadline(SCHEDULE, o, true)}. ${overdueNext(SCHEDULE, o, true)}`,
    ).toBe(
      "시험 2회 관측이 늦어지고 있습니다. 관측이 끝나야 시험 3회를 예측할 수 있습니다.",
    );
  });
});
