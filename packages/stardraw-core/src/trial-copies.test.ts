import { describe, expect, it } from "vitest";

import { anchorPath, earlySealPath, ledgerId } from "./anchor";
import { toHex } from "./bytes";
import { drandRoundForClose } from "./drand";
import {
  earlySealDeadline,
  earlySealItems,
  FOCUS_API_CALLS,
  type GitHubWitness,
  githubWitness,
  RAW_GRACE,
} from "./early-seal";
import { OP_VERSION, type Operation } from "./operations";
import {
  checkPublicLedger,
  type PublicLedger,
  type PublicSealFile,
  voidRoundsItem,
} from "./public-ledger";
import { emptyWinners, type RoundRecord } from "./record";
import { sealDigest } from "./round";
import { roundTimes, type Schedule } from "./schedule";
import {
  type CopyArchive,
  type CopyBranch,
  gitBlobHash,
  HISTORY_PAGE,
  UNKNOWN,
} from "./seal-copy";
import { FakeTsa } from "./testing";
import { trialCopiesItem } from "./trial-copies";
import { sealImprint, type TsaProof } from "./tsa";

/** 고치거나 지운 관측 전 사본(docs/36 11-84). 1~4회차는 시험, 5회차부터 정식인 장부 */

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
    { ...ENTRY, fromRound: 5, phase: "live" },
  ],
};
const closesOf = (round: number) => roundTimes(SCHEDULE, round).closesAt;
const deadlineOf = (round: number) => earlySealDeadline(SCHEDULE, round);
const NOW = closesOf(20);
/** 운영 장부의 처음 일정표 */
const OPERATING: Schedule = {
  epoch: 1793327700,
  entries: [
    {
      fromRound: 1,
      length: 1200,
      closeMargin: 5,
      powTarget: 143165576,
      registerPowTarget: 7158278,
      phase: "trial",
    },
  ],
};
const tsa = new FakeTsa("tsa-a", () => 0);

/** 기록은 검사에 쓰는 칸만. `list`가 다르면 예측서 목록이 다른 같은 회차다 */
const record = (round: number, isVoid = false, list = round): RoundRecord =>
  ({
    v: 1,
    round,
    prev: new Uint8Array(32),
    count: 0,
    merkleRoot: new Uint8Array(32).fill(list),
    registrationCount: 0,
    registrationRoot: new Uint8Array(32),
    rootLoggedAt: isVoid ? 0 : closesOf(round) + 10,
    void: isVoid,
    drandRound: drandRoundForClose(closesOf(round)),
    drandSignature: new Uint8Array(isVoid ? 0 : 48),
    numbers: isVoid ? [] : [1, 2, 3, 4, 5, 6],
    bonus: isVoid ? 0 : 7,
    winners: emptyWinners(),
    scheduleChanges: [],
    nicknames: [],
  }) satisfies RoundRecord;

/** 마감 `after`초 뒤에 시각 인증을 받은 봉인 파일. null이면 토큰이 없다 */
const sealOf = (r: RoundRecord, after: number | null = 10): PublicSealFile => {
  const digest = sealDigest(r);
  const at = closesOf(r.round) + (after ?? 0);
  const log: TsaProof = {
    kind: "tsa",
    tokens: [
      {
        tsa: "tsa-a",
        genTime: at,
        token: btoa(String.fromCharCode(...tsa.stamp(sealImprint(digest), at))),
      },
    ],
  };
  return {
    v: 1,
    round: r.round,
    digest: toHex(digest),
    loggedAt: after === null ? 0 : at,
    log: after === null ? null : log,
  } as PublicSealFile;
};
const textOf = (seal: PublicSealFile) => `${JSON.stringify(seal)}\n`;
/** 예측서 목록이 다른 같은 회차의 봉인 파일 */
const otherList = (round: number, after: number | null = 10) =>
  textOf(sealOf(record(round, false, 99), after));

interface Version {
  sha: string;
  date: number;
  /** null이면 지운 커밋 */
  text: string | null;
}

/** 회차마다 사본의 옛 글을 차례로 쌓아 두는 가짜 저장소. 부른 차례를 남긴다 */
class FakeArchive implements CopyArchive {
  readonly past = new Map<string, Version[]>();
  readonly asked: string[] = [];
  listed = true;
  /** 커밋 기록·글을 받지 못하는 자리 */
  readonly blocked = new Set<string>();
  /** 목록보다 옛 글을 주는 자리(raw 캐시) */
  readonly stale = new Map<string, string>();

