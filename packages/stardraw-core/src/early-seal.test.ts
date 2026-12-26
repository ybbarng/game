import { describe, expect, it } from "vitest";

import { earlySealPath } from "./anchor";
import { toHex } from "./bytes";
import { drandRoundForClose, drandTime } from "./drand";
import {
  type EarlySealCommit,
  earlySealDeadline,
  earlySealItems,
  FOCUS_API_CALLS,
  focusRounds,
  type GitHubWitness,
  githubWitness,
  type RewriteLog,
  requiresEarlySeal,
  UNKNOWN,
  type Unknown,
} from "./early-seal";
import { type PublicSealFile, voidRoundsItem } from "./public-ledger";
import type { RoundRecord } from "./record";
import { sealDigest } from "./round";
import { roundList } from "./round-list";
import { roundTimes, type Schedule } from "./schedule";
import { FakeTsa } from "./testing";
import { sealImprint, type TsaProof } from "./tsa";

/**
 * 정식 회차의 관측 전 사본(docs/36 11-51). 1~2회차는 시험, 3회차부터 정식인 장부
 */

const ENTRY = {
  length: 3600,
  closeMargin: 5,
  powTarget: 2 ** 31,
  registerPowTarget: 2 ** 31,
};
const SCHEDULE: Schedule = {
  epoch: 1793321700,
  entries: [
    { ...ENTRY, fromRound: 1, phase: "trial" },
    { ...ENTRY, fromRound: 3, phase: "live" },
  ],
};
const deadlineOf = (round: number) => earlySealDeadline(SCHEDULE, round);
const closesOf = (round: number) => roundTimes(SCHEDULE, round).closesAt;

/** 기록은 검사에 쓰는 칸만(회차·무효·입상자·봉인 값 칸) */
const record = (round: number, isVoid = false, winner = false): RoundRecord =>
  ({
    v: 1,
    round,
    prev: new Uint8Array(32),
    count: 0,
    merkleRoot: new Uint8Array(32).fill(round),
    registrationCount: 0,
    registrationRoot: new Uint8Array(32),
    rootLoggedAt: isVoid ? 0 : closesOf(round) + 10,
    void: isVoid,
    winners: {
      1: winner ? [new Uint8Array(32)] : [],
      2: [],
      3: [],
      4: [],
      5: [],
    },
  }) as unknown as RoundRecord;

const sealOf = (r: RoundRecord, log: unknown = { kind: "tsa", tokens: [] }) =>
  ({
    v: 1,
    round: r.round,
    digest: toHex(sealDigest(r)),
    loggedAt: r.rootLoggedAt,
    log,
  }) as PublicSealFile;
const text = (seal: PublicSealFile) => `${JSON.stringify(seal)}\n`;

/** 회차마다 사본·커밋·push 시각을 정해 두는 가짜 증인 */
class FakeWitness implements GitHubWitness {
  copies = new Map<number, string | null | Unknown>();
  commits = new Map<number, EarlySealCommit | null | Unknown>();
  pushes = new Map<string, number | null | Unknown>();
  rewritten: RewriteLog = { found: [], complete: true };
  where(round: number) {
    return `main/early-seals/${round}.json`;
  }
  async copy(round: number) {
    return this.copies.get(round) ?? null;
  }
  async commit(round: number) {
    return this.commits.get(round) ?? null;
  }
  async pushedAt(c: EarlySealCommit) {
    return this.pushes.get(c.sha) ?? null;
  }
  async rewrites() {
    return this.rewritten;
  }
  /** 회차를 제때 올린 것으로 */
  timely(r: RoundRecord, seal = sealOf(r), late = 0) {
    this.copies.set(r.round, text(seal));
    const sha = `c${r.round}`;
    this.commits.set(r.round, { sha, date: closesOf(r.round) + 3 + late });
    this.pushes.set(sha, closesOf(r.round) + 4 + late);
  }
}

const NOW = closesOf(10) + 7200;
const check = (
  records: RoundRecord[],
  witness: GitHubWitness,
  scope: "all" | "focus" = "all",
) =>
  earlySealItems(
    records,
    records.map((r) => sealOf(r)),
    SCHEDULE,
    { witness, scope, now: NOW },
  );

describe("기한과 대상", () => {
  it("정식 단계 회차만 사본이 있어야 하고, 기한은 drand 시각 60초 앞이다", () => {
    expect(requiresEarlySeal(SCHEDULE, 2)).toBe(false);
    expect(requiresEarlySeal(SCHEDULE, 3)).toBe(true);
    expect(deadlineOf(3)).toBe(drandTime(drandRoundForClose(closesOf(3))) - 60);
    // 단계가 없는 연습 장부는 대상이 아니다
    const practice: Schedule = {
      epoch: SCHEDULE.epoch,
      entries: [{ ...ENTRY, fromRound: 1 }],
    };
    expect(requiresEarlySeal(practice, 1)).toBe(false);
  });

  it("검증 페이지는 입상·무효·최근 3회 가운데 최근 12회차만 시각을 본다", () => {
    const live = Array.from({ length: 30 }, (_, i) =>
      record(i + 3, i === 2, i === 5),
    );
    expect([...focusRounds(live)]).toEqual([5, 8, 30, 31, 32]);
  });
});

