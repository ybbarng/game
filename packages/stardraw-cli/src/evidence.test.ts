import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  closeRound,
  earlySealPath,
  genesisHash,
  ledgerId,
  roundTimes,
  type Schedule,
  sealDigest,
  sealImprint,
  toHex,
  voidRoundsItem,
} from "@game/stardraw-core";
import { FakeTsa } from "@game/stardraw-core/testing";
import { afterEach, describe, expect, it } from "vitest";

import { folderEarlySealSource, SEEN_FILE, watchOnce } from "./evidence";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const seal = (round: number, digest: string, tokens = true) =>
  `${JSON.stringify({
    v: 1,
    round,
    digest,
    loggedAt: tokens ? 1793327710 : 0,
    log: tokens
      ? { kind: "tsa", tokens: [{ tsa: "digicert", genTime: 1793327710 }] }
      : null,
  })}\n`;

/** 서버 흉내: head.json의 sealed와 봉인 파일들 */
function server(state: { sealed: number; files: Map<number, string> }) {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.endsWith("/ledger/head.json"))
      return new Response(JSON.stringify({ sealed: state.sealed }));
    const m = /\/ledger\/seals\/(\d{6})\.json$/.exec(url);
    const text = m ? state.files.get(Number(m[1])) : undefined;
    return text === undefined
      ? new Response("없음", { status: 404 })
      : new Response(text);
  }) as typeof fetch;
}

describe("추첨 전 봉인 증거 모으기(watch)", () => {
  it("처음엔 막 봉인한 회차부터, 그 뒤로는 새 회차를 차례로 받아 두고, 서버가 파일을 바꾸면 따로 둔다", async () => {
    const out = mkdtempSync(join(tmpdir(), "stardraw-ev-"));
    dirs.push(out);
    const state = {
      sealed: 3,
      files: new Map([
        [3, seal(3, "aa")],
        [4, seal(4, "bb")],
        [5, seal(5, "cc", false)],
      ]),
    };
    expect(await watchOnce("", out, server(state))).toEqual([
      "3회 봉인 받음(시각 인증 digicert)",
    ]);
    state.sealed = 5;
    expect(await watchOnce("", out, server(state))).toEqual([
      "4회 봉인 받음(시각 인증 digicert)",
      "5회 봉인 받음(시각 인증 없음 — 이 회차는 무효로 닫힙니다)",
    ]);
    expect(readdirSync(out).sort()).toEqual([
      "000003.json",
      "000004.json",
      "000005.json",
    ]);

    // 추첨 뒤에 서버가 4회 봉인 파일에서 토큰을 빼면 따로 남기고 알린다
    state.files.set(4, seal(4, "bb", false));
    const changed = await watchOnce("", out, server(state));
    expect(changed).toHaveLength(1);
    expect(changed[0]).toContain(
      "주의: 4회 봉인 파일이 전에 받은 것과 다릅니다",
    );
    expect(readdirSync(out)).toContain("000004.1.json");

    // 증거 폴더로 읽으면 회차마다 받아 둔 파일이 나온다
    const source = folderEarlySealSource(out);
    const times = (await source(4)).map((f) =>
      typeof f === "string" ? f : f.loggedAt,
    );
    expect(times.sort()).toEqual([0, 1793327710]);
    expect(await source(9)).toEqual([]);

    // 읽을 수 없게 된 파일은 없는 것으로 넘기지 않는다
    writeFileSync(join(out, "000008.json"), "{");
    expect(await folderEarlySealSource(out)(8)).toEqual(["malformed"]);
  });

  it("받아 둔 파일이 적은 회차나 봉인 값이 틀려도 무효 회차의 증거로 토큰을 본다", async () => {
    const schedule: Schedule = {
      epoch: 1793321700,
      entries: [
        {
          fromRound: 1,
          length: 3600,
          closeMargin: 5,
          powTarget: 2 ** 31,
          registerPowTarget: 2 ** 31,
          phase: "trial",
        },
      ],
    };
    const voided = closeRound({
      schedule,
      round: 1,
      prev: genesisHash(schedule),
      tickets: [],
      rootLoggedAt: 0,
      beacon: null,
    });
    const genTime = roundTimes(schedule, 1).closesAt + 10;
    const tsa = new FakeTsa("tsa-a", () => genTime);
    const token = Buffer.from(
      tsa.stamp(sealImprint(sealDigest(voided)), genTime),
    ).toString("base64");
    const file = {
      v: 1,
      round: 1,
      digest: toHex(sealDigest(voided)),
      loggedAt: genTime,
      log: { kind: "tsa", tokens: [{ tsa: "tsa-a", genTime, token }] },
    };
    const out = mkdtempSync(join(tmpdir(), "stardraw-ev-"));
    dirs.push(out);
    for (const changed of [{}, { round: 9 }, { digest: "모름" }]) {
      writeFileSync(
        join(out, "000001.json"),
        `${JSON.stringify({ ...file, ...changed })}\n`,
      );
      const item = await voidRoundsItem([voided], [[]], schedule, {
        earlySeals: folderEarlySealSource(out),
        tsaAuthorities: [tsa.authority],
      });
      expect([item.status, item.detail], JSON.stringify(changed)).toEqual([
        "fail",
        "1회: 결과 결정 전에 찍힌 맞는 시각 인증이 있는데 무효로 닫혔습니다. / 무효 1회: 1",
      ]);
    }
  });
});

