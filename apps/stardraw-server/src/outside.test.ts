import {
  anchorCommitMessage,
  anchorPath,
  genesisAnchorFile,
  ledgerId,
  parseAnchorFile,
  type RekorEntryProof,
  type RoundRecord,
  recordHash,
  rekorRootLogVerifier,
  roundTimes,
  type TsaProof,
  toHex,
  tsaRootLogVerifier,
  verifyLedger,
} from "@game/stardraw-core";
import { FakeTsa } from "@game/stardraw-core/testing";
import { afterEach, describe, expect, it } from "vitest";

import { outsideConfig } from "./config";
import {
  AnchorExists,
  GitHubAnchor,
  type LogResult,
  RekorRootLog,
  TsaRootLog,
} from "./outside";
import {
  drawTimeOf,
  FakeGitHub,
  FakeRekor,
  makeRig,
  type Rig,
  readLedger,
  readSealLog,
  SCHEDULE,
  TEST_POW,
} from "./testing";

let rig: Rig | undefined;
afterEach(() => {
  rig?.close();
  rig = undefined;
});

/** 주소로 가짜 기관을 고른다 */
const fetchBy =
  (...fakes: FakeTsa[]): typeof fetch =>
  (input, init) => {
    const fake = fakes.find((f) => String(input) === f.authority.url);
    return fake
      ? fake.fetch(input, init)
      : Promise.reject(new Error("모르는 주소"));
  };

const env = (values: Record<string, string>) => (name: string) => values[name];

describe("바깥 기록 설정(outsideConfig)", () => {
  it("시각 인증: 기본은 DigiCert·Sectigo 두 곳 모두(docs/36 11-20), 단계와 상관없이 켠다", () => {
    const tsa = outsideConfig(env({})).tsa;
    expect(tsa?.authorities.map((a) => a.name)).toEqual([
      "digicert",
      "sectigo",
    ]);
    expect(tsa?.minValid).toBe(2);
    // 기관 하나가 없어지면 운영자가 1로 낮출 수 있다. 기관을 하나만 정하면 기본도 1
    expect(outsideConfig(env({ STARDRAW_TSA_MIN: "1" })).tsa?.minValid).toBe(1);
    expect(outsideConfig(env({ STARDRAW_TSA: "digicert" })).tsa?.minValid).toBe(
      1,
    );
    // FreeTSA(개인 운영)는 검사기가 믿지 않으므로 서버도 고를 수 없다
    expect(() =>
      outsideConfig(env({ STARDRAW_TSA: "digicert,freetsa" })),
    ).toThrow(/freetsa/);
    expect(outsideConfig(env({ STARDRAW_TSA: "off" })).tsa).toBeNull();
    expect(() =>
      outsideConfig(env({ STARDRAW_TSA: "digicert,example" })),
    ).toThrow(/example/);
    expect(() => outsideConfig(env({ STARDRAW_TSA_MIN: "3" }))).toThrow(
      /STARDRAW_TSA_MIN/,
    );
  });

  it("Rekor(꺼 둔 선택지): 시각 인증을 끈 때만, 열쇠를 고정한 로그만", () => {
    const off = { STARDRAW_TSA: "off" };
    expect(
      outsideConfig(
        env({ ...off, STARDRAW_REKOR_URL: "https://rekor.sigstage.dev" }),
      ).rekor,
    ).toEqual({ url: "https://rekor.sigstage.dev" });
    expect(() =>
      outsideConfig(
        env({ ...off, STARDRAW_REKOR_URL: "https://rekor.example" }),
      ),
    ).toThrow();
    expect(() =>
      outsideConfig(env({ STARDRAW_REKOR_URL: "https://rekor.sigstage.dev" })),
    ).toThrow(/STARDRAW_TSA=off/);
    expect(outsideConfig(env({})).rekor).toBeNull();
  });

  it("앵커: 저장소와 토큰이 둘 다 있을 때만", () => {
    expect(
      outsideConfig(
        env({
          STARDRAW_ANCHOR_REPO: "ybbarng/stardraw-ledger",
          STARDRAW_ANCHOR_TOKEN: "t",
        }),
      ).github,
    ).toEqual({ repo: "ybbarng/stardraw-ledger", token: "t" });
    expect(
      outsideConfig(env({ STARDRAW_ANCHOR_REPO: "ybbarng/stardraw-ledger" }))
        .github,
    ).toBeNull();
  });
});