describe("정식 유효 회차", () => {
  const rounds = [record(1), record(2), record(3), record(4)];

  it("사본이 제때 같은 내용으로 오르고 push 기록도 제때면 통과, 시험 회차는 보지 않는다", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord);
    w.timely(rounds[3] as RoundRecord);
    const [copy, activity] = await check(rounds, w);
    expect(copy).toMatchObject({ status: "pass" });
    expect(copy.detail).toContain("사본 2회차 · 커밋 시각 2회차 확인");
    expect(activity).toMatchObject({ status: "pass" });
    expect(activity.detail).toContain("push 시각 2회차 확인");
  });

  it("사본이 없거나 봉인 파일과 다르거나 커밋 시각이 늦으면 실패", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord, {
      ...sealOf(rounds[2] as RoundRecord),
      loggedAt: 1,
    });
    // 4회차: 사본 없음
    let [copy] = await check(rounds, w);
    expect(copy.status).toBe("fail");
    expect(copy.detail).toContain("3회: 관측 전 사본이 봉인 파일과 다릅니다.");
    expect(copy.detail).toContain("4회: 관측 전 사본이 없습니다.");

    const late = new FakeWitness();
    late.timely(rounds[2] as RoundRecord);
    late.timely(rounds[3] as RoundRecord, undefined, 600);
    [copy] = await check(rounds, late);
    expect(copy.status).toBe("fail");
    expect(copy.detail).toMatch(/^4회: 관측 전 사본 커밋 시각\(.+\)이 기한/);
  });

  it("활동 기록이 늦거나 그 커밋을 찾지 못하면 주의(서명이 없어 실패로 보지 않는다)", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord);
    w.timely(rounds[3] as RoundRecord);
    w.pushes.set("c3", deadlineOf(3) + 3600);
    w.pushes.set("c4", null);
    const [copy, activity] = await check(rounds, w);
    expect(copy.status).toBe("pass");
    expect(activity.status).toBe("warn");
    expect(activity.detail).toContain("3회: 활동 기록의 push 시각");
    expect(activity.detail).toContain(
      "4회: 활동 기록에서 사본 커밋을 찾지 못했습니다",
    );
  });

  it("push 시각을 묻기 바로 앞에 알린다", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord);
    const order: string[] = [];
    const { commit, pushedAt } = w;
    w.commit = async (round) => {
      order.push(`커밋 ${round}`);
      return commit.call(w, round);
    };
    w.pushedAt = async (c) => {
      order.push(`push ${c.sha}`);
      return pushedAt.call(w, c);
    };
    await earlySealItems(
      rounds,
      rounds.map((r) => sealOf(r)),
      SCHEDULE,
      {
        witness: w,
        scope: "all",
        now: NOW,
        beforePushes: async () => {
          order.push("바로 앞");
        },
      },
    );
    expect(order).toEqual(["커밋 3", "커밋 4", "바로 앞", "push c3"]);
  });

  it("main·trial의 강제 push·브랜치 삭제 기록이 있으면 실패이고, 나머지를 다 받지 못했으면 그것도 적는다", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord);
    w.timely(rounds[3] as RoundRecord);
    const found = [
      { ref: "refs/heads/trial", type: "force_push", after: "x", at: NOW },
    ];
    const seen = `trial: 강제 push ${new Date(NOW * 1000).toISOString().slice(0, 19)}Z`;
    w.rewritten = { found, complete: true };
    expect((await check(rounds, w))[1]).toMatchObject({
      status: "fail",
      detail: seen,
    });
    w.rewritten = { found, complete: false };
    expect((await check(rounds, w))[1]).toMatchObject({
      status: "fail",
      detail: `${seen} / 나머지 강제 push·브랜치 삭제 확인 못 함`,
    });
  });

  it("강제 push·브랜치 삭제 기록을 다 받지 못했으면 건너뜀이고, 늦은 push가 있으면 주의가 먼저다", async () => {
    const w = new FakeWitness();
    w.timely(rounds[2] as RoundRecord);
    w.timely(rounds[3] as RoundRecord);
    w.rewritten = { found: [], complete: false };
    expect((await check(rounds, w))[1]).toMatchObject({
      status: "skip",
      detail: "push 시각 2회차 확인 / 강제 push·브랜치 삭제 확인 못 함",
    });
    w.pushes.set("c4", deadlineOf(4) + 1);
    const [, late] = await check(rounds, w);
    expect(late.status).toBe("warn");
    expect(late.detail).toMatch(
      /^4회: 활동 기록의 push 시각.* \/ 강제 push·브랜치 삭제 확인 못 함$/,
    );
  });

  it("검증 페이지의 요청 상한 안에서, 활동 기록이 아무리 길어도 고른 회차의 커밋 시각과 강제 push 기록을 모두 확인한다", async () => {
    // 모두 입상 회차라 최근 12회차를 고른다. 최근 7회차의 push만 첫 쪽에 있고, 다음 쪽은 찾는 것 없이 이어진다
    const live = Array.from({ length: 20 }, (_, i) =>
      record(i + 3, false, true),
    );
    const picked = [...focusRounds(live)];
    const recent = picked.slice(-7).reverse();
    const seconds = (at: number) => new Date(at * 1000).toISOString();
    const asked: string[] = [];
    const api = "https://api.github.com/repos/ybbarng/stardraw-ledger";
    const witness = githubWitness({
      repo: "ybbarng/stardraw-ledger",
      ledger: "0123456789abcdef",
      maxApiCalls: FOCUS_API_CALLS,
      rawFetch: (async (input: string | URL | Request) => {
        const url = decodeURIComponent(String(input));
        const round = Number(/early-seals\/(\d+)\.json/.exec(url)?.[1] ?? 0);
        if (url.startsWith("https://raw."))
          return new Response(text(sealOf(record(round, false, true))));
        asked.push(url.replace(api, ""));
        if (url.includes("/commits?"))
          return Response.json([
            {
              sha: `c${round}`,
              commit: { committer: { date: seconds(closesOf(round) + 3) } },
            },
          ]);
        if (url.includes("activity_type=")) return Response.json([]);
        const rows = url.startsWith(api) ? recent : [];
        return new Response(
          JSON.stringify(
            rows.map((r) => ({
              ref: "refs/heads/main",
              activity_type: "push",
              after: `c${r}`,
              timestamp: seconds(closesOf(r) + 4),
            })),
          ),
          {
            headers: {
              link: `<https://api.github.com/repositories/1/activity?after=CUR>; rel="next"`,
            },
          },
        );
      }) as typeof fetch,
    });
    const [copy, activity] = await earlySealItems(
      live,
      live.map((r) => sealOf(r)),
      SCHEDULE,
      { witness, archive: witness, scope: "focus", now: closesOf(22) + 7200 },
    );
    expect(asked).toHaveLength(FOCUS_API_CALLS);
    expect(asked.filter((u) => u.startsWith("/commits?"))).toHaveLength(12);
    expect(copy.status).toBe("pass");
    expect(copy.detail).toContain("커밋 시각 12회차 확인");
    expect(activity).toMatchObject({
      status: "pass",
      detail: `push 시각 7회차 확인 / 강제 push·브랜치 삭제 없음 / push 시각 확인 못 함: ${roundList(picked.slice(0, 5))}`,
    });
  });

  it("받지 못한 것은 확인 못 함으로 적고 실패로 보지 않는다(방금 닫힌 회차의 사본도)", async () => {
    const w = new FakeWitness();
    w.copies.set(3, UNKNOWN);
    w.commits.set(3, UNKNOWN);
    w.rewritten = { found: [], complete: false };
    const fresh = [...rounds];
    const [copy, activity] = await earlySealItems(
      fresh,
      fresh.map((r) => sealOf(r)),
      SCHEDULE,
      // 4회차 drand 직후: raw 캐시 때문에 사본이 아직 안 보일 수 있다
      { witness: w, scope: "all", now: deadlineOf(4) + 120 },
    );
    // 하나도 보지 못했으면 통과가 아니다
    expect(copy.status).toBe("skip");
    expect(copy.detail).toContain("사본 확인 못 함: 3, 4");
    expect(copy.detail).toContain("커밋 시각 확인 못 함: 3, 4");
    expect(activity.status).toBe("skip");
  });

  it("일부만 봤으면 통과에 본 수를 적고, 사본이나 커밋 시각 한쪽을 하나도 못 봤으면 건너뜀이다", async () => {
    const some = new FakeWitness();
    some.timely(rounds[2] as RoundRecord);
    some.copies.set(4, UNKNOWN);
    some.commits.set(4, UNKNOWN);
    const [partly] = await check(rounds, some);
    expect(partly).toMatchObject({
      status: "pass",
      detail:
        "사본 1회차 · 커밋 시각 1회차 확인 / 사본 확인 못 함: 4 / 커밋 시각 확인 못 함: 4",
    });
    const noTime = new FakeWitness();
    noTime.timely(rounds[2] as RoundRecord);
    noTime.timely(rounds[3] as RoundRecord);
    noTime.commits.set(3, UNKNOWN);
    noTime.commits.set(4, UNKNOWN);
    const [copyOnly] = await check(rounds, noTime);
    expect(copyOnly).toMatchObject({
      status: "skip",
      detail: "사본 2회차 · 커밋 시각 0회차 확인 / 커밋 시각 확인 못 함: 3, 4",
    });
  });

  it("정식 회차가 모두 무효면 볼 사본은 없어 건너뛰고, 활동 기록은 강제 push·브랜치 삭제만 본다", async () => {
    const [copy, activity] = await check([record(3, true)], new FakeWitness());
    expect(activity).toMatchObject({
      status: "pass",
      detail:
        "정식 회차가 모두 무효라 볼 push 시각이 없습니다 / 강제 push·브랜치 삭제 없음",
    });
    expect(copy).toMatchObject({
      status: "skip",
      detail: "정식 회차가 모두 무효라 볼 사본이 없습니다",
    });
  });

  it("정식 회차가 없으면 건너뛴다", async () => {
    const [copy] = await check([record(1), record(2)], new FakeWitness());
    expect(copy.status).toBe("skip");
  });
});

