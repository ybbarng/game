import { describe, expect, it } from "vitest";

import { genesisAnchorFile } from "./anchor";
import { type AnchorHistory, anchorPastItem } from "./anchor-past";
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
import { checkPublicLedger, type PublicLedger } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundTimes } from "./schedule";
import { UNKNOWN } from "./seal-copy";

/** 지난 시점의 앵커 목록과 지금 목록 견주기(docs/36 11-88) */

const DAY = 86400;
/** 회차마다 20분이라 72회차가 하루다 */
const ROUNDS = 150;
const HONEST = ledgerWith(ROUNDS);
const closesOf = (round: number) => roundTimes(GENESIS, round).closesAt;
const NOW = closesOf(ROUNDS) + 600;

const repoOf = (built = HONEST) => {
  const repo = new FakeAnchorRepo();
  repo.now = NOW;
  repo.push("main", GENESIS.epoch - 100, {
    "genesis.txt": genesisAnchorFile(GENESIS),
  });
  repo.publish(built);
  return repo;
};

const check = async (
  repo: FakeAnchorRepo,
  ledger: PublicLedger = HONEST.ledger,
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
  return {
    items,
    problems,
    item: (id: string) => {
      const { status, detail } = items.find((i) => i.id === id) ?? {};
      return { status, detail };
    },
  };
};

/** 활동 기록에서 하루 앞의 첫 push는 79회차, 한 달 앞은 장부의 첫 push다 */
const DAY_LIST = `trial ${new Date((closesOf(79) + 310) * 1000).toISOString().slice(0, 19)}Z 목록`;
const MONTH_LIST = `trial ${new Date((closesOf(1) + 310) * 1000).toISOString().slice(0, 19)}Z 목록`;

describe("앵커의 끝 회차와 장부의 끝 회차", () => {
  it.each([3, 4])(
    "앵커에 이 장부보다 뒤의 회차가 %i개 있다: 셋을 넘을 때만 주의다",
    async (more) => {
      const short = ledgerWith(ROUNDS - more).ledger;
      const { item, problems } = await check(repoOf(), short);
      expect(problems).toEqual([]);
      expect(item("anchor")).toEqual(
        more > 3
          ? {
              status: "warn",
              detail:
                "146개 가운데 146개 확인 / 앵커에는 있는데 이 장부에 없음: 147회차, 148회차, 149회차, 150회차",
            }
          : {
              status: "pass",
              detail:
                "147개 가운데 147개 확인 / 앵커에는 있는데 이 장부에 없음: 148회차, 149회차, 150회차",
            },
      );
    },
  );

  it("다음 회차가 정식 단계면 main의 목록도 한 번 본다", async () => {
    // 90회차에 실린 일정 변경으로 100회차부터 정식 단계다
    const repo = repoOf(ledgerWith(ROUNDS, { 90: live(100) }));
    const { item } = await check(
      repo,
      ledgerWith(99, { 90: live(100) }).ledger,
    );
    expect(item("anchor")).toEqual({
      status: "warn",
      detail:
        "99개 가운데 99개 확인 / 앵커에는 있는데 이 장부에 없음: 100회차, 101회차, 102회차, 103회차, 104회차 외 46개",
    });
    expect(
      repo.asked.filter((u) => u.startsWith("/git/trees/refs/heads/main:")),
    ).toHaveLength(1);
  });

  it("한 브랜치의 목록을 받지 못해도 받은 목록에서 본 회차는 적는다", async () => {
    const repo = repoOf(ledgerWith(ROUNDS, { 90: live(100) }));
    repo.answer = (path) =>
      path.startsWith("/git/trees/refs/heads/trial:")
        ? new Response("", { status: 500 })
        : undefined;
    const { item } = await check(
      repo,
      ledgerWith(ROUNDS - 4, { 90: live(100) }).ledger,
    );
    expect(item("anchor")).toEqual({
      status: "warn",
      detail:
        "146개 가운데 146개 확인 / 앵커에는 있는데 이 장부에 없음: 147회차, 148회차, 149회차, 150회차 / 뒤 회차가 더 있는지 확인 못 함",
    });
  });

  it("닫힌 회차가 없는 장부도 앵커에 올라간 회차를 본다", async () => {
    const { item } = await check(repoOf(ledgerWith(4)), ledgerWith(0).ledger);
    expect(item("anchor")).toEqual({
      status: "warn",
      detail:
        "닫힌 회차가 없습니다 / 앵커에는 있는데 이 장부에 없음: 1회차, 2회차, 3회차, 4회차",
    });
  });
});