  put(
    branch: CopyBranch,
    round: number,
    texts: (string | null)[],
    /** 첫 커밋 시각(그 뒤는 1초씩) 또는 커밋마다의 시각 */
    date: number | number[] = closesOf(round) + 20,
  ) {
    const dates = Array.isArray(date) ? date : texts.map((_, i) => date + i);
    this.past.set(
      `${branch}/${round}`,
      texts
        .map((text, i) => ({
          sha: `${round}-${i}`,
          date: dates[i] as number,
          text,
        }))
        .reverse(),
    );
  }
  async list(branch: CopyBranch) {
    this.asked.push(`list ${branch}`);
    if (!this.listed) return UNKNOWN;
    const found = new Map<number, string>();
    for (const [key, [now]] of this.past)
      if (key.startsWith(`${branch}/`) && now?.text)
        found.set(
          Number(key.slice(branch.length + 1)),
          await gitBlobHash(now.text),
        );
    return found;
  }
  async history(branch: CopyBranch, round: number) {
    this.asked.push(`history ${branch}/${round}`);
    if (this.blocked.has(`history ${round}`)) return UNKNOWN;
    return this.past.get(`${branch}/${round}`) ?? [];
  }
  async read(ref: string, round: number) {
    this.asked.push(`read ${ref}/${round}`);
    if (this.blocked.has(`read ${ref}`)) return UNKNOWN;
    const versions =
      this.past.get(`${ref}/${round}`) ??
      [...this.past.values()].flat().filter((v) => v.sha === ref);
    const text = this.stale.get(`${ref}/${round}`) ?? versions[0]?.text;
    return text ? { text, blob: await gitBlobHash(text) } : null;
  }
  at(ref: string, round: number) {
    return `${ref}/early-seals/${round}.json`;
  }
}

/** 1~4회차의 사본이 모두 봉인 파일과 같은 저장소 */
const honest = (seals: PublicSealFile[]) => {
  const archive = new FakeArchive();
  for (const seal of seals) archive.put("trial", seal.round, [textOf(seal)]);
  return archive;
};
const RECORDS = [1, 2, 3, 4].map((r) => record(r));
const SEALS = RECORDS.map((r) => sealOf(r));
const own = (round: number) => textOf(SEALS[round - 1] as PublicSealFile);

const checkTrial = (
  archive: CopyArchive,
  { records = RECORDS, seals = SEALS, now = NOW } = {},
) =>
  trialCopiesItem(records, seals, SCHEDULE, SCHEDULE, {
    archive,
    now,
    tsaAuthorities: [tsa.authority],
  });