describe("관측 전 사본도 받아 두기(docs/36 11-51)", () => {
  const schedule: Schedule = {
    epoch: 1793321700,
    entries: [
      {
        fromRound: 1,
        length: 3600,
        closeMargin: 5,
        powTarget: 2 ** 31,
        registerPowTarget: 2 ** 31,
        phase: "live",
      },
    ],
  };
  const id = ledgerId(schedule);
  const REPO = "ybbarng/stardraw-ledger";

  it("서버가 봉인한 다음 회차의 사본까지 main에서 찾아 받아 두고, 처음 본 시각을 남긴다", async () => {
    const out = mkdtempSync(join(tmpdir(), "stardraw-ev-"));
    dirs.push(out);
    const copies = new Map<string, string>([
      // 서버는 2회까지 봉인했고, 3회 사본은 공개 전에 먼저 올랐다
      [earlySealPath(id, 2), seal(2, "bb")],
      [earlySealPath(id, 3), seal(3, "cc")],
    ]);
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/ledger/genesis.json"))
        return Response.json({ v: 1, schedule });
      if (url.endsWith("/ledger/head.json"))
        return Response.json({ sealed: 2 });
      if (url.endsWith("/ledger/seals/000002.json"))
        return new Response(seal(2, "bb"));
      const prefix = `https://raw.githubusercontent.com/${REPO}/refs/heads/main/`;
      const text = url.startsWith(prefix)
        ? copies.get(url.slice(prefix.length))
        : undefined;
      return text === undefined
        ? new Response("없음", { status: 404 })
        : new Response(text);
    }) as typeof fetch;
    const now = () => new Date("2026-11-03T09:55:04Z");
    expect(
      await watchOnce("", out, fetchFn, { anchorRepo: REPO, now }),
    ).toEqual([
      "2회 봉인 받음(시각 인증 digicert)",
      "2회 관측 전 사본 봄(main, 2026-11-03T09:55:04.000Z)",
      "3회 관측 전 사본 봄(main, 2026-11-03T09:55:04.000Z)",
    ]);
    expect(readdirSync(join(out, "early-seals")).sort()).toEqual([
      "000002.json",
      "000003.json",
    ]);
    const seen = readFileSync(join(out, SEEN_FILE), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(seen.map((s) => [s.round, s.branch, s.seenAt])).toEqual([
      [2, "main", "2026-11-03T09:55:04.000Z"],
      [3, "main", "2026-11-03T09:55:04.000Z"],
    ]);
    // 한 번 본 사본은 다시 적지 않는다
    expect(
      await watchOnce("", out, fetchFn, { anchorRepo: REPO, now }),
    ).toEqual([]);
    // 증거 폴더로 읽을 때 사본 폴더는 섞이지 않는다
    expect(await folderEarlySealSource(out)(3)).toEqual([]);
  });

  it("앵커 저장소에서 받지 못한 사본은 아직 없는 것과 달리 알린다", async () => {
    const out = mkdtempSync(join(tmpdir(), "stardraw-ev-"));
    dirs.push(out);
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/ledger/genesis.json"))
        return Response.json({ v: 1, schedule });
      if (url.endsWith("/ledger/head.json"))
        return Response.json({ sealed: 2 });
      if (url.endsWith("/ledger/seals/000002.json"))
        return new Response(seal(2, "bb"));
      // main은 2회 사본을 내주지 못하고, 나머지는 아직 없다
      return new Response("", {
        status: url.endsWith(`/main/${earlySealPath(id, 2)}`) ? 503 : 404,
      });
    }) as typeof fetch;
    expect(await watchOnce("", out, fetchFn, { anchorRepo: REPO })).toEqual([
      "2회 봉인 받음(시각 인증 digicert)",
      "2회 관측 전 사본을 받지 못했습니다(main)",
    ]);
  });

  it("main을 받지 못하고 trial에서만 본 사본은 main을 다시 물어, 다르면 따로 둔다", async () => {
    const out = mkdtempSync(join(tmpdir(), "stardraw-ev-"));
    dirs.push(out);
    const path = earlySealPath(id, 2);
    let main = new Response("", { status: 503 });
    const asked: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/ledger/genesis.json"))
        return Response.json({ v: 1, schedule });
      if (url.endsWith("/ledger/head.json"))
        return Response.json({ sealed: 2 });
      if (url.endsWith("/ledger/seals/000002.json"))
        return new Response(seal(2, "bb"));
      asked.push(url);
      if (url.endsWith(`/main/${path}`)) return main.clone();
      if (url.endsWith(`/trial/${path}`)) return new Response(seal(2, "bb"));
      return new Response("", { status: 404 });
    }) as typeof fetch;
    const now = () => new Date("2026-11-03T09:55:04Z");
    const watch = () => watchOnce("", out, fetchFn, { anchorRepo: REPO, now });
    expect((await watch()).slice(1)).toEqual([
      "2회 관측 전 사본을 받지 못했습니다(main)",
      "2회 관측 전 사본 봄(trial, 2026-11-03T09:55:04.000Z)",
    ]);
    // main에 아직 없으면 알릴 것이 없고, 이미 본 trial은 다시 묻지 않는다
    main = new Response("", { status: 404 });
    asked.length = 0;
    expect(await watch()).toEqual([]);
    expect(asked.some((u) => u.endsWith(`/main/${path}`))).toBe(true);
    expect(asked.some((u) => u.endsWith(`/trial/${path}`))).toBe(false);
    main = new Response(seal(2, "ee"));
    expect(await watch()).toEqual([
      expect.stringContaining("주의: 2회 봉인 파일이 전에 받은 것과 다릅니다"),
    ]);
    // main까지 봤으면 더 묻지 않는다
    expect(await watch()).toEqual([]);
  });
});
