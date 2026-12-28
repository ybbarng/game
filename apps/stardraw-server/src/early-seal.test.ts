import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  anchorPath,
  checkPublicLedger,
  earlySealDeadline,
  earlySealPath,
  ledgerId,
  roundTimes,
  type Schedule,
} from "@game/stardraw-core";
import { FakeTsa } from "@game/stardraw-core/testing";
import { afterEach, describe, expect, it } from "vitest";

import { GitHubAnchor, TsaRootLog } from "./outside";
import type { SealFile } from "./publish";
import { restoreFromAnchor } from "./restore";
import {
  drawTimeOf,
  EPOCH,
  enter,
  entryFor,
  FakeGitHub,
  fakeBeacon,
  makeRig,
  player,
  type Rig,
  SCHEDULE,
  TEST_POW,
} from "./testing";

/**
 * 정식 회차의 관측 전 사본(docs/36 11-51): 토큰을 받으면 먼저 앵커 저장소 main에 사본을 올리고 다시 읽어 확인한 뒤에
 * 우리 서버에 봉인 파일을 공개한다. 기한(drand − 60초)까지 확인하지 못하면 토큰을 버리고 무효로 봉인한다
 */

const REPO = "ybbarng/stardraw-ledger";
const withPhase = (phase: "trial" | "live"): Schedule => ({
  ...SCHEDULE,
  entries: SCHEDULE.entries.map((e) => ({ ...e, phase })),
});
const LIVE = withPhase("live");
const CLOSES = roundTimes(LIVE, 1).closesAt;
const DEADLINE = earlySealDeadline(LIVE, 1);

let rigs: Rig[] = [];
afterEach(async () => {
  const open = rigs;
  rigs = [];
  for (const r of open) {
    // 뒤에서 앵커를 보내는 중에 DB를 닫으면 그쪽이 닫힌 DB를 읽는다
    await r.engine.anchorIdle();
    r.close();
  }
});

/** 바깥 서비스(가짜 GitHub·시각 인증 기관)의 시계. 마지막에 띄운 서버의 시계를 따른다 */
let outsideNow = () => 0;
const TSAS = ["tsa-a", "tsa-b"].map(
  (name) => new FakeTsa(name, () => outsideNow()),
);
const TSA_LIST = TSAS.map((t) => t.authority);
const tsaFetch: typeof fetch = async (input, init) => {
  const tsa = TSAS.find((t) => t.authority.url === String(input));
  return tsa ? tsa.fetch(input, init) : new Response("404", { status: 404 });
};

/** 가짜 GitHub와 정식 단계 서버. 처음 일정표 앵커까지 남긴다. `tsa`면 실제 시각 인증 코드로 봉인한다 */
async function liveRig(
  options: {
    gh?: FakeGitHub;
    dir?: string;
    at?: number;
    phase?: "trial" | "live";
    tsa?: boolean;
  } = {},
) {
  const gh = options.gh ?? new FakeGitHub(() => outsideNow());
  const rig = await makeRig({
    schedule: withPhase(options.phase ?? "live"),
    anchor: new GitHubAnchor(REPO, "test-token", gh.fetch),
    ...(options.dir ? { dir: options.dir } : {}),
    ...(options.at ? { at: options.at } : {}),
    ...(options.tsa
      ? {
          rootLog: (_key, clock) =>
            new TsaRootLog(TSA_LIST, 2, tsaFetch, undefined, () => clock.now()),
        }
      : {}),
  });
  rigs.push(rig);
  outsideNow = () => Math.floor(rig.clock.now() / 1000);
  if (!options.dir) {
    await rig.at(EPOCH + 10);
    await rig.engine.anchorIdle();
  }
  return { rig, gh, id: ledgerId(rig.engine.genesis) };
}

/** 서버가 공개한 봉인 파일(없으면 null) */
const servedSeal = (rig: Rig, round = 1) => {
  const path = join(
    rig.dir,
    "ledger",
    "seals",
    `${String(round).padStart(6, "0")}.json`,
  );
  return existsSync(path) ? readFileSync(path, "utf8") : null;
};

/** 시계를 옮기고 사본 올리기가 끝날 때까지 */
const step = async (rig: Rig, t: number) => {
  await rig.at(t);
  await rig.engine.earlySealIdle();
};

/** 다른 서버로 옮기려 데이터 폴더만 남기고 닫는다 */
const detach = (rig: Rig) => {
  rig.store.close();
  rigs = rigs.filter((r) => r !== rig);
};

/** 지금 데이터 폴더의 백업(서버를 닫고 베낀 뒤 같은 폴더로 다시 띄운다) */
const backUp = async (rig: Rig, options: Parameters<typeof liveRig>[0]) => {
  detach(rig);
  const backup = mkdtempSync(join(tmpdir(), "stardraw-backup-"));
  cpSync(rig.dir, backup, { recursive: true });
  const at = Math.floor(rig.clock.now() / 1000);
  const next = await liveRig({ ...options, dir: rig.dir, at });
  return { backup, rig: next.rig };
};

/** 공개 장부 검사(서버가 낸 파일과 앵커 저장소를 검사기가 받는다): 항목 id → 결과 */
const checkLedger = async (rig: Rig, gh: FakeGitHub) => {
  const served = (path: string) => {
    const full = join(rig.dir, "ledger", path);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };
  const fetchFn = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = String(input);
    const raw = gh.raw(url);
    if (raw) return raw;
    if (url.startsWith("https://api.github.com/")) return gh.fetch(input, init);
    const text = url.startsWith("/ledger/")
      ? served(url.slice("/ledger/".length))
      : null;
    return text === null
      ? new Response("404", { status: 404 })
      : new Response(text);
  }) as typeof fetch;
  const result = await checkPublicLedger({
    base: "",
    fetch: fetchFn,
    beaconVerifier: () => true,
    tsaAuthorities: TSA_LIST,
    voidBeacon: async (r) => fakeBeacon(r),
    github: { scope: "all", now: Math.floor(rig.clock.now() / 1000) + 3600 },
  });
  return Object.fromEntries(result.items.map((i) => [i.id, i]));
};
/** 통과하지 않은 항목(확인할 것이 없어 건너뛴 것은 뺀다) */
const problems = (items: Awaited<ReturnType<typeof checkLedger>>) =>
  Object.values(items)
    .filter((i) => i.status === "fail" || i.status === "warn")
    .map((i) => `${i.id} ${i.status}: ${i.detail ?? ""}`);