describe("지난 시점의 앵커 목록", () => {
  it("그때 있던 회차가 모두 지금도 같으면 통과한다. 터미널은 하루 전과 한 달 전을 본다", async () => {
    const { item, problems } = await check(repoOf());
    expect(problems).toEqual([]);
    expect(item("anchor")).toEqual({ status: "pass", detail: undefined });
    expect(item("anchor-past")).toEqual({
      status: "pass",
      detail: `${DAY_LIST}의 79회차가 지금과 같음 / ${MONTH_LIST}의 1회차가 지금과 같음`,
    });
  });

  it("검증 페이지는 한 달 전만 본다", async () => {
    const repo = repoOf();
    const { item } = await check(repo, HONEST.ledger, "focus");
    expect(item("anchor-past")).toEqual({
      status: "pass",
      detail: `${MONTH_LIST}의 1회차가 지금과 같음`,
    });
    expect(repo.asked.filter((u) => u.includes("time_period"))).toEqual([
      "/activity?ref=refs/heads/trial&direction=asc&time_period=month&per_page=1",
    ]);
  });

  it("지난 목록에 있던 회차의 기록이 지금 다르면 실패한다", async () => {
    // 61회차부터 기록이 다른 장부와 그 앵커
    const other = ledgerWith(ROUNDS, { 61: easier(65) });
    const texts = anchorsOf(other.ledger);
    const repo = repoOf();
    repo.push(
      "trial",
      NOW - 60,
      Object.fromEntries(
        [...texts].flatMap(([round, text]) =>
          round >= 61 ? [[placeOf(round), text]] : [],
        ),
      ),
    );
    const { item, items, problems } = await check(repo, other.ledger);
    expect(problems).toEqual([]);
    expect(item("anchor")).toEqual({ status: "pass", detail: undefined });
    // 61회차는 일정 변경이 실린 회차라 그 앵커를 고친 것도 따로 실패다
    expect(items.filter((i) => i.status === "fail").map((i) => i.id)).toEqual([
      "anchor-past",
      "anchor-notice",
    ]);
    expect(item("anchor-past").detail).toMatch(
      new RegExp(
        `^${DAY_LIST}\\(커밋 [0-9a-f]{12}\\)과 견줘 지금 기록이 다른 회차: 61, 62, 63, 64, 65 외 14개 / ${DAY_LIST}의 60회차가 지금과 같음 / ${MONTH_LIST}의 1회차가 지금과 같음$`,
      ),
    );
  });

  it("지난 목록에 있던 회차가 지금 없으면 실패한다", async () => {
    const repo = repoOf();
    repo.push("trial", NOW - 60, { [placeOf(3)]: null });
    const { item } = await check(repo);
    expect(item("anchor-past").status).toBe("fail");
    expect(item("anchor-past").detail).toContain(
      "견줘 지금 기록이 없는 회차: 3 /",
    );
  });

  it("정식 단계에서는 main과 trial을 모두 본다", async () => {
    const built = ledgerWith(ROUNDS, { 90: live(100) });
    const repo = repoOf(built);
    const all = await check(repo, built.ledger);
    expect(all.item("anchor-past").status).toBe("pass");
    expect(all.item("anchor-past").detail?.match(/(main|trial) 2/g)).toEqual([
      "main 2",
      "main 2",
      "trial 2",
      "trial 2",
    ]);
    // 하루 앞의 main 첫 push는 100회차 앵커, 한 달 앞은 회차가 없던 처음 커밋이다
    expect(all.item("anchor-past").detail).toContain(
      "목록에는 기록이 없음 / trial",
    );
  });

  it("검증 페이지는 main의 지난 목록이 비어 있으면(정식 단계의 첫 한 달) trial도 본다", async () => {
    const built = ledgerWith(ROUNDS, { 144: live(148) });
    const { item } = await check(repoOf(built), built.ledger, "focus");
    expect(item("anchor-past")).toEqual({
      status: "pass",
      detail: `main ${new Date((GENESIS.epoch - 100) * 1000).toISOString().slice(0, 19)}Z 목록에는 기록이 없음 / ${MONTH_LIST}의 1회차가 지금과 같음`,
    });
  });

  it("검증 페이지는 정식 회차를 볼 몫이 모자라면 trial을 묻지 않고 확인하지 못했다고 적는다", async () => {
    // 정식 회차를 열둘 고르는 장부
    const built = ledgerWith(ROUNDS, { 90: live(100) });
    const repo = repoOf(built);
    const { item } = await check(repo, built.ledger, "focus");
    expect(item("anchor-past").status).toBe("skip");
    expect(item("anchor-past").detail).toMatch(
      /^main .* 목록에는 기록이 없음 \/ 지난 목록 확인 못 함: trial 브랜치의 한 달 전$/,
    );
    expect(
      repo.asked.some((u) => u.includes("heads/trial&direction=asc&time")),
    ).toBe(false);
  });

  it("검증 페이지는 main에서 견준 회차가 있으면 trial을 묻지 않는다", async () => {
    const { ledger, schedule } = ledgerWith(12, { 1: live(5) });
    const files = new Map([["000005.txt", "a5"]]);
    const asked: string[] = [];
    const item = await anchorPastItem(ledger.records, schedule, {
      scope: "focus",
      history: {
        anchors: async () => files,
        anchorsSince: async (branch) => {
          asked.push(branch);
          return { sha: "ab".repeat(20), at: NOW, files };
        },
      },
    });
    expect(item.status).toBe("pass");
    expect(asked).toEqual(["main"]);
  });

  it("그 기간에 push가 없으면 바뀌지 않았다고 적고, 모두 그러면 건너뜀이다", async () => {
    const repo = repoOf();
    repo.now = NOW + 40 * DAY;
    const { item } = await check(repo);
    expect(item("anchor-past")).toEqual({
      status: "skip",
      detail:
        "trial 브랜치는 하루 동안 바뀌지 않음 / trial 브랜치는 한 달 동안 바뀌지 않음",
    });
  });

  const row = (after: unknown, timestamp: unknown = "2026-11-01T00:00:00Z") =>
    Response.json([
      { ref: "refs/heads/trial", activity_type: "push", after, timestamp },
    ]);
  it.each<[string, (path: string) => Response | undefined]>([
    [
      "활동 기록 500",
      (p) =>
        p.includes("time_period=day")
          ? new Response("", { status: 500 })
          : undefined,
    ],
    [
      "활동 기록의 깨진 JSON",
      (p) => (p.includes("time_period=day") ? new Response("{") : undefined),
    ],
    [
      "시각이 없는 줄",
      (p) =>
        p.includes("time_period=day") ? row("ab".repeat(20), null) : undefined,
    ],
    [
      "커밋이 없는 줄(브랜치 삭제)",
      (p) => (p.includes("time_period=day") ? row("0".repeat(40)) : undefined),
    ],
    [
      "다른 브랜치의 줄",
      (p) =>
        p.includes("time_period=day")
          ? Response.json([
              {
                ref: "refs/heads/main",
                activity_type: "push",
                // 79회차를 올린 커밋이라 목록까지 받으면 통과한다
                after: "000000000080".padEnd(40, "c"),
                timestamp: "2026-11-01T00:00:00Z",
              },
            ])
          : undefined,
    ],
    [
      "sha가 아닌 글",
      (p) => (p.includes("time_period=day") ? row("trial") : undefined),
    ],
    [
      "잘린 지난 목록",
      (p) =>
        // 79회차를 올린 커밋(처음 커밋 하나가 앞에 있다)
        p.startsWith("/git/trees/000000000080")
          ? Response.json({ truncated: true, tree: [] })
          : undefined,
    ],
  ])(
    "%s: 다른 시점이 같아도 통과로 적지 않고 확인하지 못했다고 적는다",
    async (_, answer) => {
      const repo = repoOf();
      repo.answer = answer;
      const { item } = await check(repo);
      expect(item("anchor-past")).toEqual({
        status: "skip",
        detail: `${MONTH_LIST}의 1회차가 지금과 같음 / 지난 목록 확인 못 함: trial 브랜치의 하루 전`,
      });
    },
  );

  it("지금 목록을 받지 못하면 지난 목록을 묻지 않고 확인하지 못했다고 적는다", async () => {
    const repo = repoOf();
    repo.answer = (p) =>
      p.startsWith("/git/trees/refs/heads/trial:")
        ? new Response("", { status: 500 })
        : undefined;
    const { item } = await check(repo);
    expect(item("anchor")).toEqual({
      status: "pass",
      detail: "150개 가운데 150개 확인 / 뒤 회차가 더 있는지 확인 못 함",
    });
    expect(item("anchor-past")).toEqual({
      status: "skip",
      detail:
        "지난 목록 확인 못 함: trial 브랜치의 하루 전, trial 브랜치의 한 달 전",
    });
    expect(repo.asked.some((u) => u.includes("time_period"))).toBe(false);
  });

  it("회차 파일이 아닌 것은 견주지 않고, 닫힌 회차가 없으면 건너뜀이다", async () => {
    const files = new Map([
      ["000001.txt", "a1"],
      ["README.md", "b1"],
    ]);
    const history: AnchorHistory = {
      anchors: async () => new Map([["000001.txt", "a1"]]),
      anchorsSince: async () => ({ sha: "ab".repeat(20), at: NOW, files }),
    };
    const [first] = HONEST.ledger.records;
    const itemOf = (records: readonly RoundRecord[]) =>
      anchorPastItem(records, GENESIS, { history, scope: "focus" });
    expect(await itemOf([first as RoundRecord])).toMatchObject({
      status: "pass",
    });
    expect(await itemOf([])).toMatchObject({
      status: "skip",
      detail: "닫힌 회차가 없습니다",
    });
  });

  it("뒤에 꼭 물을 14번의 몫이 모자라면 묻지 않는다", async () => {
    const repo = repoOf();
    const witnessWith = (maxApiCalls: number) =>
      githubWitness({
        repo: "ybbarng/stardraw-ledger",
        ledger: placeOf(1).split("/")[1] as string,
        rawFetch: repo.fetch,
        maxApiCalls,
      });
    expect(await witnessWith(15).anchorsSince("trial", "month", 14)).toBe(
      UNKNOWN,
    );
    expect(repo.asked).toEqual([]);
    expect(
      await witnessWith(16).anchorsSince("trial", "month", 14),
    ).toMatchObject({
      at: closesOf(1) + 310,
    });
    expect(repo.asked).toHaveLength(2);
  });
});