describe("정식 무효 회차(무효 회차 항목)", () => {
  const voided = record(3, true);
  const tsa = new FakeTsa("tsa-a", () => closesOf(3) + 10);
  /** 3회차 봉인 값에 drand 전 토큰이 든 봉인 파일(서버가 받아 두었던 것) */
  const tokenSeal = (): PublicSealFile => {
    const genTime = closesOf(3) + 10;
    const digest = sealDigest(voided);
    return {
      round: 3,
      digest: toHex(digest),
      loggedAt: genTime,
      log: {
        kind: "tsa",
        tokens: [
          {
            tsa: "tsa-a",
            genTime,
            token: btoa(
              String.fromCharCode(...tsa.stamp(sealImprint(digest), genTime)),
            ),
          },
        ],
      } satisfies TsaProof,
    };
  };
  const run = (w: GitHubWitness, earlySeals?: PublicSealFile[]) =>
    voidRoundsItem([record(1), record(2), voided], [[], [], []], SCHEDULE, {
      witness: w,
      tsaAuthorities: [tsa.authority],
      ...(earlySeals ? { earlySeals: async () => earlySeals } : {}),
    });

  it("제때 올린 사본에 drand 전 토큰이 있는데 무효로 닫았으면 실패", async () => {
    const w = new FakeWitness();
    w.copies.set(3, text(tokenSeal()));
    w.commits.set(3, { sha: "c3", date: closesOf(3) + 20 });
    expect((await run(w)).status).toBe("fail");
  });

  it("사본이 기한보다 늦게 올랐으면 규칙대로 무효(실패 아님), 시각을 모르면 그렇게 적는다", async () => {
    const w = new FakeWitness();
    w.copies.set(3, text(tokenSeal()));
    w.commits.set(3, { sha: "c3", date: deadlineOf(3) + 1 });
    let item = await run(w);
    expect(item.status).toBe("warn");
    expect(item.detail).toContain(
      "관측 전 사본이 기한보다 늦게 올라 규칙대로 무효: 3",
    );
    w.commits.set(3, UNKNOWN);
    item = await run(w);
    expect(item.status).toBe("warn");
    expect(item.detail).toContain(
      "관측 전 사본이 있으나 올린 시각을 확인하지 못한 무효 회차: 3",
    );
  });

  it("지켜본 사람이 받아 둔 서버 봉인 파일에 토큰이 있으면 실패(정식 회차는 사본 확인 뒤에만 토큰을 공개한다)", async () => {
    expect((await run(new FakeWitness(), [tokenSeal()])).status).toBe("fail");
  });
});