describe("시험 유효 회차의 사본", () => {
  it("모두 봉인 파일과 같으면 목록 하나만 받고 통과한다", async () => {
    const archive = honest(SEALS);
    expect(await checkTrial(archive)).toMatchObject({
      status: "pass",
      detail: "지금 사본 4회차가 봉인 파일과 같음",
    });
    expect(archive.asked).toEqual(["list trial"]);
  });

  const where = (ref: string) => `앵커 저장소 ${ref}/early-seals/2.json`;
  const failed = (ref: string) =>
    `2회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(${where(ref)}). / 지금 사본 3회차가 봉인 파일과 같음`;
  const LATE = 3600;
  it.each<[string, (string | null)[], string, string]>([
    [
      "봉인 값이 다르고 제때 토큰이 있음",
      [otherList(2)],
      "fail",
      failed("trial"),
    ],
    [
      "봉인 값이 다르고 토큰이 늦음",
      [otherList(2, LATE)],
      "warn",
      "봉인 값이 기록과 다른 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "봉인 값이 다르고 토큰이 없음",
      [otherList(2, null)],
      "warn",
      "봉인 값이 기록과 다른 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "봉인 값은 같고 봉인 시각만 다름",
      [textOf(sealOf(record(2), 12))],
      "warn",
      "봉인 시각이나 시각 인증이 봉인 파일과 다른 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "읽을 수 없는 글",
      ["{"],
      "warn",
      "모양이 맞지 않는 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "바꿔 넣은 다른 봉인 값: 지금 글",
      [own(2), otherList(2)],
      "fail",
      "2회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 trial/early-seals/2.json). / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "제때 토큰이 있던 다른 글을 토큰 없는 글로 고침",
      [otherList(2), textOf(sealOf(record(2), 12))],
      "fail",
      failed("2-0"),
    ],
    [
      "제때 토큰이 있던 다른 글을 지움",
      [otherList(2), null],
      "fail",
      failed("2-0"),
    ],
    [
      "같은 글을 지움",
      [own(2), null],
      "warn",
      "지운 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    ],
    [
      "사본이 처음부터 없음",
      [],
      "pass",
      "지금 사본 3회차가 봉인 파일과 같음 / 사본 없음: 2",
    ],
  ])("%s", async (_name, texts, status, detail) => {
    const archive = honest(SEALS);
    archive.put("trial", 2, texts);
    expect(await checkTrial(archive)).toMatchObject({ status, detail });
  });

  it("고친 회차는 다른 사본과 함께 고친 기록도 적는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, [own(2), otherList(2, null)]);
    expect((await checkTrial(archive)).detail).toBe(
      "봉인 값이 기록과 다른 사본: 2 / 고친 기록이 있는 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    );
  });

  it("목록을 받지 못했거나 본 사본이 하나도 없으면 통과가 아니라 건너뜀이다", async () => {
    const archive = honest(SEALS);
    archive.listed = false;
    expect(await checkTrial(archive)).toMatchObject({
      status: "skip",
      detail: "앵커 저장소에서 사본 목록을 받지 못했습니다",
    });
    expect(await checkTrial(new FakeArchive())).toMatchObject({
      status: "skip",
      detail: "지금 사본 0회차가 봉인 파일과 같음 / 사본 없음: 1, 2, 3, 4",
    });
  });

  it("받은 글이 목록의 해시와 다르면(캐시) 견주지 않고, 기록을 받지 못한 회차도 적는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, [textOf(sealOf(record(2), 12))]);
    archive.stale.set("trial/2", otherList(2));
    archive.blocked.add("history 2");
    expect(await checkTrial(archive)).toMatchObject({
      status: "warn",
      detail:
        "봉인 파일과 다르지만 글을 받지 못한 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음 / 고치거나 지웠는지 확인 못 함: 2",
    });
  });

  it("사본이 없는데 커밋 기록도 받지 못한 회차가 있으면 건너뜀이고, 주의나 실패가 있으면 그것이 먼저다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, []);
    archive.blocked.add("history 2");
    expect(await checkTrial(archive)).toMatchObject({
      status: "skip",
      detail:
        "지금 사본 3회차가 봉인 파일과 같음 / 사본 없음: 2 / 고치거나 지웠는지 확인 못 함: 2",
    });
    archive.put("trial", 3, [otherList(3, null)]);
    expect((await checkTrial(archive)).status).toBe("warn");
    archive.put("trial", 3, [otherList(3)]);
    expect((await checkTrial(archive)).status).toBe("fail");
  });

  it("글은 같고 바이트만 다른 사본은 커밋 기록에 남은 옛 글까지 본다", async () => {
    const spaced = `${JSON.stringify(SEALS[1], null, 2)}\n`;
    const archive = honest(SEALS);
    archive.put("trial", 2, [spaced]);
    expect(await checkTrial(archive)).toMatchObject({
      status: "pass",
      detail: "지금 사본 4회차가 봉인 파일과 같음",
    });
    archive.put("trial", 2, [otherList(2), spaced]);
    expect(await checkTrial(archive)).toMatchObject({
      status: "fail",
      detail: `2회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(${where("2-0")}). / 지금 사본 4회차가 봉인 파일과 같음`,
    });
  });

  it("아직 오르지 않았을 수 있는 최근 회차는 없다고 세지 않는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 4, []);
    const due = deadlineOf(4) + 60 + RAW_GRACE;
    expect((await checkTrial(archive, { now: due - 1 })).detail).toBe(
      "지금 사본 3회차가 봉인 파일과 같음 / 아직 오르지 않았을 수 있음: 4",
    );
    expect(archive.asked).toEqual(["list trial"]);
    expect((await checkTrial(archive, { now: due })).detail).toBe(
      "지금 사본 3회차가 봉인 파일과 같음 / 사본 없음: 4",
    );
  });

  it("사본이 없는 회차의 커밋 기록은 최근 회차부터 묻는다", async () => {
    const archive = honest(SEALS);
    for (const round of [1, 3]) archive.put("trial", round, []);
    expect((await checkTrial(archive)).detail).toBe(
      "지금 사본 2회차가 봉인 파일과 같음 / 사본 없음: 1, 3",
    );
    expect(archive.asked.slice(1)).toEqual([
      "history trial/3",
      "history trial/1",
    ]);
  });

  it("한 번만 올린 사본은 옛 글을 따로 받지 않는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, [otherList(2, null)]);
    await checkTrial(archive);
    expect(archive.asked).toEqual([
      "list trial",
      "read trial/2",
      "history trial/2",
    ]);
  });

  it("커밋 기록이 한 쪽을 채우거나 옛 글 하나를 못 받으면 다 보지 못했다고 적는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, Array(HISTORY_PAGE).fill(null));
    expect((await checkTrial(archive)).detail).toContain(
      "고치거나 지웠는지 확인 못 함: 2",
    );
    archive.put("trial", 2, [own(2), null]);
    archive.blocked.add("read 2-0");
    expect((await checkTrial(archive)).detail).toBe(
      "지운 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음 / 고치거나 지웠는지 확인 못 함: 2",
    );
  });

  it("지웠다가 다시 올린 사본은 지금 있으므로 고친 것으로 적는다", async () => {
    const archive = honest(SEALS);
    archive.put("trial", 2, [own(2), null, otherList(2, null)]);
    expect((await checkTrial(archive)).detail).toBe(
      "봉인 값이 기록과 다른 사본: 2 / 고친 기록이 있는 사본: 2 / 지금 사본 3회차가 봉인 파일과 같음",
    );
  });

  it("지금 장부는 사본을 올리기 시작한 91회차부터 본다", async () => {
    expect(ledgerId(OPERATING)).toBe("28feeb25161a295d");
    const records = [90, 91].map((r) => record(r));
    const item = await trialCopiesItem(
      records,
      records.map((r) => sealOf(r)),
      OPERATING,
      OPERATING,
      { archive: new FakeArchive(), now: closesOf(200) },
    );
    expect(item.detail).toBe(
      "지금 사본 0회차가 봉인 파일과 같음 / 사본 없음: 91",
    );
  });

  it("무효 회차와 정식 회차는 다른 항목이 본다", async () => {
    const records = [record(1), record(2, true), record(5)];
    const seals = records.map((r) => sealOf(r));
    const item = await checkTrial(honest(seals.slice(0, 1)), {
      records,
      seals,
    });
    expect(item).toMatchObject({
      status: "pass",
      detail: "지금 사본 1회차가 봉인 파일과 같음",
    });
  });
});