describe("공개 시각 인증(가짜 기관)", () => {
  const authorities = (a: FakeTsa, b: FakeTsa) => [a.authority, b.authority];

  it("두 기관에 동시에 묻고, 장부의 증거를 검사기가 확인한다(가장 이른 시각이 봉인 시각)", async () => {
    let fakes: [FakeTsa, FakeTsa] | undefined;
    rig = await makeRig({
      rootLog: (_key, clock) => {
        const now = () => Math.floor(clock.now() / 1000);
        const a = new FakeTsa("tsa-a", now);
        const b = new FakeTsa("tsa-b", now);
        b.shift = 2;
        fakes = [a, b];
        return new TsaRootLog(authorities(a, b), 2, fetchBy(a, b));
      },
    });
    await rig.finish(1);
    const [a, b] = fakes as [FakeTsa, FakeTsa];
    const ledger = readLedger(rig.dir);
    const proof = readSealLog(rig.dir, 1) as TsaProof;
    expect(proof.tokens.map((t) => t.tsa)).toEqual(["tsa-a", "tsa-b"]);
    const record = ledger.records[0] as RoundRecord;
    expect(record.rootLoggedAt).toBe(proof.tokens[0]?.genTime);
    expect(record.void).toBe(false);

    const check = (p: TsaProof, minValid = 2) =>
      verifyLedger(
        ledger.genesis,
        ledger.records,
        ledger.tickets,
        ledger.registrations,
        {
          beaconVerifier: () => true,
          powParams: TEST_POW,
          rootLogVerifier: tsaRootLogVerifier(() => p, {
            minValid,
            authorities: authorities(a, b),
          }),
        },
      );
    expect((await check(proof)).problems).toEqual([]);
    // 늦은 쪽 토큰만 남기면 봉인 시각이 기록과 달라진다
    const later = { ...proof, tokens: proof.tokens.slice(1) };
    expect((await check(later, 1)).problems.map((p) => p.message)).toContain(
      "봉인 시각 증거(기관 토큰)가 이 봉인 값을 담고 있지 않습니다.",
    );
  });

  it("한 곳이 실패하거나 틀린 토큰을 주면 최소 수에 따라 다시 시도한다", async () => {
    const t = 1793324472; // 2026-10-30
    const a = new FakeTsa("tsa-a", () => t);
    const b = new FakeTsa("tsa-b", () => t + 1);
    const digest = new Uint8Array(32).fill(7);
    const logs: string[] = [];
    let now = 0;
    const two = new TsaRootLog(
      authorities(a, b),
      2,
      fetchBy(a, b),
      (m) => logs.push(m),
      () => now,
    );
    b.status = 503;
    expect(await two.log(digest)).toBeNull();
    b.status = 200;
    b.wrongImprint = true;
    now += 15_000;
    expect(await two.log(digest)).toBeNull();
    expect(logs.join("\n")).toMatch(/tsa-b 시각 인증 실패: HTTP 503/);
    expect(logs.join("\n")).toMatch(/tsa-b 시각 인증 토큰 확인 실패/);
    // 한 곳이면 되는 설정은 a만으로 성공
    const one = new TsaRootLog(authorities(a, b), 1, fetchBy(a, b));
    const got = (await one.log(digest)) as LogResult;
    expect(got.loggedAt).toBe(t);
    expect((got.proof as TsaProof).tokens.map((k) => k.tsa)).toEqual(["tsa-a"]);
    b.wrongImprint = false;
    now += 15_000;
    expect((await two.log(digest))?.loggedAt).toBe(t);
    expect(() => new TsaRootLog(authorities(a, b), 3)).toThrow();
  });

  it("받은 토큰은 들고 모자란 기관에만 15초 간격으로 다시 묻고, 기한 직전에는 한 곳으로 봉인한다(D8)", async () => {
    const t = 1793324472;
    const a = new FakeTsa("tsa-a", () => t);
    const b = new FakeTsa("tsa-b", () => t + 1);
    const asked: string[] = [];
    const fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      asked.push(String(input));
      return fetchBy(a, b)(input, init);
    }) as typeof globalThis.fetch;
    let now = 0;
    const log = new TsaRootLog(
      authorities(a, b),
      2,
      fetch,
      () => {},
      () => now,
    );
    const digest = new Uint8Array(32).fill(9);
    b.status = 503;
    expect(await log.log(digest)).toBeNull();
    expect(asked).toEqual([a.authority.url, b.authority.url]);
    // 15초 안에는 아무에게도 다시 묻지 않는다
    expect(await log.log(digest)).toBeNull();
    expect(asked).toHaveLength(2);
    // 15초 뒤에는 모자란 b에게만 묻는다(a 토큰은 들고 있다)
    now += 15_000;
    expect(await log.log(digest)).toBeNull();
    expect(asked.slice(2)).toEqual([b.authority.url]);
    // 앞 회차가 밀려 다른 봉인 값을 번갈아 물어도 받아 둔 a 토큰은 잊지 않는다
    expect(await log.log(new Uint8Array(32).fill(8))).toBeNull();
    asked.pop();
    asked.pop();
    // 기한 직전: 한 곳(a)으로 봉인한다
    const last = (await log.log(digest, { lastChance: true })) as LogResult;
    expect((last.proof as TsaProof).tokens.map((k) => k.tsa)).toEqual([
      "tsa-a",
    ]);
    expect(asked).toHaveLength(3);
    // 기한 직전이어도 한 곳도 없으면 봉인하지 않는다
    const none = new TsaRootLog(
      authorities(a, b),
      2,
      fetch,
      () => {},
      () => 0,
    );
    a.status = 503;
    expect(await none.log(digest, { lastChance: true })).toBeNull();
  });

  it("받아 둔 증명은 모든 토큰이 이 봉인 값에 맞고 적힌 봉인 시각이 가장 이른 토큰과 같을 때만 쓸 수 있다", async () => {
    const t = 1793324472;
    const a = new FakeTsa("tsa-a", () => t);
    const b = new FakeTsa("tsa-b", () => t + 1);
    const digest = new Uint8Array(32).fill(7);
    const log = new TsaRootLog(authorities(a, b), 2, fetchBy(a, b));
    const got = (await log.log(digest)) as LogResult;
    const { tokens } = got.proof as TsaProof;
    const withTokens = (list: unknown): LogResult => ({
      loggedAt: t,
      proof: { kind: "tsa", tokens: list },
    });
    expect(await log.verify(digest, got)).toBe(true);
    // 기한이 다 돼 한 곳으로 봉인한 것도 검사기가 유효로 보는 증명이다
    expect(await log.verify(digest, withTokens(tokens.slice(0, 1)))).toBe(true);

    const other = (await log.log(new Uint8Array(32).fill(8))) as LogResult;
    const mixed = [tokens[0], (other.proof as TsaProof).tokens[1]];
    for (const [why, result] of [
      ["다른 봉인 값의 토큰", other],
      ["틀린 토큰이 섞임", withTokens(mixed)],
      ["읽을 수 없는 토큰", withTokens([{ ...tokens[0], token: "%" }])],
      ["토큰 없음", withTokens([])],
      ["봉인 시각이 다름", { ...got, loggedAt: t + 1 }],
      ["증명 없음", { loggedAt: t, proof: null }],
      ["다른 증명", { loggedAt: t, proof: { kind: "local", tokens } }],
    ] as [string, LogResult][])
      expect(await log.verify(digest, result), why).toBe(false);
    const alone = new TsaRootLog([a.authority], 1, fetchBy(a));
    expect(await alone.verify(digest, got), "믿지 않는 기관").toBe(false);
  });

  it("기한(마감 3분 뒤)까지 못 받으면 무효로 닫고, drand보다 늦은 시각이면 무효다", async () => {
    let fake: FakeTsa | undefined;
    const warnings: string[] = [];
    rig = await makeRig({
      rootLog: (_key, clock) => {
        fake = new FakeTsa("tsa-a", () => Math.floor(clock.now() / 1000));
        fake.status = 503;
        return new TsaRootLog([fake.authority], 1, fake.fetch, (message) =>
          warnings.push(message),
        );
      },
    });
    await rig.finish(1);
    expect(readLedger(rig.dir).records[0]?.void).toBe(true);
    // 감시가 볼 수 있게 상태에 무효 회차가 남는다(D10)
    expect(rig.engine.state().voidRecent).toEqual([1]);
    expect(rig.logs.join("\n")).toMatch(/무효로 닫는다/);
    // 토큰은 오지만 시각이 drand 뒤
    const f = fake as FakeTsa;
    f.status = 200;
    f.shift = 3600;
    await rig.finish(2);
    const r2 = readLedger(rig.dir).records[1] as RoundRecord;
    expect(r2.void).toBe(true);
    // 쓸 수 없는 토큰은 싣지 않고, 까닭을 적는다
    expect(r2.rootLoggedAt).toBe(0);
    expect(rig.store.seal(2)?.log).toBeNull();
    expect(warnings.filter((w) => w.includes("쓰지 않는다"))).toContain(
      "tsa-a 시각 인증이 마감과 결과 결정 사이의 시각이 아니라 쓰지 않는다(마감 3600초 뒤)",
    );
  });

  it("결과가 정해진 뒤에야 진행이 돌아도, 그 전에 한 곳에서 받아 둔 토큰으로 봉인하고 새로 묻지 않는다", async () => {
    let asked = 0;
    rig = await makeRig({
      rootLog: (_key, clock) => {
        const now = () => Math.floor(clock.now() / 1000);
        const a = new FakeTsa("tsa-a", now);
        const b = new FakeTsa("tsa-b", now);
        b.status = 503;
        const inner = fetchBy(a, b);
        return new TsaRootLog(authorities(a, b), 2, (input, init) => {
          asked++;
          return inner(input, init);
        });
      },
    });
    const { closesAt } = roundTimes(SCHEDULE, 1);
    await rig.at(closesAt);
    expect(rig.store.lastSealed()).toBe(0);
    expect(asked).toBe(2);
    await rig.at(drawTimeOf(1) + 30);
    expect(asked).toBe(2);
    expect(rig.store.seal(1)?.loggedAt).toBe(closesAt);
    expect(rig.store.record(1)?.void).toBe(false);
  });

  describe("기관의 시계가 서버보다 늦어 마감 전 시각이 찍히면", () => {
    const { closesAt } = roundTimes(SCHEDULE, 1);
    /** 두 기관의 시계를 옮기고(초) 마감부터 결과가 정해진 뒤까지 1초마다 진행한다. 물은 때(마감에서 몇 초 뒤)를 돌려준다 */
    const close = async (shiftA: number, shiftB: number) => {
      const asked: Record<string, number[]> = { "tsa-a": [], "tsa-b": [] };
      const warnings: string[] = [];
      const made = await makeRig({
        rootLog: (_key, clock) => {
          const now = () => Math.floor(clock.now() / 1000);
          const a = new FakeTsa("tsa-a", now);
          const b = new FakeTsa("tsa-b", now);
          a.shift = shiftA;
          b.shift = shiftB;
          const inner = fetchBy(a, b);
          return new TsaRootLog(
            authorities(a, b),
            2,
            (input, init) => {
              const name = new URL(String(input)).host.split(".")[0] as string;
              asked[name]?.push(now() - closesAt);
              return inner(input, init);
            },
            (message) => warnings.push(message),
            () => clock.now(),
          );
        },
      });
      rig = made;
      for (let t = closesAt; t <= drawTimeOf(1) + 30; t++) await made.at(t);
      return { asked, warnings, made };
    };

    it("그 토큰은 버리고 그 기관에만 15초 뒤 다시 물어, 마감 뒤 시각으로 봉인한다", async () => {
      const { asked, warnings, made } = await close(-20, 0);
      expect(asked).toEqual({ "tsa-a": [0, 15, 30], "tsa-b": [0] });
      expect(made.store.seal(1)?.loggedAt).toBe(closesAt);
      expect(made.store.record(1)?.void).toBe(false);
      expect(warnings[0]).toBe(
        "tsa-a 시각 인증이 마감과 결과 결정 사이의 시각이 아니라 쓰지 않는다(마감 20초 전)",
      );
    });

    it("한 기관이 끝까지 마감 전 시각만 주면 기한 직전에 다른 기관의 토큰만으로 봉인한다", async () => {
      const { made } = await close(-3600, 0);
      expect(made.store.seal(1)).toMatchObject({
        loggedAt: closesAt,
        log: { tokens: [{ tsa: "tsa-b" }] },
      });
      expect(made.store.record(1)?.void).toBe(false);
    });

    it("두 기관 모두 끝까지 마감 전 시각만 주면 기한까지 15초마다 한 번씩만 묻고 봉인 시각 0으로 무효로 닫는다", async () => {
      const { asked, made } = await close(-3600, -3600);
      const every15 = Array.from({ length: 13 }, (_, i) => i * 15);
      expect(asked).toEqual({ "tsa-a": every15, "tsa-b": every15 });
      expect(made.store.seal(1)).toMatchObject({ loggedAt: 0, log: null });
      expect(made.store.record(1)?.void).toBe(true);
    });
  });
});

