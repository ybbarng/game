import { describe, expect, it } from "vitest";

import { genesisAnchorFile } from "./anchor";
import { type AnchorCommits, anchorNotices } from "./anchor-notice";
import {
  anchorsOf,
  easier,
  FakeAnchorRepo,
  GENESIS,
  ledgerWith,
  live,
  placeOf,
} from "./anchor-repo-fixture";
import { type EarlySealScope, githubWitness } from "./early-seal";
import { OP_VERSION, type Operation, opId } from "./operations";
import { checkPublicLedger, type PublicLedger } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundTimes } from "./schedule";
import { UNKNOWN } from "./seal-copy";

/** 일정 변경·운영 기록이 실린 회차의 앵커(docs/36 11-88) */

const ROUNDS = 12;
const PLAIN = ledgerWith(ROUNDS);
/** 5회차 기록에 9회차부터의 일정 줄을 실은 장부 */
const CHANGED = ledgerWith(ROUNDS, { 5: easier(9) });
const timesOf = (round: number) => roundTimes(GENESIS, round);
const NOW = timesOf(ROUNDS).closesAt + 600;

const repoOf = (built?: typeof PLAIN) => {
  const repo = new FakeAnchorRepo();
  repo.now = NOW;
  repo.push("main", GENESIS.epoch - 100, {
    "genesis.txt": genesisAnchorFile(GENESIS),
  });
  if (built) repo.publish(built);
  return repo;
};

const check = async (
  repo: FakeAnchorRepo,
  ledger: PublicLedger = CHANGED.ledger,
  scope: EarlySealScope = "all",
) => {
  repo.asked.length = 0;
  const { items, problems } = await checkPublicLedger({
    base: "",
    ledger,
    fetch: repo.fetch,
    beaconVerifier: () => true,
    voidBeacon: async () => null,
    github: { now: NOW, scope },
  });
  const { status, detail } = items.find((i) => i.id === "anchor-notice") ?? {};
  return {
    notice: { status, detail },
    failed: items.filter((i) => i.status === "fail").map((i) => i.id),
    problems,
  };
};