describe("무효 회차의 고치거나 지운 사본", () => {
  const checkVoid = async (
    round: number,
    texts: (string | null)[],
    options: { date?: number | number[]; block?: string } = {},
  ) => {
    const archive = new FakeArchive();
    const branch = round >= 5 ? "main" : "trial";
    archive.put(branch, round, texts, options.date);
    if (options.block) archive.blocked.add(options.block);
    const { status, detail } = await voidRoundsItem(
      [record(round, true)],
      [[]],
      SCHEDULE,
      { archive, tsaAuthorities: [tsa.authority] },
    );
    return { status, detail };
  };
  const tail = (round: number) =>
    round >= 5
      ? `무효 1회: ${round} · 정식 단계 1회: ${round}`
      : `무효 1회: ${round}`;

  describe.each([2, 6])("%i회차", (round) => {
    it("제때 토큰이 있던 사본을 지웠으면 실패", async () => {
      expect(
        await checkVoid(round, [textOf(sealOf(record(round))), null]),
      ).toEqual({
        status: "fail",
        detail: `${round}회: 결과 결정 전에 봉인 증거(시각 인증)가 있었는데 무효로 닫혔습니다(앵커 저장소 ${round}-0/early-seals/${round}.json). / ${tail(round)} / 관측 전 사본을 지운 무효 회차: ${round}`,
      });
    });

    it("봉인 값이 다른 제때 사본을 고쳤으면 실패", async () => {
      const { status, detail } = await checkVoid(round, [
        otherList(round),
        textOf(sealOf(record(round), null)),
      ]);
      expect(status).toBe("fail");
      expect(detail).toBe(
        `${round}회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 ${round}-0/early-seals/${round}.json). / ${tail(round)} / 관측 전 사본을 고친 기록이 있는 무효 회차: ${round}`,
      );
    });

    it("토큰이 없던 사본을 지웠으면 주의에 적고, 커밋 기록을 못 받았으면 그렇게 적는다", async () => {
      expect(await checkVoid(round, [otherList(round, null), null])).toEqual({
        status: "warn",
        detail: `${tail(round)} / 관측 전 사본을 지운 무효 회차: ${round}`,
      });
      expect(await checkVoid(round, [], { block: `history ${round}` })).toEqual(
        {
          status: "warn",
          detail: `${tail(round)} / 관측 전 사본을 고치거나 지웠는지 확인하지 못한 무효 회차: ${round}`,
        },
      );
    });
  });

  it("옛 글이 여럿 걸려도 회차마다 한 줄이고, 여러 회차는 차례대로 적는다", async () => {
    const timely = (round: number) => textOf(sealOf(record(round)));
    const { detail } = await checkVoid(2, [timely(2), otherList(2), null]);
    expect(detail?.match(/2회: /g)).toHaveLength(1);
    const late = await checkVoid(6, [timely(6), otherList(6), null], {
      date: deadlineOf(6) + 1,
    });
    expect(late.detail).toContain("규칙대로 무효: 6 / ");

    const archive = new FakeArchive();
    for (const round of [1, 2])
      archive.put("trial", round, [otherList(round, null), null]);
    const both = await voidRoundsItem(
      [record(1, true), record(2, true)],
      [[], []],
      SCHEDULE,
      { archive },
    );
    expect(both.detail).toContain("관측 전 사본을 지운 무효 회차: 1, 2");
  });

  it("정식 회차는 옛 글이 기한 안에 올랐을 때만 실패다", async () => {
    const texts = [textOf(sealOf(record(6))), null];
    const at = (date: number | number[]) => checkVoid(6, texts, { date });
    expect((await at(deadlineOf(6))).status).toBe("fail");
    // 옛 커밋의 시각이 늦어도 뒤의 커밋이 기한 안이면 기한 안에 있던 글이다
    expect((await at([deadlineOf(6) + 9, deadlineOf(6)])).status).toBe("fail");
    expect(await at(deadlineOf(6) + 1)).toEqual({
      status: "warn",
      detail: `${tail(6)} / 관측 전 사본이 기한보다 늦게 올라 규칙대로 무효: 6 / 관측 전 사본을 지운 무효 회차: 6`,
    });
  });
});