describe("Rekor 투명성 로그(꺼 둔 선택지, 가짜 Rekor)", () => {
  it("봉인 값을 올리고, 장부의 증거로 검사기가 확인한다(시각을 바꾸면 드러난다)", async () => {
    let rekor: FakeRekor | undefined;
    rig = await makeRig({
      rootLog: (serverKey, clock) => {
        rekor ??= undefined;
        return {
          log: async (digest) => {
            rekor ??= await FakeRekor.create(() =>
              Math.floor(clock.now() / 1000),
            );
            return new RekorRootLog(rekor.log, serverKey, rekor.fetch).log(
              digest,
            );
          },
          held: () => null,
          verify: async () => false,
        };
      },
    });
    await rig.finish(1);
    const ledger = readLedger(rig.dir);
    const proof = readSealLog(rig.dir, 1) as RekorEntryProof;
    expect(proof.kind).toBe("rekor");
    expect(ledger.records[0]?.rootLoggedAt).toBe(proof.integratedTime);

    const check = (p: RekorEntryProof) =>
      verifyLedger(
        ledger.genesis,
        ledger.records,
        ledger.tickets,
        ledger.registrations,
        {
          beaconVerifier: () => true,
          powParams: TEST_POW,
          rootLogVerifier: rekorRootLogVerifier(() => p, {
            serverPublicKey: rig?.serverKey.publicKey as Uint8Array,
            logs: [(rekor as FakeRekor).log],
          }),
        },
      );
    expect((await check(proof)).problems).toEqual([]);
    const moved = { ...proof, integratedTime: proof.integratedTime - 1 };
    expect((await check(moved)).problems.map((p) => p.message)).toContain(
      "봉인 시각 증거(기관 토큰)가 이 봉인 값을 담고 있지 않습니다.",
    );
  });

  it("Rekor가 실패하거나 응답이 틀리면 장부에 남기지 않고 다시 시도한다", async () => {
    const rekor = await FakeRekor.create(() => 1);
    rig = await makeRig();
    const log = new RekorRootLog(rekor.log, rig.serverKey, rekor.fetch);
    const digest = new Uint8Array(32).fill(7);
    rekor.status = 500;
    expect(await log.log(digest)).toBeNull();
    rekor.status = 201;
    rekor.tamperSet = true;
    expect(await log.log(digest)).toBeNull();
    rekor.tamperSet = false;
    const got = (await log.log(digest)) as LogResult;
    expect(got.loggedAt).toBe(1);
    // 전에 받아 둔 증명을 다시 볼 때도 같은 규칙이다
    expect(await log.verify(digest, got)).toBe(true);
    expect(await log.verify(new Uint8Array(32).fill(8), got)).toBe(false);
    expect(await log.verify(digest, { ...got, loggedAt: 2 })).toBe(false);
    expect(await log.verify(digest, { loggedAt: 1, proof: null })).toBe(false);
  });

  it("공개 열쇠를 고정해 두지 않은 주소는 쓰지 않는다", async () => {
    rig = await makeRig();
    expect(
      () => new RekorRootLog("https://rekor.example", rig?.serverKey as never),
    ).toThrow();
  });
});