describe("봉인 파일을 기록과 견준 결과(시험 2회차, 정식 3회차)", () => {
  const tsa = new FakeTsa("tsa-a", () => closesOf(2) + 10);
  const drandAt = (round: number) =>
    drandTime(drandRoundForClose(closesOf(round)));
  /** 검사가 믿지 않는 기관 */
  const stranger = new FakeTsa("tsa-x", () => closesOf(2) + 10);
  /** 틀림: 다른 회차의 봉인 값에 찍은 토큰, 남: 믿지 않는 기관이 찍고 이름만 맞게 적은 토큰, 깨짐: base64가 아닌 글 */
  type Token = "제때" | "늦음" | "마감 전" | "틀림" | "남" | "깨짐";
  /** 봉인 값과 토큰을 정한 봉인 파일. 봉인 값이 다른 파일은 목록이 다른 같은 회차의 것이다 */
  const fileOf = (
    round: number,
    same: boolean,
    token: "없음" | Token | Token[],
  ): PublicSealFile => {
    const digest = sealDigest({ ...record(round), count: same ? 0 : 1 });
    const tokens = token === "없음" ? [] : [token].flat();
    const timeOf = (t: Token) =>
      ({ 늦음: drandAt(round) + 1, "마감 전": closesOf(round) - 1 })[
        t as string
      ] ?? closesOf(round) + 10;
    return {
      round,
      digest: toHex(digest),
      loggedAt: Math.min(...tokens.map(timeOf)),
      log:
        token === "없음"
          ? null
          : {
              kind: "tsa",
              tokens: tokens.map((t) => {
                const stamped = t === "틀림" ? sealDigest(record(9)) : digest;
                const by = t === "남" ? stranger : tsa;
                const bytes = by.stamp(sealImprint(stamped), timeOf(t));
                return {
                  tsa: "tsa-a",
                  genTime: timeOf(t),
                  token:
                    t === "깨짐" ? "%" : btoa(String.fromCharCode(...bytes)),
                };
              }),
            },
    };
  };
  type Place = "앵커 사본" | "받아 둔 파일";
  const judge = async (
    round: number,
    place: Place,
    file: PublicSealFile,
    committed: EarlySealCommit | Unknown | null = {
      sha: "c",
      date: closesOf(round) + 20,
    },
    rootLoggedAt?: number,
  ) => {
    const w = new FakeWitness();
    const anchor = place === "앵커 사본";
    if (anchor && round === 3) {
      w.copies.set(3, text(file));
      w.commits.set(3, committed);
    }
    const records = [1, 2, 3].map((r) => ({
      ...record(r, r === round),
      ...(rootLoggedAt !== undefined && r === round ? { rootLoggedAt } : {}),
    }));
    const { status, detail } = await voidRoundsItem(
      records,
      [[], [], []],
      SCHEDULE,
      {
        witness: w,
        tsaAuthorities: [tsa.authority],
        ...(anchor && round === 2
          ? { anchorCopies: async () => [{ where: "trial/2.json", file }] }
          : {}),
        ...(anchor ? {} : { earlySeals: async () => [file] }),
      },
    );
    return [status, detail];
  };
  const head = (round: number) =>
    round === 3 ? "무효 1회: 3 · 정식 단계 1회: 3" : "무효 1회: 2";
  const whereOf = (round: number) =>
    round === 3 ? "main/early-seals/3.json" : "trial/2.json";

  describe.each([2, 3])("무효로 닫힌 %i회차", (round) => {
    it.each([
      [true, "제때", "fail", "had"],
      [true, "없음", "warn", "unstamped"],
      [true, [], "warn", "unstamped"],
      [true, "틀림", "warn", "misstamped"],
      [true, "남", "warn", "misstamped"],
      [true, "늦음", "warn", ""],
      [true, "마감 전", "warn", ""],
      [true, ["틀림", "제때"], "fail", "had"],
      [true, ["깨짐", "제때"], "fail", "had"],
      [true, ["마감 전", "제때"], "fail", "had"],
      [true, ["늦음", "제때"], "fail", "had"],
      [true, ["깨짐", "틀림", "늦음"], "warn", "garbled"],
      [false, "제때", "fail", "differs"],
      [false, "없음", "warn", "listed"],
      [false, "틀림", "warn", "listed"],
      [false, "남", "warn", "listed"],
      [false, "늦음", "warn", "listed"],
      [false, ["틀림", "제때"], "fail", "differs"],
      [false, ["마감 전", "제때"], "fail", "differs"],
    ] as [boolean, "없음" | Token | Token[], string, string][])(
      "앵커 사본, 봉인 값 같음 %s, 토큰 %s이면 %s",
      async (same, token, status, why) => {
        const detail = {
          had: `${round}회: 결과 결정 전에 봉인 증거(시각 인증)가 있었는데 무효로 닫혔습니다(앵커 저장소 ${whereOf(round)}). / ${head(round)}`,
          differs: `${round}회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 ${whereOf(round)}). / ${head(round)}`,
          listed: `${head(round)} / 관측 전 사본이 기록과 다른 무효 회차: ${round}`,
          unstamped: `${head(round)} / 관측 전 사본에 시각 인증이 없는 무효 회차: ${round}`,
          misstamped: `${head(round)} / 관측 전 사본의 시각 인증이 맞지 않는 무효 회차: ${round}`,
          garbled: `${head(round)} / 관측 전 사본의 모양이 맞지 않는 무효 회차: ${round} / 관측 전 사본의 시각 인증이 맞지 않는 무효 회차: ${round}`,
          "": head(round),
        }[why];
        expect(
          await judge(round, "앵커 사본", fileOf(round, same, token)),
        ).toEqual([status, detail]);
      },
    );

    it.each([
      [true, "제때", "fail", "had"],
      [true, "없음", "warn", ""],
      [true, "틀림", "warn", ""],
      [true, "남", "warn", ""],
      [true, "깨짐", "warn", "garbled"],
      [true, "늦음", "warn", ""],
      [true, ["틀림", "제때"], "fail", "had"],
      [true, ["깨짐", "제때"], "fail", "had"],
      [false, "제때", "warn", "listed"],
      [false, "없음", "warn", "listed"],
      [false, "틀림", "warn", "listed"],
      [false, "늦음", "warn", "listed"],
    ] as [boolean, "없음" | Token | Token[], string, string][])(
      "받아 둔 파일, 봉인 값 같음 %s, 토큰 %s이면 %s",
      async (same, token, status, why) => {
        const detail = {
          had: `${round}회: 결과 결정 전에 찍힌 맞는 시각 인증이 있는데 무효로 닫혔습니다. / ${head(round)}`,
          garbled: `${head(round)} / 받아 둔 봉인 파일의 모양이 맞지 않는 무효 회차: ${round}`,
          listed: `${head(round)} / 받아 둔 봉인 파일이 기록과 다른 무효 회차: ${round}`,
          "": head(round),
        }[why];
        expect(
          await judge(round, "받아 둔 파일", fileOf(round, same, token)),
        ).toEqual([status, detail]);
      },
    );

    const had = "무효로 닫혔습니다";
    it("적힌 봉인 값·회차·기관·시각을 바꾼 사본도 토큰이 기록의 봉인 값에 맞고 제때면 실패", async () => {
      const file = fileOf(round, true, "제때");
      const { tokens } = file.log as TsaProof;
      const relabeled = tokens.map((t) => ({ ...t, tsa: "x", genTime: 0 }));
      for (const changed of [
        { digest: fileOf(round, false, "없음").digest },
        { digest: "모름" },
        { digest: file.digest.toUpperCase() },
        { round: 9 },
        { log: { kind: "tsa", tokens: relabeled } },
      ]) {
        const copy = { ...file, ...changed } as PublicSealFile;
        for (const place of ["앵커 사본", "받아 둔 파일"] as const) {
          const [status, detail] = await judge(round, place, copy);
          expect(
            [status, detail?.includes(had)],
            JSON.stringify(changed),
          ).toEqual(["fail", true]);
        }
      }
    });

    it("적힌 회차나 봉인 값을 읽을 수 없고 제때 토큰도 없으면 모양이 맞지 않다고, 대문자 봉인 값은 같은 값으로 본다", async () => {
      const file = fileOf(round, true, "늦음");
      const garbled = `${head(round)} / 관측 전 사본의 모양이 맞지 않는 무효 회차: ${round}`;
      for (const [changed, detail] of [
        [{ round: 9 }, garbled],
        [{ digest: "모름" }, garbled],
        [{ log: { kind: "tsa", tokens: "없음" } }, garbled],
        [{ digest: file.digest.toUpperCase() }, head(round)],
      ] as const)
        expect(
          await judge(round, "앵커 사본", { ...file, ...changed }),
        ).toEqual(["warn", detail]);
    });

    it("기록에 마감 전 봉인 시각이 있으면 제때 토큰이 더 있어도 규칙대로 무효라 주의에 적는다", async () => {
      const early = closesOf(round) - 1;
      const both = fileOf(round, true, ["제때", "마감 전"]);
      for (const place of ["앵커 사본", "받아 둔 파일"] as const)
        expect(await judge(round, place, both, undefined, early)).toEqual([
          "warn",
          `${head(round)} / 제때 찍힌 시각 인증도 있는 무효 회차: ${round}`,
        ]);
      // 봉인 값이 다른 앵커 사본은 기록의 봉인 시각과 상관없이 실패다
      const other = fileOf(round, false, ["마감 전", "제때"]);
      const [status] = await judge(round, "앵커 사본", other, undefined, early);
      expect(status).toBe("fail");
      // 기록에 결과 뒤 봉인 시각이 있으면 제때 토큰이 증거다
      for (const place of ["앵커 사본", "받아 둔 파일"] as const) {
        const late = drandAt(round) + 1;
        const file = fileOf(round, true, ["늦음", "제때"]);
        const [found] = await judge(round, place, file, undefined, late);
        expect(found).toBe("fail");
      }
    });
  });

  it("무효 회차만 보고, 함께 있는 유효 회차의 다른 사본은 보지 않는다", async () => {
    const asked: number[] = [];
    const copyOf = (round: number) => {
      asked.push(round);
      return fileOf(round, false, "제때");
    };
    const { detail } = await voidRoundsItem(
      [record(1), record(2, true)],
      [[], []],
      SCHEDULE,
      {
        tsaAuthorities: [tsa.authority],
        anchorCopies: async (round) => [
          { where: `trial/${round}.json`, file: copyOf(round) },
        ],
        earlySeals: async (round) => [copyOf(round)],
      },
    );
    expect(asked).toEqual([2, 2]);
    expect(detail).toBe(
      "2회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 trial/2.json). / 무효 1회: 2",
    );
  });

  it("실패한 회차가 있어도 다른 무효 회차의 주의를 이어 적는다", async () => {
    const { status, detail } = await voidRoundsItem(
      [record(1, true), record(2, true)],
      [[], []],
      SCHEDULE,
      {
        tsaAuthorities: [tsa.authority],
        anchorCopies: async (round) => [
          {
            where: `trial/${round}.json`,
            file: fileOf(round, false, round === 1 ? "제때" : "없음"),
          },
        ],
      },
    );
    expect([status, detail]).toEqual([
      "fail",
      "1회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 trial/1.json). / 무효 2회: 1, 2 / 관측 전 사본이 기록과 다른 무효 회차: 2",
    ]);
  });

  it("main 사본에 토큰이 없어도 trial 사본의 제때 토큰을 본다", async () => {
    const { status, detail } = await voidRoundsItem(
      [record(1), record(2, true)],
      [[], []],
      SCHEDULE,
      {
        tsaAuthorities: [tsa.authority],
        anchorCopies: async () => [
          { where: "main/2.json", file: fileOf(2, true, "없음") },
          { where: "trial/2.json", file: fileOf(2, false, "제때") },
        ],
      },
    );
    expect(status).toBe("fail");
    expect(detail).toContain("(앵커 저장소 trial/2.json)");
  });

  it("유효로 닫힌 정식 회차는 사본의 토큰과 상관없이 봉인 파일과 다르면 실패", async () => {
    const kept = fileOf(3, true, "제때");
    const status = async (copy: PublicSealFile) => {
      const w = new FakeWitness();
      w.timely(record(3), copy);
      const [item] = await earlySealItems([record(3)], [kept], SCHEDULE, {
        witness: w,
        scope: "all",
        now: NOW,
      });
      return item.status;
    };
    expect(await status(kept)).toBe("pass");
    for (const token of ["제때", "없음", "틀림", "늦음"] as const)
      expect(await status(fileOf(3, false, token))).toBe("fail");
  });

  it("정식 회차의 다른 사본은 올린 시각이 늦었거나 확인하지 못했으면 실패가 아니라 둘 다 적는다", async () => {
    const file = fileOf(3, false, "제때");
    const differs = "관측 전 사본이 기록과 다른 무효 회차: 3";
    const late = { sha: "c", date: deadlineOf(3) + 1 };
    expect(await judge(3, "앵커 사본", file, late)).toEqual([
      "warn",
      `${head(3)} / 관측 전 사본이 기한보다 늦게 올라 규칙대로 무효: 3 / ${differs}`,
    ]);
    for (const unknown of [UNKNOWN, null])
      expect(await judge(3, "앵커 사본", file, unknown)).toEqual([
        "warn",
        `${head(3)} / 관측 전 사본이 있으나 올린 시각을 확인하지 못한 무효 회차: 3 / ${differs}`,
      ]);
    // 마감 전 토큰이 함께 있어도, 봉인 값이 같아도 늦게 올린 사본은 실패가 아니다
    expect(
      await judge(3, "앵커 사본", fileOf(3, true, ["마감 전", "제때"]), late),
    ).toEqual([
      "warn",
      `${head(3)} / 관측 전 사본이 기한보다 늦게 올라 규칙대로 무효: 3`,
    ]);
    // 커밋 시각을 묻지 않는 검사(증인 없음)
    const unwitnessed = await voidRoundsItem(
      [record(3, true)],
      [[]],
      SCHEDULE,
      {
        tsaAuthorities: [tsa.authority],
        anchorCopies: async () => [{ where: whereOf(3), file }],
      },
    );
    expect([unwitnessed.status, unwitnessed.detail]).toEqual([
      "warn",
      `${head(3)} / ${differs}`,
    ]);
  });
});

