import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  anchorFile,
  anchorPath,
  closeRound,
  decodeRecord,
  encodeRecord,
  fromBase64Url,
  genesisHash,
  recordHash,
  type Schedule,
  sealDigest,
  toBase64Url,
  toHex,
} from "@game/stardraw-core";
import { describe, expect, it } from "vitest";

import LIVE from "./fixtures/live-ledger-2026-10-30.json";
import { type Io, main, steadyFetch } from "./main";

/**
 * 2026-10-30 시험 서버(https://game.byb.kr/stardraw-api)에서 받아 둔 공개 장부와 앵커 저장소 파일.
 * drand BLS 서명과 DigiCert·Sectigo 시각 인증 토큰이 진짜라, 네트워크 없이 실제 검사 경로를 그대로 돈다.
 */
const BASE = "https://game.byb.kr/stardraw-api";
const ANCHOR =
  "https://raw.githubusercontent.com/ybbarng/stardraw-ledger/refs/heads";

type Files = Record<string, unknown>;

/** 앵커 저장소의 장부 사본(시험 단계라 trial 브랜치) */
const ID = "28feeb25161a295d";
const MIRROR = `${ANCHOR}/trial/ledgers/${ID}`;

/**
 * 받아 둔 서버 파일과, 그것을 그대로 옮긴 앵커 저장소 사본을 내주는 가짜 fetch.
 * change는 사본을 만들기 전 서버 파일을(양쪽 모두 바뀐다), after는 사본을 만든 뒤 한쪽만 바꾼다
 */
function fakeFetch(
  change: (f: Files) => void = () => {},
  after: (f: Files) => void = () => {},
): typeof fetch {
  const files: Files = structuredClone(LIVE) as Files;
  change(files);
  for (const [url, body] of Object.entries(files))
    if (url.startsWith(`${BASE}/ledger/`))
      files[`${MIRROR}${url.slice(BASE.length)}`] = structuredClone(body);
  after(files);
  return (async (input: string | URL | Request) => {
    const body = files[String(input)];
    if (body === undefined) return new Response("없음", { status: 404 });
    return typeof body === "string" ? new Response(body) : Response.json(body);
  }) as typeof fetch;
}

async function run(
  argv: string[],
  fetch: typeof globalThis.fetch,
  progress: Io["progress"] = null,
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    fetch,
    print: (t) => out.push(t),
    error: (t) => err.push(t),
    progress,
    env: {},
  });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("응답 기다리기", () => {
  it("부르는 쪽이 먼저 끊으면 30초를 채우지 않고 끊는다", async () => {
    const url = "data:text/plain,ok"; // 네트워크 없이 받는 주소
    expect(await (await steadyFetch(fetch)(url)).text()).toBe("ok");
    await expect(
      steadyFetch(fetch)(url, { signal: AbortSignal.abort() }),
    ).rejects.toThrow("aborted");
  });

  const ROUND = `${MIRROR}/ledger/rounds/000001.json`;

  /**
   * 첫 회차 파일만 앞의 `times`번을 실패하는 연결. `body`면 머리글은 오고 본문에서 끊긴다. `asked`는 그 파일을 물을 때마다의
   * 시간 제한, `paused`는 다시 받기 전에 쉰 시간
   */
  function stalls(times: number, body = false) {
    const files = fakeFetch();
    const asked: (AbortSignal | null | undefined)[] = [];
    const paused: number[] = [];
    const stalled = (async (input, init) => {
      if (String(input) !== ROUND) return files(input, init);
      if (asked.push(init?.signal) > times) return files(input, init);
      const error = new DOMException("timeout", "TimeoutError");
      if (!body) throw error;
      return new Response(
        new ReadableStream({ start: (stream) => stream.error(error) }),
      );
    }) as typeof fetch;
    const pause = async (ms: number) => void paused.push(ms);
    return { fetch: steadyFetch(stalled, pause), asked, paused };
  }

  it.each([
    ["응답이", false],
    ["본문이", true],
  ])("%s 두 번 멈춰도 쉬었다 다시 받아 장부 검사를 마친다", async (_, body) => {
    const { fetch, asked, paused } = stalls(2, body);
    expect((await run([], fetch)).code).toBe(0);
    expect(paused).toEqual([1000, 2000]);
    // 시간 제한은 받을 때마다 새로 잰다(하나를 함께 쓰면 첫 번에 다 쓰고 나머지는 바로 끊긴다)
    expect(new Set(asked).size).toBe(3);
  });

  it("세 번 멈추면 어느 주소인지 알리고 검사하지 못한 것으로 끝낸다", async () => {
    const { code, err } = await run([], stalls(3).fetch);
    expect(code).toBe(2);
    expect(err).toBe(
      `검사하지 못했습니다: ${ROUND} 주소에서 받지 못함(timeout)`,
    );
  });

  it("보내는 요청과 부르는 쪽이 끊는 때를 정한 요청은 되풀이하지 않는다", async () => {
    for (const init of [
      { method: "POST" },
      { signal: new AbortController().signal },
    ]) {
      const { fetch, asked } = stalls(1);
      await expect(fetch(ROUND, init)).rejects.toThrow("timeout");
      expect(asked).toHaveLength(1);
    }
  });
});