describe("정식 회차: 사본을 확인한 뒤에 공개", () => {
  it("토큰을 받아도 사본을 확인하기 전에는 공개하지 않고, 확인하면 같은 바이트로 공개한다", async () => {
    const { rig, gh, id } = await liveRig();
    await rig.at(CLOSES);
    expect(rig.store.lastSealed()).toBe(0);
    await rig.engine.earlySealIdle();
    const copy = gh.text("main", earlySealPath(id, 1));
    expect(copy).toBeDefined();
    expect(servedSeal(rig)).toBeNull();
    await rig.at(CLOSES + 1);
    expect(servedSeal(rig)).toBe(copy);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(rig.store.pendingSeal()).toBeNull();
    await rig.at(drawTimeOf(1));
    expect(rig.store.record(1)?.void).toBe(false);
  });

  it("올리기가 실패하면 기한 안에서 다시 시도하고, 처음 받은 토큰 그대로 공개한다", async () => {
    const { rig, gh } = await liveRig();
    gh.failures = 2; // 트리 만들기 두 번이 실패한다
    await step(rig, CLOSES);
    await step(rig, CLOSES + 3); // 5초 간격 전이라 다시 보내지 않는다
    expect(gh.failures).toBe(1);
    await step(rig, CLOSES + 5);
    await step(rig, CLOSES + 10);
    await rig.at(CLOSES + 11);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(rig.logs.filter((l) => l.includes("5초 뒤 다시 시도"))).toHaveLength(
      2,
    );
  });

  it("기한까지 확인하지 못하면 토큰을 버리고 무효로 봉인한다(GitHub가 돌아와도 늦은 토큰은 어디에도 싣지 않는다)", async () => {
    const { rig, gh, id } = await liveRig();
    gh.failures = Number.POSITIVE_INFINITY;
    for (let t = CLOSES; t < DEADLINE; t += 5) await step(rig, t);
    expect(rig.store.lastSealed()).toBe(0);
    gh.failures = 0;
    await step(rig, DEADLINE);
    expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
    expect(JSON.parse(servedSeal(rig) ?? "")).toMatchObject({
      loggedAt: 0,
      log: null,
    });
    expect(gh.text("main", earlySealPath(id, 1))).toBeUndefined();
    await step(rig, drawTimeOf(1));
    await rig.engine.anchorIdle();
    expect(rig.store.record(1)?.void).toBe(true);
    expect(gh.text("main", earlySealPath(id, 1))).toBeUndefined();
    expect(rig.logs.some((l) => l.includes("1회차를 무효로 닫는다"))).toBe(
      true,
    );
  });

  it("시각 인증 기관이 마감 전 시각을 찍으면 그 토큰은 사본에 싣지 않고, 다시 받은 토큰으로 유효로 닫는다", async () => {
    const { rig, gh, id } = await liveRig({ tsa: true });
    const slow = TSAS[0] as FakeTsa;
    slow.shift = -20;
    try {
      await step(rig, CLOSES);
      expect(rig.store.pendingSeal()).toBeNull();
      expect(gh.text("main", earlySealPath(id, 1))).toBeUndefined();
      for (let t = CLOSES + 1; t <= CLOSES + 31; t++) await step(rig, t);
    } finally {
      slow.shift = 0;
    }
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    await rig.at(drawTimeOf(1));
    expect(rig.store.record(1)?.void).toBe(false);
  });

  it("사본 커밋 시각이 기한보다 늦게 적히면 유효로 싣지 않는다", async () => {
    const { rig, gh, id } = await liveRig();
    gh.commitDateShift = 600;
    await step(rig, CLOSES);
    expect(gh.text("main", earlySealPath(id, 1))).toBeDefined();
    expect(rig.store.pendingSeal()?.confirmed).toBe(false);
    await step(rig, DEADLINE);
    expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
  });
});