describe("예고가 실린 회차의 앵커", () => {
  it("효력 전에 한 번만 올렸으면 통과한다", async () => {
    const { notice, problems } = await check(repoOf(CHANGED));
    expect(problems).toEqual([]);
    expect(notice).toEqual({
      status: "pass",
      detail: "효력 전에 한 번만 올린 회차: 5",
    });
  });

  it("실린 회차가 없으면 건너뜀이고 커밋 기록을 묻지 않는다", async () => {
    const repo = repoOf(PLAIN);
    const { notice } = await check(repo, PLAIN.ledger);
    expect(notice).toEqual({
      status: "skip",
      detail: "일정 변경이나 운영 기록이 실린 회차가 없습니다",
    });
    expect(
      repo.asked.some(
        (u) => u.startsWith("/commits") && u.includes(placeOf(5)),
      ),
    ).toBe(false);
  });

  it("올린 앵커를 다른 기록으로 바꿨으면 실패한다", async () => {
    const other = ledgerWith(ROUNDS, { [ROUNDS]: easier(ROUNDS + 4) });
    const repo = repoOf(PLAIN);
    repo.push("trial", NOW - 60, {
      [placeOf(ROUNDS)]: anchorsOf(other.ledger).get(ROUNDS) as string,
    });
    const { notice, failed, problems } = await check(repo, other.ledger);
    expect(problems).toEqual([]);
    expect(failed).toEqual(["anchor-notice"]);
    expect(notice.detail).toBe("올린 앵커를 고치거나 지운 회차: 12");
  });

  it("지웠다가 다시 올렸어도 실패한다", async () => {
    const repo = repoOf(CHANGED);
    repo.push("trial", NOW - 60, { [placeOf(5)]: null });
    repo.push("trial", NOW - 30, {
      [placeOf(5)]: anchorsOf(CHANGED.ledger).get(5) as string,
    });
    expect((await check(repo)).notice.status).toBe("fail");
  });

  /** 5회차 앵커만 그 시각에 올린 저장소. 커밋에는 제때 시각을 적는다 */
  const pushedAt = (at: number) => {
    const repo = repoOf();
    const texts = anchorsOf(CHANGED.ledger);
    const files = (rounds: number[]) =>
      Object.fromEntries(
        rounds.map((r) => [placeOf(r), texts.get(r) as string]),
      );
    repo.push("trial", timesOf(4).closesAt, files([1, 2, 3, 4]));
    repo.push("trial", at, files([5]), timesOf(5).closesAt + 310);
    repo.push("trial", NOW - 1, files([6, 7, 8, 9, 10, 11, 12]));
    return repo;
  };
  it("커밋 시각이 일러도 push가 효력보다 늦으면 주의다. 효력이 생기는 순간까지는 제때다", async () => {
    const starts = timesOf(9).opensAt;
    expect((await check(pushedAt(starts))).notice.status).toBe("pass");
    expect((await check(pushedAt(starts + 1))).notice).toEqual({
      status: "warn",
      detail: "활동 기록에 효력 전 push가 없는 회차: 5",
    });
  });

  it("커밋이 하나여도 활동 기록에 없으면 주의다", async () => {
    const repo = repoOf(CHANGED);
    repo.answer = (path) =>
      path.startsWith("/commits?") && path.includes(placeOf(5))
        ? Response.json([
            {
              sha: "ab".repeat(20),
              commit: { committer: { date: "2026-10-30T05:00:00Z" } },
            },
          ])
        : undefined;
    expect((await check(repo)).notice).toEqual({
      status: "warn",
      detail: "활동 기록에 효력 전 push가 없는 회차: 5",
    });
  });

  it.each([
    [
      "커밋 기록을 받지 못하면",
      (path: string) => path.startsWith("/commits?"),
      new Response("", { status: 500 }),
      "커밋 기록 확인 못 함: 5",
    ],
    [
      "커밋 기록이 비어 있으면",
      (path: string) => path.startsWith("/commits?"),
      Response.json([]),
      "커밋 기록 확인 못 함: 5",
    ],
    [
      "활동 기록을 받지 못하면",
      (path: string) => path === "/activity?ref=refs/heads/trial&per_page=100",
      new Response("", { status: 500 }),
      "한 번만 올렸으나 push 시각 확인 못 함: 5",
    ],
  ])("%s 통과가 아니라 건너뜀이다", async (_, blocked, answer, detail) => {
    const repo = repoOf(CHANGED);
    repo.answer = (path) => (blocked(path) ? answer.clone() : undefined);
    expect((await check(repo)).notice).toEqual({ status: "skip", detail });
  });

  it("정식 단계 회차는 main의 활동 기록으로 본다", async () => {
    const built = ledgerWith(ROUNDS, { 1: live(5), 6: easierLive(10) });
    const { notice, problems } = await check(repoOf(built), built.ledger);
    expect(problems).toEqual([]);
    expect(notice).toEqual({
      status: "pass",
      detail: "효력 전에 한 번만 올린 회차: 1, 6",
    });
  });
});

const easierLive = (fromRound: number) => ({
  ...easier(fromRound),
  phase: "live" as const,
});