describe("장부 검사(받아 둔 실제 장부)", () => {
  it("정직한 장부는 drand 서명·시각 인증·앵커까지 모두 통과한다", async () => {
    const { code, out } = await run([BASE], fakeFetch());
    expect(out).toContain("통과  시험 1회(사슬 1)");
    expect(out).toContain("빛난 별 9 21 29 38 39 45 + 23");
    expect(out).toContain("1회차 확인(digicert, sectigo)");
    expect(out).toMatch(/통과 {4}앵커의 처음 일정표/);
    expect(out).toMatch(/통과 {4}앵커의 기록 해시/);
    expect(out).toContain("[국장 패스키 내력]");
    expect(out).toContain("국장 패스키 지정 기록이 없습니다");
    expect(out).toContain("[관인 내력]");
    expect(out).toContain("결과: 모든 확인을 통과했습니다");
    expect(code).toBe(0);
  });

  it("받는 중과 검사하는 중을 차례로 알리고, 결과 글은 알리지 않을 때와 같다", async () => {
    const seen: string[] = [];
    const watched = (argv: string[]) => {
      seen.length = 0;
      return run(argv, fakeFetch(), (label) => (done, total) => {
        seen.push(done === undefined ? label : `${label} ${done}/${total}`);
      });
    };
    expect(await watched([BASE])).toEqual(await run([BASE], fakeFetch()));
    expect(seen).toEqual([
      "장부 받는 중 1/1",
      "검사하는 중 1/1",
      "지난 앵커 목록",
      "무효 회차",
      "시각 인증 1/1",
      "가벼운 기록",
      "관측 전 사본",
    ]);
    expect(await watched([BASE, "--json"])).toEqual(
      await run([BASE, "--json"], fakeFetch()),
    );
    expect(seen).toEqual([]);
  });

  it("앵커 폴더 목록의 해시가 다시 만든 파일과 같으면 앵커 파일을 받지 않고 통과한다", async () => {
    const file = `${ANCHOR}/trial/${anchorPath(ID, 1)}`;
    // 받아 둔 실제 앵커 파일의 git 해시. 확인하는 코드(gitBlobHash)를 거치지 않고 따로 계산한다
    const sha = createHash("sha1")
      .update(`blob ${Buffer.byteLength(String((LIVE as Files)[file]))}\0`)
      .update(String((LIVE as Files)[file]))
      .digest("hex");
    const list = `https://api.github.com/repos/ybbarng/stardraw-ledger/git/trees/${encodeURIComponent(`refs/heads/trial:ledgers/${ID}`)}`;
    const listed = (path: string) =>
      run(
        [BASE],
        fakeFetch(undefined, (f) => {
          const row = { path, mode: "100644", type: "blob", sha };
          f[list] = { truncated: false, tree: [row] };
          delete f[file];
        }),
      );
    expect((await listed("000001.txt")).out).toMatch(
      /통과 {4}앵커의 기록 해시/,
    );
    // 1회차는 없는데 이 장부보다 뒤인 2회차가 있으니 끝이 늦은 것이 아니라 빠진 것이다
    expect((await listed("000002.txt")).out).toMatch(
      /주의 {4}앵커의 기록 해시\n +1개 가운데 0개 확인 \/ 중간에 빠진 기록: 1회차 \/ 앵커에는 있는데 이 장부에 없음: 2회차/,
    );
  });

  it("받아 둔 장부에는 응모권·열쇠 등록이 없어, 원시 열쇠를 받지 않는 규칙으로 바꿔도 걸리는 기록이 없다(docs/36 11-11)", () => {
    const rounds = Object.entries(LIVE as Files).filter(([url]) =>
      url.startsWith(`${BASE}/ledger/rounds/`),
    );
    expect(rounds.length).toBeGreaterThan(0);
    for (const [, file] of rounds) {
      const { tickets, registrations } = file as {
        tickets: string[];
        registrations: string[];
      };
      expect(tickets).toEqual([]);
      expect(registrations).toEqual([]);
    }
  });

  it("장부 끝 해시를 바꾸면 실패로 끝난다(끝 상태 1)", async () => {
    const { code, out } = await run(
      [BASE],
      fakeFetch((f) => {
        const head = f[`${BASE}/ledger/head.json`] as { head: string };
        head.head = "00".repeat(32);
      }),
    );
    expect(out).toMatch(/실패 {4}장부 끝 해시/);
    expect(code).toBe(1);
  });

  it("앵커 저장소의 처음 일정표와 다르면(장부를 다시 시작했다) 실패한다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server"],
      fakeFetch((f) => {
        f[`${ANCHOR}/main/genesis.txt`] =
          "stardraw-genesis v1\nledger 0000000000000000\ngenesis " +
          "00".repeat(32) +
          "\nepoch 1793327700\n";
      }),
    );
    expect(out).toContain("장부를 다시 시작했습니다");
    expect(code).toBe(1);
  });

  it("앵커를 끄면 앵커 항목은 건너뜀이다", async () => {
    const { code, out } = await run([BASE, "--no-anchor"], fakeFetch());
    expect(out).toMatch(/건너뜀 {2}앵커의 처음 일정표/);
    expect(out).toMatch(/건너뜀 {2}앵커의 기록 해시/);
    expect(code).toBe(0);
  });

  it("앵커의 처음 일정표가 없거나 받지 못하면 건너뜀으로 보이고, 끝 상태는 통과(0)다", async () => {
    const missing = await run(
      [BASE, "--source", "server"],
      fakeFetch(undefined, (f) => {
        delete f[`${ANCHOR}/main/genesis.txt`];
      }),
    );
    expect(missing.out).toContain("건너뜀: 앵커의 처음 일정표(기록 없음)");
    expect(missing.out).toContain("앵커 저장소에 처음 일정표가 아직 없습니다");
    expect(missing.code).toBe(0);

    const served = fakeFetch();
    const down = await run([BASE, "--source", "server"], (async (url) =>
      String(url).startsWith(ANCHOR)
        ? Promise.reject(new TypeError("fetch failed"))
        : served(url)) as typeof fetch);
    expect(down.out).toContain("앵커 저장소에서 기록을 받지 못했습니다");
    expect(down.out).toContain("건너뜀: 앵커의 처음 일정표(받지 못함)");
    expect(down.out).toContain("건너뜀: 앵커(받지 못함)");
    expect(down.code).toBe(0);
  });

  it("가벼운 기록에 닿지 못한 것만으로는 실패로 끝나지 않는다(끝 상태 0)", async () => {
    const served = fakeFetch();
    const { code, out } = await run([BASE, "--source", "server"], (async (
      url,
    ) =>
      String(url).includes("/ledger/light/")
        ? new Response("", { status: 400 })
        : served(url)) as typeof fetch);
    expect(out).toContain("가벼운 기록 파일을 받지 못했습니다");
    expect(code).toBe(0);
  });

  type Genesis = { schedule: { entries: { powTarget: number }[] } };
  /** 처음 일정표가 규칙에 맞지 않는 장부 */
  const brokenSchedule = (
    change = (g: Genesis) => {
      for (const e of g.schedule.entries) e.powTarget = 0;
    },
  ) => fakeFetch((f) => change(f[`${BASE}/ledger/genesis.json`] as Genesis));

  it.each<[string, (g: Genesis) => void]>([
    [
      "비었으면",
      (g) => {
        g.schedule.entries = [];
      },
    ],
    [
      "목표값이 음수면",
      (g) => {
        for (const e of g.schedule.entries) e.powTarget = -1;
      },
    ],
    [
      "목표값이 소수면",
      (g) => {
        for (const e of g.schedule.entries) e.powTarget = 0.5;
      },
    ],
  ])(
    "처음 일정표가 %s 오류(2)가 아니라 실패(1)로 끝난다",
    async (_name, change) => {
      const { code, out } = await run(
        [BASE, "--source", "server"],
        brokenSchedule(change),
      );
      expect(out).toMatch(/실패 {4}처음 일정표/);
      expect(code).toBe(1);
    },
  );

  type Seal = { log: { tokens: unknown } };
  const sealUrl = `${BASE}/ledger/seals/000001.json`;
  const roundUrl = `${BASE}/ledger/rounds/000001.json`;

  it.each<[string, (f: Files) => void]>([
    [
      "토큰이 base64가 아니면",
      (f) => {
        (f[sealUrl] as Seal).log.tokens = [
          { tsa: "digicert", genTime: 1793328901, token: "%" },
        ];
      },
    ],
    [
      "토큰 목록이 목록이 아니면",
      (f) => {
        (f[sealUrl] as Seal).log.tokens = 3;
      },
    ],
    [
      "증거에 이름이 없으면",
      (f) => {
        (f[sealUrl] as Seal).log = { tokens: [] };
      },
    ],
  ])(
    "봉인 파일의 %s 오류(2)가 아니라 바깥 증명의 실패(1)다",
    async (_name, change) => {
      const { code, out } = await run(
        [BASE, "--source", "server"],
        fakeFetch(change),
      );
      expect(out).toContain("1회차: 시각 인증 토큰의 모양이 맞지 않습니다.");
      expect(code).toBe(1);
    },
  );

  it.each<[string, (f: Files) => void, string]>([
    [
      "회차 기록을 풀 수 없으면",
      (f) => {
        (f[roundUrl] as { record: string }).record = "CQ";
      },
      "실패: 1회차 기록을 읽을 수 없습니다(모르는 기록 형식입니다(9))",
    ],
    [
      "예측서 목록이 없으면",
      (f) => {
        (f[roundUrl] as { tickets: unknown }).tickets = undefined;
      },
      "실패: 1회차 예측서 목록을 읽을 수 없습니다",
    ],
    [
      "봉인 파일이 비었으면",
      (f) => {
        f[sealUrl] = "null";
      },
      "실패: /ledger/seals/000001.json의 모양이 맞지 않습니다",
    ],
    [
      "장부 끝 파일이 JSON이 아니면",
      (f) => {
        f[`${BASE}/ledger/head.json`] = "<html>";
      },
      "실패: /ledger/head.json의 모양이 맞지 않습니다",
    ],
    [
      "닫힌 회차 수가 수가 아니면",
      (f) => {
        (f[`${BASE}/ledger/head.json`] as { rounds: unknown }).rounds = "x";
      },
      "실패: /ledger/head.json의 모양이 맞지 않습니다",
    ],
  ])(
    "받은 파일을 읽을 수 없는 것은 검사를 못 한 것(2)이 아니라 실패(1)다: %s",
    async (_name, change, message) => {
      const { code, err } = await run(
        [BASE, "--source", "server"],
        fakeFetch(change),
      );
      expect(err).toContain(message);
      expect(code).toBe(1);
    },
  );

  it("앵커의 중간 회차가 비면 주의로 알리고, 끝 상태는 통과(0)다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server"],
      fakeFetch((f) => {
        const { schedule } = f[`${BASE}/ledger/genesis.json`] as {
          schedule: Schedule;
        };
        const first = f[roundUrl] as { record: string };
        let prev = recordHash(decodeRecord(fromBase64Url(first.record)));
        // 2·3회차는 봉인 증명 없이 무효로 닫혔다(drand 값이 없어도 되는 회차)
        for (const round of [2, 3]) {
          const record = closeRound({
            schedule,
            round,
            prev,
            tickets: [],
            rootLoggedAt: 0,
            beacon: null,
          });
          prev = recordHash(record);
          f[`${BASE}/ledger/rounds/00000${round}.json`] = {
            v: 1,
            record: toBase64Url(encodeRecord(record)),
            tickets: [],
            registrations: [],
          };
          f[`${BASE}/ledger/seals/00000${round}.json`] = {
            v: 1,
            round,
            digest: toHex(sealDigest(record)),
            loggedAt: 0,
            log: null,
          };
          // 앵커에는 2회차만 없다
          if (round === 3)
            f[`${ANCHOR}/trial/${anchorPath(ID, round)}`] = anchorFile({
              ledger: ID,
              round,
              record: toHex(prev),
              seal: "-",
            });
        }
        Object.assign(f[`${BASE}/ledger/head.json`] as object, {
          rounds: 3,
          sealed: 3,
          head: toHex(prev),
        });
      }),
    );
    expect(out).toMatch(/주의 {4}앵커의 기록 해시/);
    expect(out).toContain("중간에 빠진 기록: 2회차");
    // 주의 항목 둘: 앵커의 기록 해시, 무효 회차
    expect(out.match(/^주의: /gm)).toHaveLength(2);
    expect(out).toContain(
      "결과: 실패한 항목은 없지만 주의할 것이 2개 있습니다",
    );
    expect(code).toBe(0);
  });

  it("처음 일정표가 틀려도 두 원천은 대조한다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server", "--compare"],
      brokenSchedule(),
    );
    expect(out).toContain("겹치는 1회차가 같습니다");
    expect(code).toBe(1);
  });

  it("처음 일정표가 틀리면 JSON의 구하지 못한 값은 null이다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server", "--json"],
      brokenSchedule(),
    );
    expect(JSON.parse(out)).toMatchObject({
      ok: false,
      stopped: true,
      mode: null,
      head: null,
      directors: null,
      operations: null,
      qualification: null,
    });
    expect(code).toBe(1);
  });

  it("처음 일정표가 틀리면 회차를 통과로 적지 않는다(끝 상태 1)", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server"],
      brokenSchedule(),
    );
    expect(out).toContain("건너뜀  1회(사슬 1) · 예측서");
    // 일정표를 읽어야 아는 시험·정식 구분은 적지 않는다
    expect(out).not.toMatch(/(시험|정식) 장부 ·/);
    expect(out).toMatch(/실패 {4}처음 일정표/);
    expect(out).toMatch(/건너뜀 {2}기록 사슬/);
    // 따라가지 않은 장부의 내력을 「없다」고 하거나 끝 해시를 0으로 적지 않는다
    expect(out).not.toMatch(/내력\]|기록이 (아직 )?없습니다|장부 끝 해시 0/);
    expect(code).toBe(1);
  });

  it("장부에 없는 응모권은 못 찾음으로 실패한다", async () => {
    const { code, out } = await run(
      [BASE, "--ticket", "1-abcd ef01 2345"],
      fakeFetch(),
    );
    expect(out).toContain(
      "못 찾음  1-abcd ef01 2345: 1회차 예측서 0장 가운데 이 일련번호가 없습니다",
    );
    expect(out).toContain("확인하려던 예측서를 장부에서 찾지 못했습니다");
    expect(code).toBe(1);
  });

  it("JSON으로 내보낸다", async () => {
    const { code, out } = await run([BASE, "--json"], fakeFetch());
    const json = JSON.parse(out) as { ok: boolean; rounds: number };
    expect(json).toMatchObject({ ok: true, rounds: 1 });
    expect(code).toBe(0);
  });

  it("장부를 받지 못하면 검사하지 못한 것(끝 상태 2)이다", async () => {
    const { code, err } = await run(
      ["https://example.invalid/stardraw-api", "--source", "server"],
      fakeFetch(),
    );
    expect(err).toContain("/ledger/genesis.json을 받지 못했습니다(404)");
    expect(code).toBe(2);
  });
});