describe("정식 회차: 다시 띄우면", () => {
  it("DB에 남긴 공개 전 봉인으로 이어 간다(마감 뒤 다시 띄워도 처음 받은 토큰)", async () => {
    const { rig: first, gh, id } = await liveRig();
    gh.failures = Number.POSITIVE_INFINITY;
    await step(first, CLOSES);
    expect(first.store.pendingSeal()).toMatchObject({ round: 1, pushed: true });
    detach(first);
    gh.failures = 0;
    const { rig } = await liveRig({ gh, dir: first.dir, at: CLOSES + 30 });
    await step(rig, CLOSES + 30);
    await rig.at(CLOSES + 31);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(servedSeal(rig)).toBe(gh.text("main", earlySealPath(id, 1)));
  });

  it.each([
    ["마감 직후", CLOSES + 1],
    ["토큰 기한(3분) 직전", CLOSES + 179],
    ["토큰 기한", CLOSES + 180],
    ["사본 기한 직전", DEADLINE - 1],
    ["사본 기한 뒤", DEADLINE + 1],
  ])(
    "%s 남긴 글 없이 되살아나도 제때 올라 있던 사본을 그대로 쓴다",
    async (_, restoredAt) => {
      const { rig, gh, id } = await liveRig();
      await step(rig, CLOSES);
      const copy = gh.text("main", earlySealPath(id, 1));
      const commits = gh.commits.length;
      rig.store.setPendingSeal(null);
      await step(rig, restoredAt);
      await step(rig, restoredAt + 1);
      expect(servedSeal(rig)).toBe(copy);
      expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
      expect(rig.store.pendingSeal()).toBeNull();
      expect(gh.commits).toHaveLength(commits);
      await rig.at(drawTimeOf(1));
      expect(rig.store.record(1)?.void).toBe(false);
    },
  );

  /** 서버가 올릴 사본 글(응모가 없는 1회차라 서버마다 같다) */
  const honestCopy = async () => {
    const { rig, gh, id } = await liveRig();
    await step(rig, CLOSES);
    return gh.text("main", earlySealPath(id, 1)) as string;
  };
  const rewrite = (text: string, change: (file: SealFile) => object) => {
    const file = JSON.parse(text) as SealFile;
    return `${JSON.stringify({ ...file, ...change(file) })}\n`;
  };

  describe.each([
    ["토큰을 새로 받은 뒤에", false],
    ["토큰 기한까지 토큰을 받지 못한 뒤에", true],
  ])("%s 먼저 올라 있는 사본을 만나면", (_, tokensDown) => {
    /** 사본이 먼저 있는 저장소로 1회차를 기한까지 돌린다 */
    const meet = async (text: string, committedLate = 0) => {
      const { rig, gh, id } = await liveRig();
      const path = earlySealPath(id, 1);
      await rig.at(CLOSES - 1);
      gh.commitDateShift = committedLate;
      const other = new GitHubAnchor(REPO, "test-token", gh.fetch);
      await other.earlySeal("main", { path, text }, "사본");
      gh.commitDateShift = 0;
      rig.log.failing = tokensDown;
      for (const t of [CLOSES, CLOSES + 1, CLOSES + 180, DEADLINE])
        await step(rig, t);
      // 어떤 경우에도 올라 있는 사본은 고치지 않는다
      expect(gh.text("main", path)).toBe(text);
      return rig;
    };

    it("이 회차의 맞는 사본이면 그것으로 봉인한다", async () => {
      const text = await honestCopy();
      expect(servedSeal(await meet(text))).toBe(text);
    });

    it.each<[string, (file: SealFile) => object, number]>([
      ["목록이 다른 봉인 값", () => ({ count: 1, digest: "ab".repeat(32) }), 0],
      ["봉인 값만 같고 목록이 다름", () => ({ count: 1 }), 0],
      ["다른 회차", () => ({ round: 2 }), 0],
      [
        "다른 봉인 값의 증명",
        () => ({ log: { kind: "local", digest: "ab".repeat(32) } }),
        0,
      ],
      ["증명 없음", () => ({ loggedAt: 0, log: null }), 0],
      ["기한보다 늦은 커밋", () => ({}), 600],
    ])(
      "%s 사본이면 쓰지 않고 기한에 무효로 닫는다",
      async (_why, change, late) => {
        const rig = await meet(rewrite(await honestCopy(), change), late);
        expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
        expect(JSON.parse(servedSeal(rig) ?? "")).toMatchObject({
          count: 0,
          loggedAt: 0,
          log: null,
        });
      },
    );

    it("JSON이 아닌 사본이어도 멈추지 않고 기한에 무효로 닫는다", async () => {
      const rig = await meet("<html>");
      expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
      // 쓸 수 없는 사본은 거듭 묻지 않아 한 번만 알린다
      const told = rig.logs.filter((l) => l.includes("쓸 수 없다"));
      expect(told).toHaveLength(tokensDown ? 0 : 1);
    });
  });

  it("먼저 올라 있는 사본을 만난 뒤 다시 읽지 못하면 5초 뒤 다시 읽어 그것으로 봉인한다", async () => {
    const gh = new FakeGitHub(() => outsideNow());
    const inner = gh.fetch;
    let reads = Number.NEGATIVE_INFINITY;
    gh.fetch = (async (input, init) => {
      if ((init?.method ?? "GET") === "GET" && ++reads === 2)
        gh.readFailures = 1;
      return inner(input, init);
    }) as typeof fetch;
    const { rig, id } = await liveRig({ gh });
    await step(rig, CLOSES);
    const copy = gh.text("main", earlySealPath(id, 1));
    rig.store.setPendingSeal(null);
    // 첫 읽기에서 먼저 올라 있는 것을 알고, 둘째 읽기(다시 읽기)만 실패한다
    reads = 0;
    const t = CLOSES + 10;
    await step(rig, t);
    await step(rig, t + 1);
    expect(rig.store.pendingSeal()).toMatchObject({
      pushed: true,
      confirmed: false,
    });
    expect(gh.readFailures).toBe(0);
    await step(rig, t + 6);
    await step(rig, t + 7);
    expect(servedSeal(rig)).toBe(copy);
  });

  it.each([
    ["제때 올라 있던 사본으로 봉인한다", false],
    ["GitHub를 읽지 못하면 다시 읽어 그 사본으로 봉인한다", true],
  ])(
    "올리기 전에 뜬 백업(토큰만 남음)으로 기한 뒤 되살아나면 %s",
    async (_, down) => {
      const { rig, gh, id } = await liveRig();
      await rig.at(CLOSES);
      const text = rig.store.pendingSeal()?.text as string;
      await rig.engine.earlySealIdle();
      const copy = gh.text("main", earlySealPath(id, 1));
      rig.store.setPendingSeal({
        round: 1,
        text,
        pushed: false,
        confirmed: false,
      });
      if (down) gh.readFailures = Number.POSITIVE_INFINITY;
      await step(rig, DEADLINE + 1);
      expect(rig.store.lastSealed()).toBe(down ? 0 : 1);
      gh.readFailures = 0;
      await step(rig, DEADLINE + 7);
      expect(servedSeal(rig)).toBe(copy);
    },
  );

  it("올리기를 시작한 회차는 기한 뒤 GitHub를 읽지 못하면 무효로 닫지 않고 다시 읽는다", async () => {
    const { rig, gh } = await liveRig();
    gh.failures = Number.POSITIVE_INFINITY;
    await step(rig, CLOSES);
    gh.readFailures = Number.POSITIVE_INFINITY;
    await step(rig, DEADLINE);
    expect(rig.store.lastSealed()).toBe(0);
    expect(rig.logs.some((l) => l.includes("관측 전 사본을 읽지 못해"))).toBe(
      true,
    );
    gh.readFailures = 0;
    await step(rig, DEADLINE + 1);
    expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
  });
});

describe("시험 회차는 예전 순서", () => {
  it("봉인 파일을 먼저 공개하고 사본은 뒤에 올린다(무효가 늘지 않는다)", async () => {
    const { rig, gh, id } = await liveRig({ phase: "trial" });
    gh.failures = Number.POSITIVE_INFINITY;
    await rig.at(CLOSES);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(servedSeal(rig)).not.toBeNull();
    gh.failures = 0;
    await step(rig, CLOSES + 15);
    expect(gh.text("trial", earlySealPath(id, 1))).toBe(servedSeal(rig));
    await rig.finish(1);
    expect(rig.store.record(1)?.void).toBe(false);
  });

  it("되살아나 토큰을 새로 받은 회차는 먼저 올라 있는 사본을 고치지 않고 유효로 닫는다", async () => {
    const { rig, gh, id } = await liveRig({ phase: "trial" });
    const path = earlySealPath(id, 1);
    await rig.at(CLOSES - 1);
    const other = new GitHubAnchor(REPO, "test-token", gh.fetch);
    await other.earlySeal("trial", { path, text: "먼저 올린 사본" }, "사본");
    await step(rig, CLOSES);
    await step(rig, CLOSES + 15);
    await rig.finish(1);
    await rig.engine.earlySealIdle();
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(rig.store.record(1)?.void).toBe(false);
    expect(gh.text("trial", path)).toBe("먼저 올린 사본");
    expect(rig.engine.state().earlySealMissed).toEqual([1]);
  });

  it("drand가 지나 사본을 올리지 못한 회차는 올린 것으로 세지 않고 놓침으로 남긴다", async () => {
    const { rig, gh } = await liveRig({ phase: "trial" });
    gh.failures = Number.POSITIVE_INFINITY;
    await step(rig, CLOSES);
    gh.failures = 0;
    await step(rig, drawTimeOf(1) + 30);
    expect(rig.store.earlySealed()).toBe(1);
    expect(rig.engine.state().earlySealMissed).toEqual([1]);
  });
});