describe("정식 유효 회차의 고친 사본", () => {
  const checkLive = async (
    texts: string[],
    blocked: string[] = [],
    date?: number | number[],
  ) => {
    const archive = new FakeArchive();
    archive.put("main", 5, texts, date);
    for (const place of blocked) archive.blocked.add(place);
    const newest = archive.past.get("main/5")?.[0] as Version;
    const witness: GitHubWitness = {
      where: () => "main/5.json",
      copy: async () => newest.text,
      commit: async () => newest,
      pushedAt: async () => newest.date,
      rewrites: async () => ({ found: [], complete: true }),
    };
    const [item] = await earlySealItems([record(5)], [seal], SCHEDULE, {
      witness,
      archive,
      now: NOW,
      tsaAuthorities: [tsa.authority],
    });
    return { status: item.status, detail: item.detail };
  };
  const seal = sealOf(record(5));
  const kept = textOf(seal);

  it("고친 적이 없으면 통과하고, 고쳤다가 되돌렸으면 주의다", async () => {
    expect((await checkLive([kept])).status).toBe("pass");
    const { status, detail } = await checkLive([
      kept,
      otherList(5, null),
      kept,
    ]);
    expect(status).toBe("warn");
    expect(detail).toContain("고치거나 지운 기록이 있는 사본: 5 / ");
  });

  it("커밋 기록을 받지 못했으면 확인 못 함으로 적고 통과는 그대로다", async () => {
    const { status, detail } = await checkLive([kept], ["history 5"]);
    expect(status).toBe("pass");
    expect(detail).toContain("고치거나 지웠는지 확인 못 함: 5");
  });

  it("기한 안에 있던 옛 글에 다른 봉인 값의 제때 토큰이 있으면 실패다", async () => {
    expect(await checkLive([otherList(5), kept])).toEqual({
      status: "fail",
      detail:
        "5회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 5-0/early-seals/5.json). / 고치거나 지운 기록이 있는 사본: 5",
    });
  });

  it("뒤의 커밋이 기한 안이면, 옛 커밋의 시각이 기한 뒤여도 기한 안에 있던 글로 본다", async () => {
    const other =
      "5회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 5-0/early-seals/5.json).";
    const by = deadlineOf(5);
    const changed = [otherList(5), kept];
    expect(await checkLive(changed, [], [by + 9, by])).toEqual({
      status: "fail",
      detail: `${other} / 고치거나 지운 기록이 있는 사본: 5`,
    });
    // 마지막 커밋이 늦어도 가운데 커밋이 기한 안이면 같다
    const { detail } = await checkLive(
      [...changed, kept],
      [],
      [by + 9, by, by + 1],
    );
    expect(detail).toContain(`${other} / `);
  });

  it("기한 뒤에 고친 사본은 늦은 커밋과 함께 고친 회차도 적고, 기한 뒤의 옛 글로는 봉인 값을 따지지 않는다", async () => {
    const late = (at: number) =>
      `5회: 관측 전 사본 커밋 시각(${new Date(at * 1000).toISOString().slice(0, 19)}Z)이 기한(${new Date(deadlineOf(5) * 1000).toISOString().slice(0, 19)}Z)보다 늦습니다.`;
    const past = "고치거나 지운 기록이 있는 사본: 5";
    // 첫 커밋이 기한 뒤
    expect(
      await checkLive([otherList(5), kept], [], deadlineOf(5) + 1),
    ).toEqual({
      status: "fail",
      detail: `${late(deadlineOf(5) + 2)} / ${past}`,
    });
    // 첫 커밋은 기한에 딱 맞고 고친 커밋이 기한 뒤
    expect(await checkLive([otherList(5), kept], [], deadlineOf(5))).toEqual({
      status: "fail",
      detail: `5회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 5-0/early-seals/5.json). / ${late(deadlineOf(5) + 1)} / ${past}`,
    });
  });
});