describe("GitHub 앵커(가짜 GitHub)", () => {
  const entry = {
    ledger: "0123456789abcdef",
    round: 3,
    record: "ab".repeat(32),
    seal: "-",
  };
  const anchorOf = (gh: FakeGitHub) =>
    new GitHubAnchor("ybbarng/stardraw-ledger", "test-token", gh.fetch);

  /** main만 있는 저장소(처음 일정표를 남긴 뒤) */
  const started = async () => {
    const gh = new FakeGitHub();
    await anchorOf(gh).anchorGenesis(SCHEDULE);
    return gh;
  };
  const mirror = (round: number) => [
    {
      path: `ledgers/${entry.ledger}/ledger/rounds/00000${round}.json`,
      text: `{"r":${round}}\n`,
    },
    {
      path: `ledgers/${entry.ledger}/ledger/head.json`,
      text: `{"rounds":${round}}\n`,
    },
  ];

  it("앵커 파일만이면 Contents API 한 번으로 커밋하고, 이미 같은 내용이 있으면 성공으로 본다", async () => {
    const gh = await started();
    const anchor = anchorOf(gh);
    const calls = gh.calls;
    await anchor.anchor(entry, "main");
    expect(gh.calls - calls).toBe(1);
    const path = anchorPath(entry.ledger, 3);
    expect(parseAnchorFile(gh.text("main", path) ?? "")).toEqual(entry);
    expect(gh.sawAuth).toBe(true);
    await anchor.anchor(entry, "main"); // 응답을 잃고 다시 보낸 경우
    await expect(
      anchor.anchor({ ...entry, record: "cd".repeat(32) }, "main"),
    ).rejects.toThrow(AnchorExists);
  });

  it("앵커 파일이 없는데 GitHub가 거절하면(브랜치가 옮겨지는 사이 등) 다른 내용이 있다는 오류가 아니라 다시 보낼 오류다", async () => {
    const refusing: typeof fetch = async (_, init) =>
      new Response("{}", { status: init?.method === "PUT" ? 409 : 404 });
    const err = await new GitHubAnchor("a/b", "test-token", refusing)
      .anchor(entry, "main")
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(AnchorExists);
  });

  it.each([401, 403, 429])(
    "GitHub가 HTTP %i로 막으면 다른 내용이 있다는 오류가 아니라 다시 보낼 오류다",
    async (status) => {
      const blocked: typeof fetch = async () => new Response("{}", { status });
      const anchor = new GitHubAnchor("a/b", "test-token", blocked);
      for (const files of [[], mirror(3)]) {
        const err = await anchor
          .anchor(entry, "main", files)
          .catch((e: unknown) => e);
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(AnchorExists);
      }
    },
  );

  it("장부 사본을 주면 앵커 파일과 함께 커밋 하나에 담고(API 5번), 없는 브랜치는 main에서 만든다", async () => {
    const gh = await started();
    const anchor = anchorOf(gh);
    const calls = gh.calls;
    await anchor.anchor(entry, "trial", mirror(3));
    // 앵커 파일 확인, 브랜치 끝(없음 → main), 트리, 커밋, 브랜치 만들기
    expect(gh.calls - calls).toBe(6);
    const last = gh.commits.at(-1);
    expect(last?.branch).toBe("trial");
    expect(last?.message).toBe(anchorCommitMessage(entry));
    expect(last?.paths.sort()).toEqual(
      [anchorPath(entry.ledger, 3), ...mirror(3).map((f) => f.path)].sort(),
    );
    expect(gh.text("trial", mirror(3)[0]?.path ?? "")).toBe('{"r":3}\n');
    expect(gh.text("trial", "genesis.txt")).toBeDefined(); // main에서 갈라졌다
    expect(gh.text("main", anchorPath(entry.ledger, 3))).toBeUndefined();

    const next = { ...entry, round: 4 };
    const before = gh.calls;
    await anchor.anchor(next, "trial", mirror(4));
    expect(gh.calls - before).toBe(5);
    expect(gh.commits.at(-1)?.paths).toHaveLength(3);
  });

  it("앵커 파일이 이미 같은 내용이면(같은 커밋에 사본도 들어갔다) 다시 커밋하지 않고, 다른 내용이면 던진다", async () => {
    const gh = await started();
    const anchor = anchorOf(gh);
    await anchor.anchor(entry, "main", mirror(3));
    const commits = gh.commits.length;
    await anchor.anchor(entry, "main", mirror(3));
    expect(gh.commits.length).toBe(commits);
    await expect(
      anchor.anchor({ ...entry, record: "cd".repeat(32) }, "main", mirror(3)),
    ).rejects.toThrow(AnchorExists);
  });

  it("지난 회차 사본은 바뀐 것이 없으면 커밋하지 않고, 트리를 못 만들면 던진다", async () => {
    const gh = await started();
    const anchor = anchorOf(gh);
    await anchor.mirror("main", mirror(1), "채우기");
    const commits = gh.commits.length;
    await anchor.mirror("main", mirror(1), "채우기");
    expect(gh.commits.length).toBe(commits);
    gh.treeFailures = 1;
    await expect(anchor.mirror("main", mirror(2), "채우기")).rejects.toThrow(
      /git\/trees HTTP 500/,
    );
  });

  it("처음 일정표는 main의 genesis.txt에 한 번, 다른 장부가 있으면 거절(다시 시작하지 않는다)", async () => {
    const gh = new FakeGitHub();
    const anchor = anchorOf(gh);
    const genesis = {
      ...SCHEDULE,
      entries: SCHEDULE.entries.map((e) => ({ ...e, phase: "trial" as const })),
    };
    await anchor.anchorGenesis(genesis);
    expect(gh.text("main", "genesis.txt")).toBe(genesisAnchorFile(genesis));
    await anchor.anchorGenesis(genesis);
    await expect(
      anchor.anchorGenesis({ ...genesis, epoch: genesis.epoch + 3600 }),
    ).rejects.toThrow(AnchorExists);
  });

  it("앵커 저장소에 다른 장부의 처음 일정표가 있으면 서버는 앵커를 멈추고 한 번만 알린다(회차 진행은 막지 않는다)", async () => {
    const gh = new FakeGitHub();
    await anchorOf(gh).anchorGenesis({
      ...SCHEDULE,
      epoch: SCHEDULE.epoch + 3600,
    });
    const first = gh.text("main", "genesis.txt");
    rig = await makeRig({ anchor: anchorOf(gh) });
    await rig.finish(1);
    await rig.engine.anchorIdle();
    await rig.finish(2);
    await rig.engine.anchorIdle();
    expect(rig.logs.filter((l) => l.includes("다른 내용"))).toHaveLength(1);
    expect(gh.text("main", "genesis.txt")).toBe(first);
    expect(rig.engine.state()).toMatchObject({ records: 2, anchorLag: 2 });
  });

  it("서버는 처음 일정표와 닫힌 회차를 차례로 남기고, 실패하면 1분 뒤 그 회차부터 다시 보낸다(회차 진행은 막지 않는다)", async () => {
    const gh = new FakeGitHub();
    gh.failures = Number.POSITIVE_INFINITY; // GitHub가 멈춰 있다
    rig = await makeRig({ anchor: anchorOf(gh) });
    await rig.finish(1);
    await rig.engine.anchorIdle();
    expect(rig.store.genesisAnchored()).toBe(false);
    expect(rig.store.anchored()).toBe(0);
    await rig.finish(2); // 앵커 실패와 상관없이 다음 회차도 닫힌다
    await rig.engine.anchorIdle();
    expect(rig.engine.state().records).toBe(2);
    const calls = gh.calls;
    await rig.at(rig.engine.now() + 30);
    await rig.engine.anchorIdle();
    expect(gh.calls).toBe(calls); // 1분이 지나기 전에는 다시 보내지 않는다
    gh.failures = 0; // 되살아났다
    await rig.at(rig.engine.now() + 31);
    await rig.engine.anchorIdle();
    expect(rig.store.genesisAnchored()).toBe(true);
    expect(rig.store.anchored()).toBe(2);
    const id = ledgerId(rig.engine.genesis);
    const record2 = rig.store.record(2);
    // 단계가 없는 일정표의 회차는 main
    expect(
      parseAnchorFile(gh.text("main", anchorPath(id, 2)) ?? "")?.record,
    ).toBe(toHex(recordHash(record2 as never)));
  });
});