describe("시험 회차: 백업에서 되살린 서버", () => {
  const trialId = ledgerId(withPhase("trial"));
  const copyPath = (round: number) => earlySealPath(trialId, round);

  /**
   * 1회차 마감 전에 뜬 백업을 두고, 원래 서버가 `rounds`회차까지 돌린 뒤 멈춘 상황.
   * `restore(t)`가 시각 t에 그 백업으로 새 서버를 띄운다. `reads`는 새 서버가 읽은 사본의 회차들
   */
  const crashed = async (
    options: {
      rounds?: number;
      copies?: boolean;
      entry?: "before" | "after";
      /** 1회차를 시각 인증을 받지 못해 무효로 닫은 뒤에 백업을 뜬다 */
      voidFirst?: boolean;
      tsa?: boolean;
    } = {},
  ) => {
    const {
      rounds = 1,
      copies = true,
      entry,
      voidFirst = false,
      tsa = false,
    } = options;
    const first = await liveRig({ phase: "trial", tsa });
    const { gh } = first;
    if (entry === "before")
      await enter(first.rig, await player(), [1, 2, 3, 4, 5, 6]);
    if (voidFirst) {
      first.rig.log.failing = true;
      await first.rig.finish(1);
      await first.rig.engine.anchorIdle();
    }
    const { backup, rig } = await backUp(first.rig, {
      gh,
      phase: "trial",
      tsa,
    });
    if (entry === "after") await enter(rig, await player(), [1, 2, 3, 4, 5, 6]);
    if (!copies) gh.failures = Number.POSITIVE_INFINITY;
    for (let r = voidFirst ? 2 : 1; r <= rounds; r++) {
      await step(rig, roundTimes(SCHEDULE, r).closesAt);
      await rig.engine.anchorIdle();
      if (r < rounds) await rig.finish(r);
      // 앵커를 보내는 중이면 다음 사본이 뒤로 밀린다(운영은 1초 뒤 진행이 올린다)
      await rig.engine.anchorIdle();
    }
    detach(rig);
    rmSync(rig.dir, { recursive: true, force: true });
    gh.failures = 0;

    const reads: number[] = [];
    /** 새 서버가 사본을 읽은 시각(초) */
    const readAt: number[] = [];
    /** 사본 읽기 하나, 시각 인증 하나에 걸리는 시간(초) */
    const slow = { seconds: 0, tokens: 0, onRead: () => {} };
    /** 새 서버가 시각 인증을 받은 횟수 */
    const asked = { count: 0 };
    let clock: Rig["clock"] | undefined;
    const inner = gh.fetch;
    gh.fetch = (async (input, init) => {
      const found = /early-seals\/(\d+)\.json\?/.exec(
        decodeURIComponent(String(input)),
      );
      if (found && (init?.method ?? "GET") === "GET") {
        reads.push(Number(found[1]));
        readAt.push(outsideNow());
        slow.onRead();
        if (slow.seconds) clock?.advance(slow.seconds * 1000);
      }
      return inner(input, init);
    }) as typeof fetch;
    const restore = async (t: number) => {
      const out = await liveRig({
        gh,
        dir: backup,
        at: t,
        phase: "trial",
        tsa,
      });
      clock = out.rig.clock;
      const { log } = out.rig;
      const ask = log.log.bind(log);
      log.log = async (digest, options) => {
        asked.count++;
        if (slow.tokens) clock?.advance(slow.tokens * 1000);
        return ask(digest, options);
      };
      return out.rig;
    };
    return { gh, reads, readAt, slow, asked, restore };
  };
  const LATE = drawTimeOf(1) + 30;

  it.each([
    ["예측서가 있는", "before" as const],
    ["예측서가 없는", undefined],
  ])(
    "결과가 정해진 뒤 되살아나도 %s 회차를 제때 올린 사본으로 봉인한다(요청 한 번)",
    async (_, entry) => {
      const { gh, reads, restore } = await crashed(entry ? { entry } : {});
      const copy = gh.text("trial", copyPath(1));
      const rig = await restore(LATE);
      await step(rig, LATE);
      expect(servedSeal(rig)).toBe(copy);
      expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
      expect(rig.store.record(1)?.void).toBe(false);
      expect(rig.store.entries(1)).toHaveLength(entry ? 1 : 0);
      expect(reads).toEqual([1]);
      // 사본이 이미 있으니 「놓침」이 아니다
      expect(rig.store.earlySealed()).toBe(1);
      expect(rig.engine.state().earlySealMissed).toEqual([]);
    },
  );

  it("결과가 정해지기 전이라도 토큰을 끝내 받지 못하면 무효로 닫기 전에 사본을 본다", async () => {
    const { reads, restore } = await crashed();
    const rig = await restore(CLOSES + 60);
    rig.log.failing = true;
    await step(rig, CLOSES + 60);
    expect(reads).toEqual([]);
    await step(rig, CLOSES + 180);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES);
    expect(reads).toEqual([1]);
  });

  it("결과가 정해지기 전에 토큰을 새로 받으면 사본 대신 그 토큰으로 봉인한다", async () => {
    const { restore } = await crashed();
    const rig = await restore(CLOSES + 60);
    await step(rig, CLOSES + 60);
    expect(rig.store.seal(1)?.loggedAt).toBe(CLOSES + 60);
  });

  it("앞 회차가 무효로 닫혀도, 사본으로 봉인한 회차는 「놓침」으로 세지 않는다", async () => {
    // 1회차는 백업 뒤에 낸 예측서를 잃어 목록이 다르고, 2회차는 목록이 같다
    const { restore } = await crashed({ rounds: 2, entry: "after" });
    const rig = await restore(drawTimeOf(2) + 30);
    await step(rig, drawTimeOf(2) + 30);
    expect(rig.store.record(1)?.void).toBe(true);
    expect(rig.store.record(2)?.void).toBe(false);
    expect(rig.engine.state().earlySealMissed).toEqual([]);
    expect(rig.engine.state().voidRecent).toEqual([1]);
  });

  it("앞선 백업으로 되살아나도, 원래 서버가 무효로 닫은 회차는 같은 기록으로 다시 닫혀 앵커가 그대로 맞는다", async () => {
    const { gh, rig: first } = await liveRig({ phase: "trial" });
    await enter(first, await player(), [1, 2, 3, 4, 5, 6]);
    const { backup, rig: before } = await backUp(first, { gh, phase: "trial" });
    before.log.failing = true;
    await before.finish(1);
    await before.engine.anchorIdle();
    const head = Buffer.from(before.engine.head()).toString("hex");
    const seal = servedSeal(before);
    const anchor = gh.text("trial", anchorPath(trialId, 1));
    detach(before);
    rmSync(before.dir, { recursive: true, force: true });

    // 되살아난 서버에서는 시각 인증 기관이 답한다
    const { rig } = await liveRig({
      gh,
      dir: backup,
      at: LATE,
      phase: "trial",
    });
    await step(rig, LATE);
    await rig.engine.anchorIdle();
    expect(Buffer.from(rig.engine.head()).toString("hex")).toBe(head);
    expect(servedSeal(rig)).toBe(seal);
    expect(anchor).toBeDefined();
    expect(gh.text("trial", anchorPath(trialId, 1))).toBe(anchor);
    expect(rig.engine.state().anchorLag).toBe(0);
  });

  it("앞선 백업에 없는 예측서 때문에 기록이 앵커와 다르면, 앵커는 고치지 않고 멈추며 다음 회차는 사본까지 제때 올린다", async () => {
    const { gh, rig: first } = await liveRig({ phase: "trial" });
    const { backup, rig: before } = await backUp(first, { gh, phase: "trial" });
    await enter(before, await player(), [1, 2, 3, 4, 5, 6]);
    await before.finish(1);
    await before.engine.anchorIdle();
    const anchor = gh.text("trial", anchorPath(trialId, 1));
    detach(before);
    rmSync(before.dir, { recursive: true, force: true });

    const { rig } = await liveRig({
      gh,
      dir: backup,
      at: LATE,
      phase: "trial",
    });
    await step(rig, LATE);
    await rig.engine.anchorIdle();
    const calls = gh.calls;
    for (let t = 1; t <= 180; t++) await step(rig, LATE + t);
    await rig.engine.anchorIdle();
    // 1분마다 다시 보내지 않는다
    expect(gh.calls).toBe(calls);
    expect(gh.text("trial", anchorPath(trialId, 1))).toBe(anchor);
    expect(rig.logs.filter((l) => l.includes("앵커를 멈춘다"))).toHaveLength(1);
    expect(rig.logs.filter((l) => l.includes("다시 시도한다"))).toEqual([]);

    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    await step(rig, closes2);
    await step(rig, drawTimeOf(2));
    expect(rig.store.record(2)?.void).toBe(false);
    expect(gh.text("trial", copyPath(2))).toBe(servedSeal(rig, 2));
    expect(gh.text("trial", anchorPath(trialId, 2))).toBeUndefined();
    // 감시가 보는 숫자
    expect(rig.engine.state()).toMatchObject({ anchorLag: 2, earlySealLag: 0 });

    // 다시 띄우면 한 번 더 보내 보고 다시 멈춘다
    detach(rig);
    const now = Math.floor(rig.clock.now() / 1000);
    const { rig: again } = await liveRig({
      gh,
      dir: rig.dir,
      at: now,
      phase: "trial",
    });
    await step(again, now + 1);
    await again.engine.anchorIdle();
    const once = gh.calls;
    for (let t = 2; t <= 122; t += 5) await step(again, now + t);
    await again.engine.anchorIdle();
    expect(gh.calls).toBe(once);
    expect(again.logs.filter((l) => l.includes("앵커를 멈춘다"))).toHaveLength(
      1,
    );
  });

  it("앵커와 어긋난 채 이어 간 서버는 DB와 공개 장부 폴더를 함께 옮긴 뒤 앵커 사본으로 되돌린다", async () => {
    const { gh, rig: first } = await liveRig({ phase: "trial", tsa: true });
    const options = { gh, phase: "trial", tsa: true } as const;
    const { backup, rig: before } = await backUp(first, options);
    await enter(before, await player(), [1, 2, 3, 4, 5, 6]);
    await before.finish(1);
    await before.engine.anchorIdle();
    const head = Buffer.from(before.engine.head()).toString("hex");
    detach(before);
    rmSync(before.dir, { recursive: true, force: true });

    // 1회차 예측서를 잃은 백업으로 되살아나 두 회차를 더 닫는다. 2회차에만 예측서가 있다
    const { rig } = await liveRig({ ...options, dir: backup, at: LATE });
    await rig.finish(1);
    await enter(rig, await player(), [2, 3, 4, 5, 6, 7]);
    for (const round of [2, 3]) {
      await step(rig, roundTimes(SCHEDULE, round).closesAt);
      await rig.finish(round);
    }
    await rig.engine.anchorIdle();
    expect(rig.engine.state().anchorLag).toBe(3);
    expect(gh.text("trial", copyPath(2))).toBe(servedSeal(rig, 2));
    expect(gh.text("trial", copyPath(3))).toBe(servedSeal(rig, 3));
    detach(rig);

    const clone = mkdtempSync(join(tmpdir(), "stardraw-clone-"));
    for (const [path, text] of gh.files("trial")) {
      mkdirSync(dirname(join(clone, path)), { recursive: true });
      writeFileSync(join(clone, path), text);
    }
    const aside = mkdtempSync(join(tmpdir(), "stardraw-aside-"));
    const moveAside = (name: string) =>
      renameSync(join(backup, name), join(aside, name));
    const raw = (async (input: string | URL | Request) => {
      const [, branch, path] =
        /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/refs\/heads\/([^/]+)\/(.+)$/.exec(
          String(input),
        ) ?? [];
      const text = gh.text(branch as string, path as string);
      return new Response(text ?? "404", { status: text ? 200 : 404 });
    }) as typeof fetch;
    const restore = (from = clone) =>
      restoreFromAnchor({
        from,
        fetch: raw,
        out: join(backup, "stardraw.sqlite"),
        ledgerDir: join(backup, "ledger"),
        policy: { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
        pow: TEST_POW,
        beaconVerifier: () => true,
      });
    moveAside("stardraw.sqlite");
    await expect(restore()).rejects.toThrow("1회차 기록이 원본과 다르다");
    // 어긋난 폴더를 원본으로 주면 자기와는 같지만 앵커와 다르다
    await expect(restore(join(backup, "ledger"))).rejects.toThrow(
      "이 폴더의 1회차 기록이 앵커와 다르다",
    );
    moveAside("ledger");
    expect(await restore()).toMatchObject({ rounds: 1, head });

    // 어긋난 뒤의 회차는 다시 닫는다: 예측서가 있던 2회차는 무효, 없던 3회차는 올라 있는 사본 그대로 유효
    const { rig: back } = await liveRig({
      ...options,
      dir: backup,
      at: drawTimeOf(3) + 30,
    });
    await step(back, drawTimeOf(3) + 30);
    await back.engine.anchorIdle();
    expect(back.store.record(2)?.void).toBe(true);
    expect(back.store.record(3)?.void).toBe(false);
    expect(back.engine.state().anchorLag).toBe(0);
    const items = await checkLedger(back, gh);
    expect(items.anchor?.status).toBe("pass");
    expect(items["void-rounds"]).toMatchObject({
      status: "fail",
      detail: `2회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 trial/${copyPath(2)}). / 무효 1회: 2`,
    });
    for (const dir of [clone, aside])
      rmSync(dir, { recursive: true, force: true });
  });

  it("정식 회차에서 앵커가 멈춘 뒤에도 다음 회차는 사본을 확인하고 유효로 닫힌다", async () => {
    const { gh, rig: first, id } = await liveRig();
    const { backup, rig: before } = await backUp(first, { gh });
    await enter(before, await player(), [1, 2, 3, 4, 5, 6]);
    await before.finish(1);
    await before.engine.anchorIdle();
    detach(before);
    rmSync(before.dir, { recursive: true, force: true });

    const { rig } = await liveRig({ gh, dir: backup, at: LATE });
    await rig.finish(1);
    await rig.engine.anchorIdle();
    expect(rig.logs.filter((l) => l.includes("앵커를 멈춘다"))).toHaveLength(1);
    await rig.finish(2);
    expect(rig.store.record(2)?.void).toBe(false);
    expect(gh.text("main", earlySealPath(id, 2))).toBe(servedSeal(rig, 2));
    expect(gh.text("main", anchorPath(id, 2))).toBeUndefined();
  });

  describe("결과가 정해지기 전에 토큰도 사본도 받지 못하면", () => {
    const VOID_AT = CLOSES + 180;

    it("세 번만 읽고 결과가 정해지기 전에 무효로 닫는다. 10분이 지난 다음 회차는 다시 읽는다", async () => {
      const { gh, reads, asked, restore } = await crashed({ rounds: 2 });
      const rig = await restore(VOID_AT);
      rig.log.failing = true;
      gh.readFailures = Number.POSITIVE_INFINITY;
      for (const t of [0, 5, 10]) await step(rig, VOID_AT + t);
      expect(reads).toEqual([1, 1, 1]);
      // 사본을 다시 읽는 동안 시각 인증 기관에는 다시 묻지 않는다
      expect(asked.count).toBe(1);
      expect(rig.store.seal(1)?.loggedAt).toBe(0);
      gh.readFailures = 0;
      const closes2 = roundTimes(SCHEDULE, 2).closesAt;
      await step(rig, closes2 + 180);
      expect(rig.store.seal(2)?.loggedAt).toBe(closes2);
    });

    it("결과가 정해지기 전에 끝나지 않을 읽기는 시작하지 않고 바로 닫는다", async () => {
      const { reads, restore } = await crashed();
      const rig = await restore(drawTimeOf(1) - 10);
      rig.log.failing = true;
      await step(rig, drawTimeOf(1) - 10);
      expect(reads).toEqual([]);
      expect(rig.store.seal(1)?.loggedAt).toBe(0);
    });

    it("읽기가 실패했을 때 다시 읽으면 결과를 넘기게 되면, 기다리지 않고 바로 닫는다", async () => {
      const { gh, reads, slow, restore } = await crashed();
      const rig = await restore(drawTimeOf(1) - 11);
      rig.log.failing = true;
      gh.readFailures = Number.POSITIVE_INFINITY;
      slow.seconds = 10; // 요청 하나의 시간 상한
      await step(rig, drawTimeOf(1) - 11);
      expect(rig.clock.now()).toBeLessThan(drawTimeOf(1) * 1000);
      expect(reads).toEqual([1]);
      expect(rig.store.seal(1)?.loggedAt).toBe(0);
    });
  });

  it("사본이 없으면 시각 인증 기관에 묻지 않고 봉인 시각 0으로 무효로 닫는다(요청 한 번)", async () => {
    const { reads, asked, restore } = await crashed({ copies: false });
    const rig = await restore(LATE);
    await step(rig, LATE);
    expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
    expect(rig.store.record(1)?.void).toBe(true);
    expect(reads).toEqual([1]);
    expect(asked.count).toBe(0);
  });

  it("결과가 정해지기 전에 물은 토큰이 결과 뒤의 시각으로 오면 싣지 않고 봉인 시각 0으로 닫는다", async () => {
    const { slow, asked, restore } = await crashed({ copies: false });
    const rig = await restore(drawTimeOf(1) - 5);
    slow.tokens = 10;
    await step(rig, drawTimeOf(1) - 5);
    expect(asked.count).toBe(1);
    expect(rig.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
  });

  it("되살린 목록이 사본과 다르면 사본을 쓰지도 고치지도 않고 무효로 닫는다", async () => {
    const { gh, restore } = await crashed({ entry: "after" });
    const copy = gh.text("trial", copyPath(1));
    const rig = await restore(LATE);
    await step(rig, LATE);
    expect(rig.store.record(1)?.void).toBe(true);
    expect(rig.store.entries(1)).toHaveLength(0);
    expect(gh.text("trial", copyPath(1))).toBe(copy);
  });

  it.each([
    ["결과가 결정된 때", drawTimeOf(1)],
    ["마감 전", CLOSES - 1],
  ])(
    "사본의 봉인 시각이 %s이면 쓰지 않고 무효로 닫는다",
    async (_, loggedAt) => {
      const honest = await crashed();
      const file = JSON.parse(
        honest.gh.text("trial", copyPath(1)) as string,
      ) as SealFile;
      const { gh, restore } = await crashed({ copies: false });
      await new GitHubAnchor(REPO, "test-token", gh.fetch).earlySeal(
        "trial",
        {
          path: copyPath(1),
          text: `${JSON.stringify({ ...file, loggedAt })}\n`,
        },
        "사본",
      );
      const rig = await restore(LATE);
      await step(rig, LATE);
      expect(rig.store.seal(1)?.loggedAt).toBe(0);
      expect(rig.store.record(1)?.void).toBe(true);
    },
  );

  it("결과가 정해진 회차는 GitHub가 읽힐 때까지 간격을 5초에서 30초로 늘리며 다시 읽어 사본으로 봉인한다", async () => {
    const { gh, readAt, restore } = await crashed();
    const rig = await restore(LATE);
    gh.readFailures = 6;
    for (let t = 0; t <= 130; t++) await step(rig, LATE + t);
    expect(readAt.map((t) => t - LATE)).toEqual([0, 5, 15, 35, 65, 95, 125]);
    expect(rig.store.record(1)?.void).toBe(false);
  });

  it("다음 회차 마감 60초 전까지 읽지 못하면 무효로 닫고, 다음 회차는 제때 받은 토큰으로 봉인한다", async () => {
    const { gh, restore } = await crashed();
    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    const rig = await restore(closes2 - 200);
    gh.readFailures = Number.POSITIVE_INFINITY;
    for (let t = closes2 - 200; t < closes2 - 60; t++) await rig.at(t);
    expect(rig.store.lastSealed()).toBe(0);
    await rig.at(closes2 - 60);
    expect(rig.store.seal(1)?.loggedAt).toBe(0);
    expect(rig.store.record(1)?.void).toBe(true);
    await rig.at(closes2);
    expect(rig.store.seal(2)?.loggedAt).toBe(closes2);
  });

  it("밀린 회차를 기다리며 실패한 횟수는 다음 회차의 짧은 몫에서 빼지 않는다", async () => {
    const { gh, restore } = await crashed({ rounds: 2 });
    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    const rig = await restore(closes2 - 200);
    rig.log.failing = true;
    gh.readFailures = Number.POSITIVE_INFINITY;
    for (let t = closes2 - 200; t <= closes2; t++) await rig.at(t);
    expect(rig.store.record(1)?.void).toBe(true);
    gh.readFailures = 0;
    await step(rig, closes2 + 180);
    expect(rig.store.seal(2)?.loggedAt).toBe(closes2);
  });

  it("다음 회차 마감까지 60초가 남지 않았으면 5초 간격의 짧은 몫으로 읽는다", async () => {
    const { gh, reads, restore } = await crashed();
    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    const rig = await restore(closes2 - 30);
    gh.readFailures = 2;
    for (const t of [30, 25, 20]) await step(rig, closes2 - t);
    expect(reads).toEqual([1, 1, 1]);
    expect(rig.store.record(1)?.void).toBe(false);
  });

  it("한 번 읽히면 다음 실패의 간격은 다시 5초부터다", async () => {
    const { gh, reads, readAt, slow, restore } = await crashed({ rounds: 2 });
    const t = drawTimeOf(2) + 30;
    const rig = await restore(t);
    gh.readFailures = 2;
    // 1회차는 셋째에 읽히고, 이어서 읽는 2회차가 한 번 실패한다
    slow.onRead = () => {
      if (reads.length === 4) gh.readFailures = 1;
    };
    for (let s = 0; s <= 20; s++) await step(rig, t + s);
    expect(reads).toEqual([1, 1, 1, 2, 2]);
    expect(readAt.map((s) => s - t)).toEqual([0, 5, 15, 15, 20]);
  });

  it("실제 시각 인증 토큰으로 봉인한 사본도 살리고, 앞의 무효 회차부터 사슬·앵커까지 장부 검사를 통과한다", async () => {
    const { gh, restore } = await crashed({
      rounds: 2,
      voidFirst: true,
      tsa: true,
    });
    const copy = gh.text("trial", copyPath(2));
    const rig = await restore(drawTimeOf(2) + 30);
    await step(rig, drawTimeOf(2) + 30);
    await rig.engine.anchorIdle();
    expect(rig.store.record(1)?.void).toBe(true);
    expect(rig.store.record(2)?.void).toBe(false);
    expect(servedSeal(rig, 2)).toBe(copy);
    // 무효 회차가 있다는 주의 하나뿐이다
    const items = await checkLedger(rig, gh);
    expect(problems(items)).toEqual(["void-rounds warn: 무효 1회: 1"]);
    expect(items.timestamp?.status).toBe("pass");
    expect(items["trial-copies"]).toMatchObject({
      status: "pass",
      detail: "지금 사본 1회차가 봉인 파일과 같음",
    });
    expect(gh.text("trial", anchorPath(trialId, 2))).toBeDefined();
  });

  it("앞 회차를 기다리며 먼저 받은 토큰이 마감 전 시각이면 버리고, 다시 받아 새 회차를 유효로 봉인한다", async () => {
    const { gh, restore } = await crashed({ tsa: true });
    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    const rig = await restore(closes2);
    gh.readFailures = Number.POSITIVE_INFINITY;
    const slowClock = TSAS[0] as FakeTsa;
    slowClock.shift = -10;
    try {
      await step(rig, closes2);
      expect(rig.store.lastSealed()).toBe(0);
      for (let t = closes2 + 1; t <= closes2 + 20; t++) await step(rig, t);
    } finally {
      slowClock.shift = 0;
    }
    expect(rig.store.seal(2)?.loggedAt).toBe(closes2);
  });

  it("앞 회차가 끝내 닫히지 않는 동안 새 회차의 토큰은 결과가 정해질 때까지 기관마다 많아야 20번 묻는다", async () => {
    const { restore } = await crashed({ tsa: true });
    const closes2 = roundTimes(SCHEDULE, 2).closesAt;
    const rig = await restore(closes2);
    // 앞 회차를 DB에 적지 못해 진행이 매번 멈춘다
    rig.store.addSeal = () => {
      throw new Error("디스크가 가득 찼다");
    };
    const before = TSAS.map((t) => t.requests);
    for (const t of TSAS) t.shift = -1000;
    try {
      for (let t = closes2; t <= drawTimeOf(2) + 60; t++)
        await expect(rig.at(t)).rejects.toThrow("디스크가 가득 찼다");
    } finally {
      for (const t of TSAS) t.shift = 0;
    }
    expect(TSAS.map((t, i) => t.requests - (before[i] ?? 0))).toEqual([20, 20]);
  });

  describe("밀린 회차를 몰아 닫을 때", () => {
    const BACKLOG = 9;
    const NEXT = BACKLOG + 1;
    const nextCloses = roundTimes(SCHEDULE, NEXT).closesAt;
    /** 다음 회차 마감 순간에 되살아나 그 회차가 봉인될 때까지 1초마다 진행한다 */
    const catchUp = async (rig: Rig) => {
      while (rig.store.lastSealed() < NEXT) {
        const now = Math.floor(rig.clock.now() / 1000);
        if (now > drawTimeOf(NEXT)) break;
        await rig.at(now + 1);
      }
      await rig.engine.earlySealIdle();
      return rig.store.seal(NEXT)?.loggedAt ?? 0;
    };
    const voids = (rig: Rig) =>
      Array.from({ length: BACKLOG }, (_, i) => i + 1).filter(
        (r) => rig.store.record(r)?.void,
      );

    it("모두 사본으로 살리고, 읽기 요청은 회차마다 한 번이다", async () => {
      const { reads, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses);
      expect(await catchUp(rig)).toBe(nextCloses + 1);
      expect(voids(rig)).toEqual([]);
      expect(reads.filter((r) => r < NEXT)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9,
      ]);
    });

    it("GitHub가 5분 멈췄다 돌아오면 모두 살린다", async () => {
      const { gh, asked, restore } = await crashed({ rounds: BACKLOG });
      const back = drawTimeOf(BACKLOG) + 60;
      const rig = await restore(back);
      gh.readFailures = Number.POSITIVE_INFINITY;
      for (let t = 0; t < 300; t++) await rig.at(back + t);
      expect(rig.store.lastSealed()).toBe(0);
      // 모두 결과가 정해진 회차라 시각 인증 기관에 묻지 않는다
      expect(asked.count).toBe(0);
      gh.readFailures = 0;
      for (let t = 300; t <= 330; t++) await rig.at(back + t);
      expect(rig.store.lastSealed()).toBe(BACKLOG);
      expect(voids(rig)).toEqual([]);
    });

    it("GitHub가 응답 없이 멈춰 있어도 새 회차는 제때 먼저 받은 토큰으로 봉인한다(실패는 모두 합쳐 세 번)", async () => {
      const { gh, reads, slow, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses);
      gh.readFailures = Number.POSITIVE_INFINITY;
      slow.seconds = 10; // 요청 하나의 시간 상한
      expect(await catchUp(rig)).toBe(nextCloses + 1);
      expect(reads.filter((r) => r < NEXT)).toEqual([1, 1, 1]);
      expect(voids(rig)).toHaveLength(BACKLOG);
      expect(rig.store.record(NEXT)?.void ?? false).toBe(false);
    });

    it("GitHub가 느리기만 하면 60초를 쓴 뒤로는 읽지 않고 닫는다", async () => {
      const { reads, slow, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses);
      slow.seconds = 9;
      expect(await catchUp(rig)).toBe(nextCloses + 1);
      expect(reads.filter((r) => r < NEXT)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(voids(rig)).toEqual([8, 9]);
    });

    it("기관이 회차마다 10초씩 늦어 마감 때 닫을 회차가 남아 있어도, 새 회차는 마감 직후의 토큰으로 봉인한다", async () => {
      const { gh, slow, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses - 120);
      gh.readFailures = Number.POSITIVE_INFINITY;
      slow.tokens = 10;
      for (let t = 120; t > 60; t--) await rig.at(nextCloses - t);
      expect(rig.store.lastSealed()).toBe(0);
      const sealed = await catchUp(rig);
      // 이미 묻던 회차 하나와 새 회차의 요청 하나
      expect(sealed).toBeGreaterThan(nextCloses);
      expect(sealed).toBeLessThanOrEqual(nextCloses + 20);
      expect(voids(rig)).toHaveLength(BACKLOG);
    });

    it("밀린 동안 마감 전에 낸 예측은 새 회차 목록에 들지 않는다", async () => {
      const { gh, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses - 120);
      gh.readFailures = Number.POSITIVE_INFINITY;
      await rig.at(nextCloses - 120);
      await expect(
        enter(rig, await player(), [1, 2, 3, 4, 5, 6]),
      ).rejects.toMatchObject({ code: "early" });
      await rig.at(nextCloses);
      await catchUp(rig);
      expect(rig.store.entries(NEXT)).toHaveLength(0);
      expect(JSON.parse(servedSeal(rig, NEXT) ?? "")).toMatchObject({
        count: 0,
        registrationCount: 0,
      });
    });

    it("먼저 토큰을 받은 뒤 목록이 달라졌으면 그 토큰을 버리고 지금 목록으로 새로 받는다", async () => {
      const { gh, restore } = await crashed({ rounds: BACKLOG });
      const rig = await restore(nextCloses);
      gh.readFailures = Number.POSITIVE_INFINITY;
      await rig.at(nextCloses);
      expect(rig.store.lastSealed()).toBe(0);
      // 서버의 길로는 생기지 않는 일이라 DB에 바로 넣는다
      const { registration } = await entryFor(
        await player(),
        NEXT,
        [1, 2, 3, 4, 5, 6],
        rig.engine.head(),
      );
      if (!registration) throw new Error("등록이 없다");
      rig.store.addRegistration(NEXT, "ab".repeat(32), null, registration);
      expect(await catchUp(rig)).toBeGreaterThan(nextCloses + 1);
      expect(rig.store.record(NEXT)?.void ?? false).toBe(false);
    });
  });
});

describe("검사기로 정식 장부 검사(서버 → 앵커 저장소 → checkPublicLedger)", () => {
  it("제때 올린 회차는 통과, 사본을 못 올려 무효로 닫은 회차는 실패가 아니다", async () => {
    const { rig, gh, id } = await liveRig();
    await rig.finish(1);
    // 2회차: GitHub 쓰기가 기한까지 막혀 무효
    gh.failures = Number.POSITIVE_INFINITY;
    const closes2 = roundTimes(rig.engine.schedule(), 2).closesAt;
    const deadline2 = earlySealDeadline(rig.engine.schedule(), 2);
    for (let t = closes2; t <= deadline2; t += 5) await step(rig, t);
    gh.failures = 0;
    await rig.finish(2);
    await rig.finish(3);
    await rig.engine.anchorIdle();
    expect(rig.store.record(2)?.void).toBe(true);

    const byId = await checkLedger(rig, gh);
    expect(byId["early-seal"]).toMatchObject({ status: "pass" });
    expect(byId["early-seal"]?.detail).toContain(
      "사본 2회차 · 커밋 시각 2회차 확인",
    );
    expect(byId["github-activity"]).toMatchObject({ status: "pass" });
    expect(byId["void-rounds"]?.status).toBe("warn");
    expect(id).toHaveLength(16);

    // 쓰기가 막혔던 1회차 앵커는 3회차 마감 때 가장 먼저 올랐다. 그때에서 하루 뒤에 보면 하루 앞의 첫 push가 그것이다
    const unblocked = gh.activity.find(
      (a) =>
        a.ref === "refs/heads/main" &&
        a.at >= roundTimes(rig.engine.schedule(), 3).closesAt,
    );
    outsideNow = () => (unblocked?.at ?? 0) + 86400;
    const past = (await checkLedger(rig, gh))["anchor-past"];
    expect(past?.status).toBe("pass");
    expect(past?.detail).toMatch(
      /^main \S+ 목록의 1회차가 지금과 같음 \/ main \S+ 목록에는 기록이 없음$/,
    );
  });

  it("백업에서 되살아나 사본으로 봉인한 정식 회차는 모든 항목을 통과한다", async () => {
    const first = await liveRig({ tsa: true });
    const { gh, id } = first;
    const { backup, rig: before } = await backUp(first.rig, { gh, tsa: true });
    await step(before, CLOSES);
    const copy = gh.text("main", earlySealPath(id, 1));
    detach(before);
    const { rig } = await liveRig({
      gh,
      dir: backup,
      at: DEADLINE + 1,
      tsa: true,
    });
    await step(rig, DEADLINE + 1);
    expect(servedSeal(rig)).toBe(copy);
    await rig.at(drawTimeOf(1));
    await rig.engine.anchorIdle();
    expect(problems(await checkLedger(rig, gh))).toEqual([]);
  });
});