describe("효력 회차와 묻는 차례", () => {
  /** 5회차 기록에 실은 운영 기록 */
  const withOperations = (...effective: number[]) =>
    PLAIN.ledger.records.map((r) =>
      r.round === 5
        ? ({
            ...r,
            operations: effective.map(
              (effectiveRound) => ({ effectiveRound }) as Operation,
            ),
          } satisfies RoundRecord)
        : r,
    );
  const source = (at: number): AnchorCommits => ({
    anchorHistory: async () => [{ sha: "c1", date: 0 }],
    pushedAt: async () => at,
  });
  it.each([
    ["효력 회차", [10], 10],
    ["여럿이면 가장 이른 것", [12, 10, 11], 10],
    ["효력 회차가 따로 없는 것은 예고 기간이 끝나는 회차", [0], 9],
    ["효력 회차가 있는 것과 없는 것이 섞이면 있는 것", [0, 11], 11],
  ])("운영 기록: %s", async (_, effective, round) => {
    const statusAt = async (at: number) =>
      (
        await anchorNotices(
          withOperations(...effective),
          GENESIS,
          source(at),
        ).item()
      ).status;
    expect(await statusAt(timesOf(round).opensAt)).toBe("pass");
    expect(await statusAt(timesOf(round).opensAt + 1)).toBe("warn");
  });

  it("예고 취소는 취소하려는 기록의 효력 회차로 본다", async () => {
    const body = { v: OP_VERSION, after: new Uint8Array(32) };
    const planned = {
      ...body,
      kind: "affiliation-end",
      effectiveRound: 7,
      target: new Uint8Array(32).fill(1),
    } as Operation;
    const cancel = {
      ...body,
      kind: "cancel",
      effectiveRound: 0,
      target: opId(planned),
    } as Operation;
    const records = PLAIN.ledger.records.map((r) =>
      r.round === 3
        ? { ...r, operations: [planned] }
        : r.round === 5
          ? { ...r, operations: [cancel] }
          : r,
    );
    const detailAt = async (at: number) =>
      (await anchorNotices(records, GENESIS, source(at)).item()).detail;
    expect(await detailAt(timesOf(7).opensAt)).toBe(
      "효력 전에 한 번만 올린 회차: 3, 5",
    );
    expect(await detailAt(timesOf(7).opensAt + 1)).toBe(
      "활동 기록에 효력 전 push가 없는 회차: 3, 5",
    );
  });

  it("일정 변경은 그 줄의 효력 회차까지 본다", async () => {
    const { ledger, schedule } = ledgerWith(ROUNDS, { 5: easier(11) });
    const statusAt = async (at: number) =>
      (await anchorNotices(ledger.records, schedule, source(at)).item()).status;
    expect(await statusAt(timesOf(11).opensAt)).toBe("pass");
    expect(await statusAt(timesOf(11).opensAt + 1)).toBe("warn");
  });

  it("활동 기록에 없는 회차는 효력이 생기기 전이면 확인하지 못했다고 적고, 생긴 때부터 주의다", async () => {
    const at = async (now: number) => {
      const { status, detail } = await anchorNotices(
        withOperations(10),
        GENESIS,
        { ...source(0), pushedAt: async () => null },
        now,
      ).item();
      return { status, detail };
    };
    const starts = timesOf(10).opensAt;
    expect(await at(starts - 1)).toEqual({
      status: "skip",
      detail: "한 번만 올렸으나 push 시각 확인 못 함: 5",
    });
    expect(await at(starts)).toEqual({
      status: "warn",
      detail: "활동 기록에 효력 전 push가 없는 회차: 5",
    });
  });

  it("장부 전체 검사도 검사하는 시각으로 효력이 생겼는지 가른다", async () => {
    // 11회차 기록에 15회차부터의 일정 줄을 실어, 검사하는 때(12회차 뒤)는 아직 효력 전이다
    const built = ledgerWith(ROUNDS, { 11: easier(15) });
    const repo = repoOf(built);
    repo.answer = (path) =>
      path.startsWith("/activity?ref=refs/heads/trial&per_page")
        ? Response.json([])
        : undefined;
    expect((await check(repo, built.ledger)).notice).toEqual({
      status: "skip",
      detail: "한 번만 올렸으나 push 시각 확인 못 함: 11",
    });
  });

  it("가까운 쪽은 그 브랜치에 오른 회차로만 견준다", async () => {
    // 120회차는 trial의 끝에 있고, 그 뒤의 회차는 main에 오른다
    const { ledger, schedule } = ledgerWith(250, { 120: live(124) });
    const untils: unknown[] = [];
    await anchorNotices(ledger.records, schedule, {
      anchorHistory: async () => [{ sha: "c1", date: 0 }],
      pushedAt: async (_, branch, until) => {
        untils.push([branch, until]);
        return 0;
      },
    }).item();
    expect(untils).toEqual([["trial", undefined]]);
  });

  it("활동 기록은 가까운 쪽 끝에서부터, 효력이 생긴 때까지만 읽는다", async () => {
    // 한 쪽이 100줄이라 250회차면 세 쪽이다
    const built = ledgerWith(250, { 8: easier(12), 245: easier(249) });
    const repo = new FakeAnchorRepo();
    repo.publish(built);
    const witness = githubWitness({
      repo: "ybbarng/stardraw-ledger",
      ledger: placeOf(1).split("/")[1] as string,
      rawFetch: repo.fetch,
    });
    const notices = anchorNotices(
      built.ledger.records,
      built.schedule,
      witness,
    );
    await notices.count();
    repo.asked.length = 0;
    expect((await notices.item()).detail).toBe(
      "효력 전에 한 번만 올린 회차: 8, 245",
    );
    expect(repo.asked).toEqual([
      "/activity?ref=refs/heads/trial&per_page=100",
      "/activity?ref=refs/heads/trial&direction=asc&per_page=100",
    ]);
    // 찾는 push가 없으면 효력이 생긴 때를 지난 쪽에서 그만 읽는다
    repo.asked.length = 0;
    const missing = { sha: "ab".repeat(20), date: 0 };
    const until = (round: number) => roundTimes(built.schedule, round).opensAt;
    expect(await witness.pushedAt(missing, "trial", until(12))).toBeNull();
    expect(repo.asked).toHaveLength(0);
    expect(await witness.pushedAt(missing, "trial", until(150))).toBeNull();
    expect(repo.asked).toHaveLength(1);
  });

  it("커밋 수는 최근 회차부터 한 번만 세고, push 시각은 그 뒤에 묻는다", async () => {
    const asked: string[] = [];
    const records = PLAIN.ledger.records.map((r) =>
      [2, 5, 8].includes(r.round)
        ? { ...r, scheduleChanges: [easier(r.round + 4)] }
        : r,
    );
    const notices = anchorNotices(records, GENESIS, {
      anchorHistory: async (branch, round) => {
        asked.push(`${branch} ${round}`);
        return round === 2 ? UNKNOWN : [{ sha: `c${round}`, date: 0 }];
      },
      pushedAt: async ({ sha }, branch) => {
        asked.push(`${branch} ${sha}`);
        return 0;
      },
    });
    await notices.count();
    expect(asked).toEqual(["trial 8", "trial 5", "trial 2"]);
    expect(await notices.item()).toMatchObject({
      status: "pass",
      detail: "효력 전에 한 번만 올린 회차: 5, 8 / 커밋 기록 확인 못 함: 2",
    });
    expect(asked.slice(3)).toEqual(["trial c8", "trial c5"]);
  });

  it("발급 수만 실린 회차는 다른 회차를 다 본 뒤 최근 셋만 보고, 보지 않은 회차 수를 적는다", async () => {
    const asked: string[] = [];
    const op = (kind: Operation["kind"], effectiveRound = 0) =>
      ({ kind, effectiveRound }) as Operation;
    const operations = new Map([
      [3, [op("qual-issued")]],
      [4, [op("qual-reissued")]],
      [5, [op("qual-issued"), op("qual-reissued")]],
      [6, [op("qual-issued")]],
      [7, [op("qual-issued"), op("affiliation-add", 11)]],
      [8, [op("qual-issued")]],
    ]);
    const records = PLAIN.ledger.records.map((r) => ({
      ...r,
      operations: operations.get(r.round) ?? [],
      // 일정 변경이 함께 실렸으면 발급 수만 실린 것이 아니다
      scheduleChanges: r.round === 3 ? [easier(7)] : [],
    }));
    const notices = anchorNotices(records, GENESIS, {
      anchorHistory: async (_, round) => {
        asked.push(`커밋 ${round}`);
        return [{ sha: `${round}`, date: 0 }];
      },
      pushedAt: async ({ sha }) => {
        asked.push(`push ${sha}`);
        return 0;
      },
    });
    await notices.count();
    expect(asked).toEqual(["커밋 7", "커밋 3"]);
    expect(await notices.item()).toMatchObject({
      status: "pass",
      detail:
        "효력 전에 한 번만 올린 회차: 3, 5, 6, 7, 8 / 발급 수만 실린 회차는 최근 3개만 봄(보지 않은 회차 1개)",
    });
    expect(asked.slice(2)).toEqual([
      ...["push 7", "push 3"],
      ...["커밋 8", "push 8", "커밋 6", "push 6", "커밋 5", "push 5"],
    ]);
  });

  it("커밋 수를 세느라 push 시각을 물을 마지막 한 번까지 쓰지 않는다", async () => {
    const repo = repoOf(CHANGED);
    const witness = githubWitness({
      repo: "ybbarng/stardraw-ledger",
      ledger: placeOf(1).split("/")[1] as string,
      rawFetch: repo.fetch,
      maxApiCalls: 2,
    });
    expect(await witness.anchorHistory("trial", 5)).toHaveLength(1);
    expect(await witness.anchorHistory("trial", 6)).toBe(UNKNOWN);
    expect(repo.asked).toHaveLength(1);
  });
});