describe("장부를 받을 곳(앵커 저장소 사본이 기본)", () => {
  it("기본은 앵커 저장소 사본으로 검사하고, 서버가 닫은 회차까지 모두 올라왔는지 알린다", async () => {
    const { code, out } = await run([BASE], fakeFetch());
    expect(out).toContain(
      `공개 장부 검사 · GitHub ybbarng/stardraw-ledger trial 브랜치 (장부 ${ID})`,
    );
    expect(out).toContain("서버가 닫은 1회차까지 모두 앵커에 있습니다");
    expect(out).toContain("결과: 모든 확인을 통과했습니다");
    expect(code).toBe(0);
  });

  it.each([
    [4, ""],
    [5, "주의    "],
  ])(
    "서버가 %i회차까지 닫았으면 아직 앵커에 오르지 않은 회차로 보이고(셋을 넘으면 주의), 검사는 통과한다",
    async (rounds, mark) => {
      const { code, out } = await run(
        [BASE],
        fakeFetch(undefined, (f) => {
          (f[`${BASE}/ledger/head.json`] as { rounds: number }).rounds = rounds;
        }),
      );
      const line = out.split("\n").find((l) => l.includes("오르지 않은 회차"));
      expect(line?.trim()).toMatch(
        new RegExp(
          `^${mark}아직 앵커에 오르지 않은 회차: 2~${rounds}\\(서버는 ${rounds}회차까지 닫음`,
        ),
      );
      expect(code).toBe(0);
    },
  );

  it("서버에 닿지 못해도 앵커 저장소 사본만으로 검사한다", async () => {
    const { code, out } = await run(
      ["https://example.invalid/stardraw-api"],
      fakeFetch(),
    );
    expect(out).toContain(
      "서버 head.json을 받지 못해 아직 앵커에 오르지 않은 회차를 세지 못했습니다",
    );
    expect(code).toBe(0);
  });

  it("두 원천 대조: 같으면 통과, 사본이 서버와 다르면 다른 회차를 짚고 실패한다", async () => {
    const same = await run([BASE, "--compare"], fakeFetch());
    expect(same.out).toContain(
      `통과    두 원천 대조: ${BASE}와 겹치는 1회차가 같습니다`,
    );
    expect(same.code).toBe(0);
    const differ = await run(
      [BASE, "--source", "server", "--compare"],
      fakeFetch(undefined, (f) => {
        (f[`${MIRROR}/ledger/seals/000001.json`] as { count: number }).count =
          9;
      }),
    );
    expect(differ.out).toContain("실패    두 원천 대조");
    expect(differ.out).toContain("1회차: 봉인 파일이 다릅니다");
    expect(differ.out).toContain("결과: 두 원천의 장부가 다릅니다");
    expect(differ.code).toBe(1);
  });

  it("두 원천 대조: 다른 원천을 받지 못하면 어긋남이 아니라 검사하지 못한 것(끝 상태 2)이다", async () => {
    const down = fakeFetch(undefined, (f) => {
      delete f[`${BASE}/ledger/rounds/000001.json`];
    });
    const { code, out } = await run([BASE, "--compare"], down);
    expect(out).toContain(`못 함   두 원천 대조: ${BASE}를 받지 못했습니다(`);
    expect(out).toContain("다른 원천을 받지 못해 대조하지 못했습니다");
    expect(code).toBe(2);
    const json = await run([BASE, "--compare", "--json"], down);
    expect(JSON.parse(json.out).ok).toBe(false);
    expect(json.code).toBe(2);
    // 검사하는 장부가 틀렸으면 받지 못한 원천이 있어도 어긋남이다
    const broken = await run(
      [BASE, "--source", "server", "--compare"],
      fakeFetch(
        (f) => {
          const genesis = f[`${BASE}/ledger/genesis.json`] as {
            schedule: { entries: unknown[] };
          };
          genesis.schedule.entries = [];
        },
        (f) => {
          delete f[`${MIRROR}/ledger/rounds/000001.json`];
        },
      ),
    );
    expect(broken.out).toContain("못 함   두 원천 대조");
    expect(broken.code).toBe(1);
  });

  it("두 원천 대조: 다른 원천의 파일을 읽을 수 없으면 어긋남이다", async () => {
    const { code, out } = await run(
      [BASE, "--compare"],
      fakeFetch(undefined, (f) => {
        f[`${BASE}/ledger/rounds/000001.json`] = "<html>";
      }),
    );
    expect(out).toContain(`실패    두 원천 대조: ${BASE}와 다릅니다`);
    expect(code).toBe(1);
  });

  /** 서버가 아직 한 회차도 닫지 않았다고 답한다. `later`면 두 번째 물음부터 제 회차 수로 답한다(`change`로 바꾼 장부) */
  const shortServer = (later = false, change?: (f: Files) => void) => {
    const full = fakeFetch(undefined, change);
    const short = fakeFetch(undefined, (f) => {
      const { schedule } = f[`${BASE}/ledger/genesis.json`] as {
        schedule: Schedule;
      };
      Object.assign(f[`${BASE}/ledger/head.json`] as object, {
        rounds: 0,
        head: toHex(genesisHash(schedule)),
      });
    });
    let asked = 0;
    return ((input, init) => {
      if (String(input) !== `${BASE}/ledger/head.json`)
        return full(input, init);
      return (later && ++asked > 1 ? full : short)(input, init);
    }) as typeof fetch;
  };

  it.each([
    ["앵커 저장소", ["--compare"]],
    ["서버", ["--source", "server", "--compare"]],
  ])(
    "두 원천 대조: %s에서 받아 검사할 때 서버의 장부가 앵커보다 짧으면 어긋남이다",
    async (_, argv) => {
      const { code, out } = await run([BASE, ...argv], shortServer());
      expect(out).toContain(
        "서버의 장부가 앵커 사본보다 짧습니다(서버 0회차, 앵커 1회차)",
      );
      expect(out).toContain("실패    두 원천 대조");
      expect(code).toBe(1);
    },
  );

  it("두 원천 대조: 받는 사이에 서버가 회차를 닫아 앵커에 올렸으면 어긋남이 아니다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server", "--compare"],
      shortServer(true),
    );
    expect(out).toMatch(/통과 {4}두 원천 대조: .*겹치는 1회차가 같습니다/);
    expect(code).toBe(0);
  });

  it("두 원천 대조: 짧던 서버의 장부가 늘었으면 늘어난 회차의 내용까지 견준다", async () => {
    const { code, out } = await run(
      [BASE, "--source", "server", "--compare"],
      shortServer(true, (f) => {
        (f[`${BASE}/ledger/seals/000001.json`] as { count: number }).count = 9;
      }),
    );
    expect(out).toContain("1회차: 봉인 파일이 다릅니다");
    expect(code).toBe(1);
  });

  it("앵커 저장소의 파일을 읽을 수 없으면, 대조할 때도 거기서 받아 검사할 때도 어긋남이다", async () => {
    const broken = fakeFetch(undefined, (f) => {
      f[`${MIRROR}/ledger/head.json`] = "<html>";
    });
    const compared = await run(
      [BASE, "--source", "server", "--compare"],
      broken,
    );
    expect(compared.out).toContain("실패    두 원천 대조: 앵커 저장소와 다릅");
    expect(compared.code).toBe(1);
    const checked = await run([BASE], broken);
    expect(checked.err).toContain("실패: ");
    expect(checked.code).toBe(1);
  });

  it("git clone 받은 폴더에서도 읽는다(장부 id는 genesis.txt로)", async () => {
    const root = mkdtempSync(join(tmpdir(), "stardraw-ledger-"));
    try {
      const files = LIVE as Files;
      writeFileSync(
        join(root, "genesis.txt"),
        files[`${ANCHOR}/main/genesis.txt`] as string,
      );
      for (const [url, body] of Object.entries(files)) {
        if (!url.startsWith(`${BASE}/ledger/`)) continue;
        const path = join(root, "ledgers", ID, url.slice(BASE.length + 1));
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, `${JSON.stringify(body)}\n`);
      }
      const { code, out } = await run([BASE, "--source", root], fakeFetch());
      expect(out).toContain(`공개 장부 검사 · ${root} (장부 ${ID})`);
      expect(out).toContain("결과: 모든 확인을 통과했습니다");
      expect(code).toBe(0);
      // 받아 둔 뒤 회차가 많이 닫혀도 앵커가 밀린 것이 아니다
      const old = await run(
        [BASE, "--source", root],
        fakeFetch(undefined, (f) => {
          (f[`${BASE}/ledger/head.json`] as { rounds: number }).rounds = 9;
          const tree = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((round) => ({
            path: `00000${round}.txt`,
            mode: "100644",
            type: "blob",
            sha: String(round).repeat(40),
          }));
          f[
            `https://api.github.com/repos/ybbarng/stardraw-ledger/git/trees/${encodeURIComponent(`refs/heads/trial:ledgers/${ID}`)}`
          ] = { truncated: false, tree };
        }),
      );
      expect(old.out).toContain(
        "받아 둔 폴더에 없는 회차: 2~9(서버는 9회차까지 닫음)",
      );
      expect(old.out).toMatch(
        /통과 {4}앵커의 기록 해시\n +1개 가운데 1개 확인 \/ 앵커에는 있는데 이 장부에 없음: 2회차, 3회차, 4회차, 5회차, 6회차 외 3개/,
      );
      expect(old.out).not.toContain("주의");
      expect(old.code).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