describe("GitHub에서 목록과 커밋 기록 받기", () => {
  const REPO = "ybbarng/stardraw-ledger";
  const id = ledgerId(SCHEDULE);
  const api = `https://api.github.com/repos/${REPO}`;
  const treeUrl = `${api}/git/trees/${encodeURIComponent(`refs/heads/trial:ledgers/${id}/early-seals`)}`;
  const historyUrl = (branch: string, round: number) =>
    `${api}/commits?sha=refs/heads/${branch}&path=${encodeURIComponent(earlySealPath(id, round))}&per_page=${HISTORY_PAGE}`;
  const anchorsUrl = (branch: string) =>
    `${api}/git/trees/${encodeURIComponent(`refs/heads/${branch}:ledgers/${id}`)}`;
  const server = (pages: Record<string, unknown>) => {
    const asked: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      asked.push(url);
      const page = pages[url];
      if (page === undefined) return new Response("", { status: 404 });
      return page instanceof Uint8Array
        ? new Response(page as BodyInit)
        : Response.json(page);
    }) as typeof fetch;
    return { asked, fetchFn };
  };
  const archiveOf = (fetchFn: typeof fetch) =>
    githubWitness({ repo: REPO, ledger: id, rawFetch: fetchFn });
  const file = (round: number, sha: string) => ({
    path: `${String(round).padStart(6, "0")}.json`,
    mode: "100644",
    type: "blob",
    sha,
  });

  it("폴더 목록을 한 번만 받고, 폴더가 없으면 빈 목록, 잘렸으면 받지 못한 것이다", async () => {
    const { asked, fetchFn } = server({
      [treeUrl]: { truncated: false, tree: [file(91, "aa"), file(92, "bb")] },
    });
    const archive = archiveOf(fetchFn);
    expect(await archive.list("trial")).toEqual(
      new Map([
        [91, "aa"],
        [92, "bb"],
      ]),
    );
    await archive.list("trial");
    expect(asked).toEqual([treeUrl]);
    expect(await archiveOf(server({}).fetchFn).list("trial")).toEqual(
      new Map(),
    );
    const cut = server({ [treeUrl]: { truncated: true, tree: [] } });
    expect(await archiveOf(cut.fetchFn).list("trial")).toBe(UNKNOWN);
  });

  it("파일이 아닌 줄(서브모듈·심볼릭 링크)은 사본으로 세지 않는다", async () => {
    const { fetchFn } = server({
      [treeUrl]: {
        truncated: false,
        tree: [
          { ...file(91, "aa"), mode: "160000", type: "commit" },
          { ...file(92, "bb"), mode: "120000" },
          file(93, "cc"),
        ],
      },
    });
    expect(await archiveOf(fetchFn).list("trial")).toEqual(
      new Map([[93, "cc"]]),
    );
  });

  it("앵커 폴더 목록은 뒤에 물을 14번(커밋 12, 시험 목록 1, 활동 기록 1)의 몫이 남을 때만 묻는다", async () => {
    const { asked, fetchFn } = server({});
    const archive = githubWitness({
      repo: REPO,
      ledger: id,
      rawFetch: fetchFn,
      maxApiCalls: 15,
    });
    expect(await archive.anchors("trial")).toEqual(new Map());
    expect(await archive.anchors("main")).toBe(UNKNOWN);
    expect(asked).toEqual([anchorsUrl("trial")]);
  });

  it("받지 못한 것은 기억하지 않고 다시 묻는다", async () => {
    const pages: Record<string, unknown> = {
      [treeUrl]: { truncated: true, tree: [] },
    };
    const archive = archiveOf(server(pages).fetchFn);
    expect(await archive.list("trial")).toBe(UNKNOWN);
    pages[treeUrl] = { truncated: false, tree: [file(1, "aa")] };
    expect(await archive.list("trial")).toEqual(new Map([[1, "aa"]]));
  });

  it("사본의 해시는 받은 바이트로 계산한다", async () => {
    // git hash-object로 확인한 값
    expect(await gitBlobHash("hello\n")).toBe(
      "ce013625030ba8dba906f756967f9e9ca394464a",
    );
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]);
    const { fetchFn } = server({
      [`https://raw.githubusercontent.com/${REPO}/refs/heads/trial/${earlySealPath(id, 1)}`]:
        bytes,
    });
    const copy = await archiveOf(fetchFn).read("trial", 1);
    expect(copy).toMatchObject({ blob: await gitBlobHash(bytes) });
  });

  /** 받아 둔 장부로 하는 전체 검사. 기록 안쪽은 맞지 않아도 앵커 저장소를 보는 차례만 본다 */
  const wholeCheck = async (
    records: RoundRecord[],
    answer: (url: string) => Response | undefined,
    scope: "all" | "focus" = "focus",
    seals = records.map((r) => sealOf(r, r.void ? null : 10)),
  ) => {
    const asked: string[] = [];
    const ledger = {
      genesis: SCHEDULE,
      head: { v: 1, rounds: records.length, head: "", sealed: 0 },
      records,
      seals,
      tickets: records.map(() => []),
      registrations: records.map(() => []),
    } as unknown as PublicLedger;
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith(api)) asked.push(url.slice(api.length));
      return answer(url) ?? new Response("", { status: 404 });
    }) as typeof fetch;
    const { items } = await checkPublicLedger({
      base: "",
      ledger,
      fetch: fetchFn,
      beaconVerifier: () => true,
      voidBeacon: async () => null,
      tsaAuthorities: [tsa.authority],
      github: { now: NOW, scope },
    });
    return {
      asked,
      item: (name: string) => items.find((i) => i.id === name),
    };
  };

  it("강제 push·브랜치 삭제 기록, 지금과 지난 앵커 폴더 목록, 정식 회차, 시험 목록, 일정 변경이 실린 회차 차례로 묻고, 무효 회차는 많아도 그 뒤에 최근부터 묻는다", async () => {
    const records = [
      ...Array.from({ length: 4 }, (_, i) => record(i + 1, true)),
      record(5),
    ].map((r) =>
      r.round === 1
        ? {
            ...r,
            scheduleChanges: [
              { ...ENTRY, fromRound: 5, phase: "live" } as const,
            ],
          }
        : r,
    );
    const { asked } = await wholeCheck(records, () => undefined);
    expect(asked).toEqual([
      "/activity?activity_type=force_push&per_page=100",
      "/activity?activity_type=branch_deletion&per_page=100",
      ...[
        anchorsUrl("trial"),
        anchorsUrl("main"),
        // main에서 견준 회차가 없으면 trial의 지난 목록도 묻는다
        `${api}/activity?ref=refs/heads/main&direction=asc&time_period=month&per_page=1`,
        `${api}/activity?ref=refs/heads/trial&direction=asc&time_period=month&per_page=1`,
        historyUrl("main", 5),
        treeUrl,
        `${api}/commits?sha=refs/heads/trial&path=${encodeURIComponent(anchorPath(id, 1))}&per_page=${HISTORY_PAGE}`,
        ...[4, 3, 2, 1].map((r) => historyUrl("trial", r)),
      ].map((u) => u.slice(api.length)),
    ]);
  });

  /** 1회차 기록에 5회차부터 정식 단계인 일정 줄을 싣고 그 뒤는 모두 정식 회차 */
  const liveAfterFour = (rounds: number) =>
    Array.from({ length: rounds }, (_, i) =>
      i === 0
        ? {
            ...record(1, true),
            scheduleChanges: [
              { ...ENTRY, fromRound: 5, phase: "live" } as const,
            ],
          }
        : record(i + 1, i < 4),
    );

  it("터미널 검사기는 정식 회차가 많아 GitHub 한도에 걸려도 일정 변경이 실린 회차의 커밋 수를 센다", async () => {
    let calls = 0;
    const { item, asked } = await wholeCheck(
      liveAfterFour(84),
      (url) => {
        if (!url.startsWith(api)) return undefined;
        if (++calls > 60) return new Response("", { status: 403 });
        return url.includes("/commits?")
          ? Response.json([
              {
                sha: "ab".repeat(20),
                commit: { committer: { date: "2026-10-30T05:00:00Z" } },
              },
            ])
          : undefined;
      },
      "all",
    );
    expect(asked.length).toBeGreaterThan(60);
    expect(item("anchor-notice")).toMatchObject({
      status: "skip",
      detail: "한 번만 올렸으나 push 시각 확인 못 함: 1",
    });
  });

  it("발급 수만 실린 회차가 많아도 다른 확인이 묻는 것은 그대로이고, 그 뒤에 최근 셋만 묻는다", async () => {
    const issued: Operation = {
      v: OP_VERSION,
      kind: "qual-issued",
      after: new Uint8Array(32),
      effectiveRound: 0,
      period: new Uint8Array(32),
      issued: 1,
      signer: {
        role: "seal",
        pub: new Uint8Array(65),
        signature: new Uint8Array(64),
      },
    };
    const plain = liveAfterFour(30);
    const many = plain.map((r) =>
      r.round > 4 ? { ...r, v: 2, operations: [issued] } : r,
    );
    const asked = async (records: RoundRecord[]) =>
      (await wholeCheck(records, () => undefined)).asked;
    const before = await asked(plain);
    const after = await asked(many);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.slice(before.length)).toEqual(
      [30, 29, 28].map(
        (round) =>
          `/commits?sha=refs/heads/main&path=${encodeURIComponent(anchorPath(id, round))}&per_page=${HISTORY_PAGE}`,
      ),
    );
  });

  it("검증 페이지에서 고른 회차가 모두 오래돼 push 시각을 다 묻지 못해도, 시험 회차와 강제 push 기록은 확인한다", async () => {
    const won = (round: number) =>
      ({
        ...record(round),
        winners: { 1: [new Uint8Array(32)], 2: [], 3: [], 4: [], 5: [] },
      }) as RoundRecord;
    const records = [
      record(1),
      ...Array.from({ length: 12 }, (_, i) => won(i + 5)),
    ];
    const seals = records.map((r) => sealOf(r, 10));
    const sealed = new Map(records.map((r, i) => [r.round, seals[i]]));
    const blob = await gitBlobHash(textOf(seals[0] as PublicSealFile));
    const answer = (url: string) => {
      const round = Number(/(\d+)\.json/.exec(url)?.[1] ?? 0);
      if (url === treeUrl)
        return Response.json({ truncated: false, tree: [file(1, blob)] });
      if (url.startsWith("https://raw.") && sealed.has(round))
        return new Response(textOf(sealed.get(round) as PublicSealFile));
      if (url.startsWith(`${api}/commits?`)) {
        const date = new Date((closesOf(round) + 3) * 1000).toISOString();
        return Response.json([
          { sha: `c${round}`, commit: { committer: { date } } },
        ]);
      }
      if (!url.startsWith("https://api.github.com/")) return undefined;
      // 활동 기록은 끝없이 이어지고 찾는 push가 없다. 강제 push·삭제 기록은 브랜치마다 물어야 다 받는다
      const more = !/ref=.*activity_type=/.test(url);
      return new Response("[]", {
        headers: more
          ? { link: `<https://api.github.com/next>; rel="next"` }
          : {},
      });
    };
    const { asked, item } = await wholeCheck(records, answer, "focus", seals);
    expect(asked.slice(0, 6).every((u) => u.includes("activity_type="))).toBe(
      true,
    );
    // 뒤에 꼭 물을 14번의 몫이 모자라 앵커 폴더 목록은 묻지 않고, 앵커는 파일로 견준다
    expect(asked.slice(6, 18).every((u) => u.startsWith("/commits?"))).toBe(
      true,
    );
    expect(asked[18]).toBe(treeUrl.slice(api.length));
    expect(asked[19]).toBe("/activity?ref=refs/heads/main&per_page=100");
    expect(item("trial-copies")).toMatchObject({
      status: "pass",
      detail: "지금 사본 1회차가 봉인 파일과 같음",
    });
    expect(item("early-seal")?.status).toBe("pass");
    // push 시각을 하나도 보지 못했으면 통과가 아니라 건너뜀이다
    expect(item("github-activity")).toMatchObject({
      status: "skip",
      detail:
        "push 시각 0회차 확인 / 강제 push·브랜치 삭제 없음 / push 시각 확인 못 함: 5, 6, 7, 8, 9 외 7개",
    });
  });

  it("요청 상한이 없는 검사는 정식 회차의 커밋을 묻다 한도에 걸려도, 먼저 받은 시험 목록과 강제 push 기록은 확인한다", async () => {
    const records = [record(1), record(5), record(6, true), record(7)];
    const seals = records.map((r) => sealOf(r, r.void ? null : 10));
    const blob = await gitBlobHash(textOf(seals[0] as PublicSealFile));
    const tree = treeUrl.slice(api.length);
    const answer = (url: string) => {
      if (url === treeUrl)
        return Response.json({ truncated: false, tree: [file(1, blob)] });
      if (url.includes("activity_type=")) return Response.json([]);
      // 제때 토큰이 든 사본이 있는 무효 회차는 커밋 시각을 맨 먼저 묻는다
      if (url.includes(`/main/${earlySealPath(id, 6)}`))
        return new Response(textOf(sealOf(record(6))));
      return url.startsWith(api)
        ? new Response("", { status: 403 })
        : undefined;
    };
    const { asked, item } = await wholeCheck(records, answer, "all", seals);
    expect(asked[0]).toBe(tree);
    // 정식 회차의 커밋을 묻지 못해 push 시각도 보지 못했다
    expect(item("github-activity")?.status).toBe("skip");
    expect(item("github-activity")?.detail).toContain(
      "강제 push·브랜치 삭제 없음",
    );
    expect(asked.filter((u) => u === tree)).toHaveLength(1);
    expect(item("trial-copies")).toMatchObject({
      status: "pass",
      detail: "지금 사본 1회차가 봉인 파일과 같음",
    });
  });

  it("요청 한도에 걸리면 확인 못 함으로 두고 실패로 적지 않는다", async () => {
    const records = [record(1), record(2, true), record(5)];
    const { asked, item } = await wholeCheck(records, (url) =>
      url.startsWith(api) ? new Response("", { status: 403 }) : undefined,
    );
    expect(asked).toHaveLength(1);
    expect(item("trial-copies")?.status).toBe("skip");
    expect(item("void-rounds")).toMatchObject({ status: "warn" });
    expect(item("void-rounds")?.detail).toContain(
      "관측 전 사본을 고치거나 지웠는지 확인하지 못한 무효 회차: 2",
    );
  });

  it("검증 페이지가 쓰는 요청 수 상한을 넘지 않는다", async () => {
    const records = Array.from({ length: 40 }, (_, i) =>
      record(i + 1, i % 2 === 0),
    );
    const { asked } = await wholeCheck(records, () => undefined);
    expect(asked).toHaveLength(FOCUS_API_CALLS);
    expect(asked).toContain(historyUrl("main", 40).slice(api.length));
  });
});