describe("GitHub 증인(githubWitness)", () => {
  const LEDGER = "0123456789abcdef";
  const REPO = "ybbarng/stardraw-ledger";
  const calls: string[] = [];
  const auth: (string | null)[] = [];
  const pages: Record<string, { body: unknown; link?: string }> = {
    "/activity?ref=refs/heads/main&per_page=100": {
      body: [
        {
          ref: "refs/heads/main",
          activity_type: "push",
          after: "a2",
          timestamp: "2026-11-03T10:00:00Z",
        },
      ],
      link: `<https://api.github.com/repositories/1/activity?after=CUR>; rel="next"`,
    },
    "https://api.github.com/repositories/1/activity?after=CUR": {
      body: [
        {
          ref: "refs/heads/main",
          activity_type: "push",
          after: "a1",
          timestamp: "2026-11-03T09:00:05Z",
        },
      ],
    },
    "/activity?activity_type=force_push&per_page=100": {
      body: [
        {
          ref: "refs/heads/other",
          activity_type: "force_push",
          after: "z",
          timestamp: "2026-11-01T00:00:00Z",
        },
        {
          ref: "refs/heads/main",
          activity_type: "force_push",
          after: "y",
          timestamp: "2026-11-02T00:00:00Z",
        },
      ],
    },
    "/activity?activity_type=branch_deletion&per_page=100": { body: [] },
  };
  const commitPath = `/commits?sha=refs/heads/main&path=${encodeURIComponent(earlySealPath(LEDGER, 7))}&per_page=100`;
  pages[commitPath] = {
    body: [
      { sha: "a1", commit: { committer: { date: "2026-11-03T09:00:03Z" } } },
    ],
  };
  const fetchFn = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push(url);
    auth.push(new Headers(init?.headers).get("authorization"));
    if (url.startsWith("https://raw.githubusercontent.com/"))
      return url.endsWith(`/refs/heads/main/${earlySealPath(LEDGER, 7)}`)
        ? new Response("사본")
        : new Response("404", { status: 404 });
    const key = url.replace(`https://api.github.com/repos/${REPO}`, "");
    const page = pages[key];
    if (!page) return new Response("[]");
    return new Response(JSON.stringify(page.body), {
      headers: page.link ? { link: page.link } : {},
    });
  }) as typeof fetch;

  it("사본 글·그 경로의 커밋·활동 기록의 push 시각(다음 쪽까지)·강제 push를 읽는다", async () => {
    const w = githubWitness({
      repo: REPO,
      ledger: LEDGER,
      rawFetch: fetchFn,
      token: "t",
    });
    expect(await w.copy(7)).toBe("사본");
    expect(w.where(7)).toBe(`main/${earlySealPath(LEDGER, 7)}`);
    expect(await w.copy(8)).toBeNull();
    const commit = await w.commit(7);
    expect(commit).toEqual({
      sha: "a1",
      date: Date.parse("2026-11-03T09:00:03Z") / 1000,
    });
    expect(await w.pushedAt(commit as EarlySealCommit)).toBe(
      Date.parse("2026-11-03T09:00:05Z") / 1000,
    );
    // 이미 받은 쪽에 없고 다음 쪽도 없으면 찾지 못함
    expect(await w.pushedAt({ sha: "none", date: 0 })).toBeNull();
    const before = calls.length;
    const log = {
      found: [
        {
          ref: "refs/heads/main",
          type: "force_push",
          after: "y",
          at: Date.parse("2026-11-02T00:00:00Z") / 1000,
        },
      ],
      complete: true,
    };
    expect(await w.rewrites()).toEqual(log);
    // 다시 불러도 더 묻지 않는다
    expect(await w.rewrites()).toEqual(log);
    expect(calls.length - before).toBe(2);
    // 토큰은 api.github.com에만, raw에는 보내지 않는다
    const apiAuth = calls.flatMap((u, i) =>
      u.startsWith("https://api.github.com") ? [auth[i]] : [],
    );
    expect(apiAuth.every((a) => a === "Bearer t")).toBe(true);
    const rawAuth = calls.flatMap((u, i) =>
      u.startsWith("https://raw.") ? [auth[i]] : [],
    );
    expect(rawAuth.every((a) => a === null)).toBe(true);
  });

  describe("main·trial의 강제 push·브랜치 삭제 기록", () => {
    const MAIN = "refs/heads/main";
    const TRIAL = "refs/heads/trial";
    const row = (ref: string, type: string, after: string) => ({
      ref,
      activity_type: type,
      after,
      timestamp: "2026-11-02T00:00:00Z",
    });
    const others = (type: string) =>
      Array.from({ length: 100 }, (_, i) =>
        row(`refs/heads/work-${i}`, type, `w${i}`),
      );
    const all = (type: string) =>
      `/activity?activity_type=${type}&per_page=100`;
    const branch = (ref: string, type: string) =>
      `/activity?ref=${ref}&activity_type=${type}&per_page=100`;
    /** 물음마다 줄 목록. `more`면 다음 쪽이 있다. 적지 않은 물음은 빈 목록 */
    const ask = async (
      replies: Record<string, { rows: unknown; more?: true } | "error">,
      maxApiCalls?: number,
    ) => {
      const asked: string[] = [];
      const w = githubWitness({
        repo: REPO,
        ledger: LEDGER,
        rawFetch: (async (input: string | URL | Request) => {
          const key = String(input).replace(
            `https://api.github.com/repos/${REPO}`,
            "",
          );
          asked.push(key);
          const reply = replies[key] ?? { rows: [] };
          if (reply === "error") return new Response("", { status: 502 });
          return new Response(JSON.stringify(reply.rows), {
            headers: reply.more
              ? { link: `<https://api.github.com/next>; rel="next"` }
              : {},
          });
        }) as typeof fetch,
        ...(maxApiCalls === undefined ? {} : { maxApiCalls }),
      });
      const { found, complete } = await w.rewrites();
      return {
        asked,
        got: found.map((a) => `${a.type} ${a.ref}`),
        complete,
      };
    };

    it("한 쪽에 다 담기면 종류마다 한 번만 묻는다", async () => {
      expect(
        await ask({
          [all("branch_deletion")]: {
            rows: [
              ...others("branch_deletion"),
              row(TRIAL, "branch_deletion", ""),
            ],
          },
        }),
      ).toEqual({
        asked: [all("force_push"), all("branch_deletion")],
        got: [`branch_deletion ${TRIAL}`],
        complete: true,
      });
    });

    it.each(["force_push", "branch_deletion"])(
      "%s 기록이 한 쪽을 넘으면 브랜치마다 따로 받는다",
      async (type) => {
        const first = { rows: others(type), more: true } as const;
        const { asked, got } = await ask({
          [all(type)]: first,
          [branch(TRIAL, type)]: { rows: [row(TRIAL, type, "t")] },
        });
        expect(got).toEqual([`${type} ${TRIAL}`]);
        expect(asked).toHaveLength(4);
        expect(asked).toContain(branch(MAIN, type));
        // 첫 쪽에 읽지 못한 줄이 있어도, 브랜치마다 다 받아 읽었으면 다 받은 것이다
        const garbled = { rows: [...others(type), {}], more: true } as const;
        for (const page of [first, garbled])
          expect(await ask({ [all(type)]: page })).toMatchObject({
            got: [],
            complete: true,
          });
      },
    );

    it("다 받지 못했거나 읽지 못한 줄이 있으면 다 받지 못한 것이고, 찾은 기록은 남긴다", async () => {
      const type = "force_push";
      const more = { rows: others(type), more: true } as const;
      const unread: Parameters<typeof ask>[0][] = [
        { [all(type)]: "error" as const },
        { [all("branch_deletion")]: "error" as const },
        { [all(type)]: more, [branch(MAIN, type)]: "error" as const },
        { [all(type)]: more, [branch(TRIAL, type)]: { rows: [], more: true } },
        { [all(type)]: { rows: { message: "?" } } },
        ...["timestamp", "ref", "activity_type"].map((key) => ({
          [all(type)]: { rows: [{ ...row(MAIN, type, "m"), [key]: null }] },
        })),
      ];
      for (const replies of unread)
        expect(await ask(replies)).toMatchObject({ got: [], complete: false });
      const seen = [row(MAIN, type, "m"), ...others(type)];
      const kept = { got: [`${type} ${MAIN}`], complete: false };
      // 첫 쪽에 이미 있던 기록은 거듭 적지 않는다
      expect(
        await ask({
          [all(type)]: { rows: seen, more: true },
          [branch(MAIN, type)]: { rows: seen.slice(0, 1) },
          [all("branch_deletion")]: "error",
        }),
      ).toMatchObject(kept);
      expect(
        await ask({ [all(type)]: { rows: seen, more: true } }, 1),
      ).toMatchObject(kept);
      // 같은 쪽에 읽지 못한 줄이 있어도 읽은 기록은 남는다
      expect(await ask({ [all(type)]: { rows: [{}, ...seen] } })).toMatchObject(
        kept,
      );
    });

    it("push 기록에 읽지 못한 줄이 있으면, 못 찾은 커밋을 기록에 없다고 하지 않는다", async () => {
      const witness = (rows: unknown[]) =>
        githubWitness({
          repo: REPO,
          ledger: LEDGER,
          rawFetch: (async () => Response.json(rows)) as typeof fetch,
        });
      const push = row(MAIN, "push", "a");
      const wanted = { sha: "b", date: 0 };
      expect(await witness([push]).pushedAt(wanted)).toBeNull();
      expect(await witness([push, {}]).pushedAt(wanted)).toBe(UNKNOWN);
    });
  });

  it("요청 상한이나 한도(403)에 걸리면 확인 못 함", async () => {
    const capped = githubWitness({
      repo: REPO,
      ledger: LEDGER,
      rawFetch: fetchFn,
      maxApiCalls: 0,
    });
    expect(await capped.commit(7)).toBe(UNKNOWN);
    expect(await capped.rewrites()).toEqual({ found: [], complete: false });
    let asked = 0;
    const limited = githubWitness({
      repo: REPO,
      ledger: LEDGER,
      rawFetch: (async () => {
        asked++;
        return new Response("rate limit", { status: 403 });
      }) as unknown as typeof fetch,
    });
    expect(await limited.commit(7)).toBe(UNKNOWN);
    expect(await limited.commit(8)).toBe(UNKNOWN);
    expect(asked).toBe(1); // 한도에 걸린 뒤로는 묻지 않는다
  });
});
