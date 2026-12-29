import { describe, expect, it, vi } from "vitest";

import {
  anchorFile,
  anchorPath,
  earlySealPath,
  genesisAnchorFile,
  githubLedgerBase,
  ledgerId,
} from "./anchor";
import { countTurns, slowClock } from "./breathe-fixture";
import { toBase64Url, toHex } from "./bytes";
import { drandRandomness, drandRoundForClose, drandTime } from "./drand";
import { drawNumbers, drawSeed } from "./draw";
import { generateSigner } from "./keys";
import { type LightFile, makeLightFile } from "./light";
import { makeNickname } from "./nickname";
import { directorFingerprint, OP_VERSION, signAsSeal } from "./operations";
import {
  type AnchorsBeyond,
  BUNDLE_SIZES,
  bundleFilePath,
  checkItemsFrom,
  checkPublicLedger,
  findGitHubLedger,
  findTicket,
  githubEarlySealSource,
  ledgerPieces,
  lightItem,
  loadPublicLedger,
  loadRoundFiles,
  type PublicLedger,
  type PublicSealFile,
  parseTicketQuery,
  roundFilePath,
  sealFilePath,
  voidRoundsItem,
} from "./public-ledger";
import type { RoundRecord } from "./record";
import {
  encodeRecord,
  genesisHash,
  recordHash,
  recordVersionFor,
} from "./record";
import { closeRound, sealDigest, sortTickets } from "./round";
import { roundTimes, type Schedule, type ScheduleEntry } from "./schedule";
import type { SoftPasskey } from "./signature";
import { FakeTsa, registerKeys, signers, TEST_POW, ticketFor } from "./testing";
import { type Ticket, ticketId } from "./ticket";
import { sealImprint, type TsaProof } from "./tsa";
import { type VerifyOptions, verifyLedger } from "./verify";

const checkServerLedger = checkPublicLedger;

// 시험 장부 하나: 1회차는 응모 없이 정상으로 닫혔다(가짜 drand 서명, 확인은 바꿔 끼운다)
const SCHEDULE: Schedule = {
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
const { closesAt } = roundTimes(SCHEDULE, 1);
const RECORD = closeRound({
  schedule: SCHEDULE,
  round: 1,
  prev: genesisHash(SCHEDULE),
  tickets: [],
  rootLoggedAt: closesAt + 10,
  beacon: {
    round: drandRoundForClose(closesAt),
    signature: new Uint8Array(48).fill(7),
  },
});

function files(change: (f: Record<string, unknown>) => void = () => {}) {
  const f: Record<string, unknown> = {
    "/ledger/genesis.json": { v: 1, schedule: SCHEDULE },
    "/ledger/head.json": {
      v: 1,
      rounds: 1,
      head: toHex(recordHash(RECORD)),
      sealed: 1,
    },
    "/ledger/seals/000001.json": {
      v: 1,
      round: 1,
      digest: toHex(sealDigest(RECORD)),
      loggedAt: RECORD.rootLoggedAt,
    },
    "/ledger/rounds/000001.json": {
      v: 1,
      record: toBase64Url(encodeRecord(RECORD)),
      tickets: [],
      registrations: [],
    },
    "/ledger/light/000001.json": makeLightFile(
      toBase64Url(encodeRecord(RECORD)),
      [],
    ),
  };
  change(f);
  return (async (url: string) => {
    const body = f[url];
    if (body === undefined) return new Response("없음", { status: 404 });
    return typeof body === "string" ? new Response(body) : Response.json(body);
  }) as unknown as typeof fetch;
}

const statusOf = (items: { id: string; status: string }[]) =>
  Object.fromEntries(items.map((i) => [i.id, i.status]));

describe("장부 전체 검사(서버 공개 파일)", () => {
  it("정직한 장부는 모든 항목이 통과하고, 바깥 증명(시각 인증·앵커)만 건너뜀이다", async () => {
    const result = await checkServerLedger({
      base: "",
      fetch: files(),
      beaconVerifier: () => true,
    });
    expect(result.problems).toEqual([]);
    expect(result.mode).toBe("trial");
    const status = statusOf(result.items);
    expect(status.timestamp).toBe("skip");
    expect(status["anchor-genesis"]).toBe("skip");
    expect(status.anchor).toBe("skip");
    // 운영 기록이 없는 장부라 관인 열쇠는 볼 것이 없다
    expect(status["seal-key"]).toBe("skip");
    // 시험 단계 장부라 관측 전 사본 규칙(정식 회차, docs/36 11-51)은 볼 것이 없다
    expect(status["early-seal"]).toBe("skip");
    const inside = result.items.filter(
      (i) =>
        ![
          "timestamp",
          "anchor-genesis",
          "anchor",
          "seal-key",
          "anchor-past",
          "early-seal",
          "github-activity",
          "trial-copies",
          "anchor-notice",
        ].includes(i.id),
    );
    expect(inside.map((i) => i.status)).toEqual(inside.map(() => "pass"));
  });

  it("진행을 알리거나 화면에 차례를 넘겨도 결과는 같다", async () => {
    const options = {
      base: "",
      fetch: files(),
      beaconVerifier: () => true,
    };
    const plain = await checkServerLedger(options);
    const turns = countTurns();
    slowClock();
    const seen: string[] = [];
    try {
      const shown = await checkServerLedger({
        ...options,
        onProgress: (done, total) => seen.push(`받음 ${done}/${total}`),
        onRound: (done, total) => seen.push(`${done}/${total}`),
        onItem: (name, done, total) =>
          seen.push(done === undefined ? name : `${name} ${done}/${total}`),
      });
      expect(shown).toEqual(plain);
      expect(seen).toEqual([
        "받음 1/1",
        "1/1",
        "지난 앵커 목록",
        "무효 회차",
        "시각 인증 1/1",
        "가벼운 기록",
        "관측 전 사본",
      ]);
      // 장부 따라가기, 봉인 파일, 시각 인증, 가벼운 기록, 시험 회차 사본이 회차마다 한 번씩
      expect(turns()).toBe(5);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it("가벼운 기록: 없으면 건너뜀, 요약이나 기록이 회차 파일과 다르면 실패(docs/36 11-30)", async () => {
    const check = async (change: (f: Record<string, unknown>) => void) =>
      (
        await checkServerLedger({
          base: "",
          fetch: files(change),
          beaconVerifier: () => true,
        })
      ).items.find((i) => i.id === "light");
    expect((await check(() => {}))?.status).toBe("pass");
    const none = await check((f) => {
      delete f["/ledger/light/000001.json"];
    });
    expect(none).toMatchObject({
      status: "skip",
      detail: "가벼운 기록 파일을 아직 내지 않습니다",
    });
    const lied = await check((f) => {
      const light = f["/ledger/light/000001.json"] as LightFile;
      light.summary = { ...light.summary, qualified: 3 };
    });
    expect(lied).toMatchObject({
      status: "fail",
      detail: "1회차: 요약이 회차 파일로 다시 계산한 값과 다릅니다.",
    });
    const other = await check((f) => {
      const light = f["/ledger/light/000001.json"] as LightFile;
      light.record = toBase64Url(
        encodeRecord({ ...RECORD, rootLoggedAt: RECORD.rootLoggedAt + 1 }),
      );
    });
    expect(other).toMatchObject({
      status: "fail",
      detail: "1회차: 가벼운 기록의 기록이 회차 파일과 다릅니다.",
    });
  });

  it("가벼운 기록이 일부만 빠지면 실패(먼저 실패한 조각과 상관없이)", async () => {
    const second = { ...RECORD, round: 2 };
    const item = await lightItem(
      "",
      files((f) => {
        for (let r = 3; r <= 12; r++)
          f[`/ledger/light/${String(r).padStart(6, "0")}.json`] = makeLightFile(
            toBase64Url(encodeRecord({ ...RECORD, round: r })),
            [],
          );
      }),
      [
        RECORD,
        second,
        ...Array.from({ length: 10 }, (_, i) => ({ ...RECORD, round: i + 3 })),
      ],
      [],
    );
    expect(item).toMatchObject({
      status: "fail",
      detail: "2회차 가벼운 기록 파일이 없습니다.",
    });
  });

  it("drand 서명이 맞지 않으면 그 항목이 실패한다", async () => {
    const result = await checkServerLedger({
      base: "",
      fetch: files(),
      beaconVerifier: () => false,
    });
    expect(statusOf(result.items).drand).toBe("fail");
  });

  it("봉인 파일이나 장부 끝 해시가 기록과 다르면 드러난다", async () => {
    const result = await checkServerLedger({
      base: "",
      beaconVerifier: () => true,
      fetch: files((f) => {
        f["/ledger/seals/000001.json"] = {
          v: 1,
          round: 1,
          digest: "00".repeat(32),
          loggedAt: RECORD.rootLoggedAt,
        };
        f["/ledger/head.json"] = {
          v: 1,
          rounds: 1,
          head: "11".repeat(32),
          sealed: 1,
        };
      }),
    });
    const status = statusOf(result.items);
    expect(status.seal).toBe("fail");
    expect(status.head).toBe("fail");
  });
});

describe("문제는 그 문제를 가리키는 항목에만 나온다", () => {
  const failedItems = async (
    record: RoundRecord,
    tickets: Ticket[] = [],
    options: VerifyOptions = {},
    schedule = SCHEDULE,
  ) => {
    const report = await verifyLedger(schedule, [record], [tickets], [[]], {
      beaconVerifier: () => true,
      powParams: TEST_POW,
      ...options,
    });
    return checkItemsFrom(report, [], {})
      .filter((i) => i.status === "fail")
      .map((i) => i.id);
  };
  const id = new Uint8Array(32).fill(9);
  /** 등록하지 않은 열쇠의 1회차 예측서 */
  const strangerTicket = async () => {
    const [who] = await signers(1);
    return ticketFor(who as SoftPasskey, 1, [1, 2, 3, 4, 5, 6], RECORD.prev);
  };

  it("앞 기록 해시만 끊긴 공개 장부는 「기록 사슬」이 실패한다", async () => {
    const broken = { ...RECORD, prev: id };
    const result = await checkServerLedger({
      base: "",
      beaconVerifier: () => true,
      fetch: files((f) => {
        const record = toBase64Url(encodeRecord(broken));
        f["/ledger/head.json"] = {
          v: 1,
          rounds: 1,
          head: toHex(recordHash(broken)),
          sealed: 1,
        };
        f["/ledger/seals/000001.json"] = {
          v: 1,
          round: 1,
          digest: toHex(sealDigest(broken)),
          loggedAt: broken.rootLoggedAt,
        };
        f["/ledger/rounds/000001.json"] = {
          v: 1,
          record,
          tickets: [],
          registrations: [],
        };
        f["/ledger/light/000001.json"] = makeLightFile(record, []);
      }),
    });
    expect(result.items.filter((i) => i.status === "fail")).toEqual([
      {
        id: "chain",
        label: "기록 사슬",
        status: "fail",
        detail: "1회차: 앞 기록 해시와 이어지지 않습니다(장부가 바뀌었습니다).",
      },
    ]);
  });

  it.each<[string, Partial<RoundRecord>, string]>([
    ["모르는 기록 형식", { v: 9 }, "chain"],
    ["회차 번호", { round: 2 }, "chain"],
    ["앞 기록 해시", { prev: id }, "chain"],
    ["예측 수", { count: 1 }, "merkle"],
    ["예측서 머클 루트", { merkleRoot: id }, "merkle"],
    ["등록 수", { registrationCount: 1 }, "registration"],
    ["등록 머클 루트", { registrationRoot: id }, "registration"],
    ["drand 순번", { drandRound: RECORD.drandRound + 1 }, "drand"],
    ["무효가 아닌데 무효", { void: true }, "void"],
    [
      "입상자 목록",
      { winners: { ...RECORD.winners, 1: [id] } as RoundRecord["winners"] },
      "draw",
    ],
    ["빛난 별", { bonus: RECORD.bonus === 45 ? 44 : RECORD.bonus + 1 }, "draw"],
    [
      "일정 변경",
      {
        scheduleChanges: [
          { ...(SCHEDULE.entries[0] as ScheduleEntry), fromRound: 1 },
        ],
      },
      "schedule",
    ],
    [
      "작업 증명 목표값이 0인 일정 변경",
      {
        scheduleChanges: [
          {
            ...(SCHEDULE.entries[0] as ScheduleEntry),
            fromRound: 26,
            powTarget: 0,
          },
        ],
      },
      "schedule",
    ],
  ])("%s", async (_name, change, item) => {
    expect(await failedItems({ ...RECORD, ...change })).toEqual([item]);
  });

  it("예측서 목록의 문제는 서명·한 사람 한 장, 작업 증명, 머클 루트로 갈린다", async () => {
    const t = await strangerTicket();
    const closed = (tickets: Ticket[], schedule = SCHEDULE) =>
      closeRound({
        schedule,
        round: 1,
        prev: genesisHash(schedule),
        tickets,
        rootLoggedAt: closesAt + 10,
        beacon: {
          round: RECORD.drandRound,
          signature: RECORD.drandSignature,
        },
      });
    // 등록하지 않은 열쇠
    expect(await failedItems(closed([t]), [t])).toEqual(["ticket"]);
    // 목록에 없는 예측서로 만든 루트
    expect(await failedItems({ ...closed([t]), merkleRoot: id }, [t])).toEqual([
      "ticket",
      "merkle",
    ]);
    // 풀기가 사실상 불가능한 목표값이라 작업 증명이 늘 틀린다
    const hard: Schedule = {
      ...SCHEDULE,
      entries: SCHEDULE.entries.map((e) => ({ ...e, powTarget: 1 })),
    };
    expect(await failedItems(closed([t], hard), [t], {}, hard)).toEqual([
      "pow",
      "ticket",
    ]);
  });

  it("남긴 예측서가 기록의 머클 루트에 들어 있다는 증명이 없으면 머클 루트 항목", async () => {
    expect(
      await failedItems(RECORD, [await strangerTicket()], {
        partialRounds: new Map([[1, { tickets: [], registrations: [] }]]),
      }),
    ).toEqual(["ticket", "merkle"]);
  });

  it("입상하지 않은 예측서로 남긴 별명은 별명", async () => {
    const t = await strangerTicket();
    const [who] = await signers(1);
    const n = await makeNickname(who as SoftPasskey, t, "별");
    expect(await failedItems({ ...RECORD, nicknames: [n] })).toEqual([
      "nickname",
    ]);
  });

  it("앵커와 다르면 앵커, 봉인 시각 증거가 틀리면 봉인 시각 증거", async () => {
    expect(
      await failedItems(RECORD, [], {
        anchorVerifier: async () => false,
        genesisAnchorVerifier: async () => true,
      }),
    ).toEqual(["anchor"]);
    expect(
      await failedItems(RECORD, [], {
        anchorVerifier: async () => true,
        genesisAnchorVerifier: async () => false,
      }),
    ).toEqual(["anchor-genesis"]);
    expect(
      await failedItems(RECORD, [], { rootLogVerifier: async () => false }),
    ).toEqual(["seal-time"]);
  });

  it("처음 일정표가 규칙에 맞지 않으면 처음 일정표", async () => {
    expect(
      await failedItems(RECORD, [], {}, { ...SCHEDULE, entries: [] }),
    ).toEqual(["genesis"]);
  });

  it("다른 자리에서 서명한 운영 기록은 운영 기록", async () => {
    const [d] = await signers(1);
    const director = d as SoftPasskey;
    const op = await signAsSeal(
      {
        v: OP_VERSION,
        kind: "director-add",
        after: id,
        effectiveRound: 26,
        credentialId: director.credentialId,
        pub: director.publicKey,
      },
      await generateSigner(),
    );
    expect(
      await failedItems({
        ...RECORD,
        v: recordVersionFor([op]),
        operations: [op],
      }),
    ).toEqual(["operations"]);
  });
});

describe("봉인 시각 증명(공개 시각 인증 토큰)", () => {
  const tsa = new FakeTsa("tsa-a", () => RECORD.rootLoggedAt);
  const tokenFor = (digest: Uint8Array, genTime: number) =>
    btoa(String.fromCharCode(...tsa.stamp(sealImprint(digest), genTime)));
  const withLog = (log: unknown, mode: "trial" | "live" = "trial") =>
    files((f) => {
      const seal = f["/ledger/seals/000001.json"] as Record<string, unknown>;
      seal.log = log;
      if (mode === "live") {
        const live: Schedule = {
          ...SCHEDULE,
          entries: SCHEDULE.entries.map((e) => ({ ...e, phase: "live" })),
        };
        f["/ledger/genesis.json"] = { v: 1, schedule: live };
      }
    });
  const proof = (token: string, genTime = RECORD.rootLoggedAt): TsaProof => ({
    kind: "tsa",
    tokens: [{ tsa: "tsa-a", genTime, token }],
  });
  const check = (fetch: typeof globalThis.fetch) =>
    checkServerLedger({
      base: "",
      fetch,
      beaconVerifier: () => true,
      tsaAuthorities: [tsa.authority],
    });
  const timestamp = async (fetch: typeof globalThis.fetch) =>
    (await check(fetch)).items.find((i) => i.id === "timestamp");

  it("토큰이 봉인 값을 담고 가장 이른 시각이 기록과 같으면 통과한다. 기관이 한 곳뿐이면 주의(docs/36 11-20)", async () => {
    const token = tokenFor(sealDigest(RECORD), RECORD.rootLoggedAt);
    expect(await timestamp(withLog(proof(token)))).toMatchObject({
      status: "warn",
      detail: "1회차 확인(tsa-a) / 시각 인증 기관이 한 곳뿐인 회차: 1",
    });
    const second = new FakeTsa("tsa-b", () => RECORD.rootLoggedAt);
    const both: TsaProof = {
      kind: "tsa",
      tokens: [
        ...proof(token).tokens,
        {
          tsa: "tsa-b",
          genTime: RECORD.rootLoggedAt,
          token: btoa(
            String.fromCharCode(
              ...second.stamp(
                sealImprint(sealDigest(RECORD)),
                RECORD.rootLoggedAt,
              ),
            ),
          ),
        },
      ],
    };
    const result = await checkServerLedger({
      base: "",
      fetch: withLog(both),
      beaconVerifier: () => true,
      tsaAuthorities: [tsa.authority, second.authority],
    });
    expect(result.items.find((i) => i.id === "timestamp")).toMatchObject({
      status: "pass",
      detail: "1회차 확인(tsa-a, tsa-b)",
    });
  });

  it("다른 값을 담은 토큰, 기록과 다른 시각의 토큰은 실패한다", async () => {
    const other = tokenFor(new Uint8Array(32), RECORD.rootLoggedAt);
    expect((await timestamp(withLog(proof(other))))?.status).toBe("fail");
    const earlier = tokenFor(sealDigest(RECORD), RECORD.rootLoggedAt - 5);
    expect(
      await timestamp(withLog(proof(earlier, RECORD.rootLoggedAt - 5))),
    ).toMatchObject({
      status: "fail",
      detail: "1회차: 봉인 시각이 가장 이른 토큰 시각과 다릅니다.",
    });
  });

  it("증거가 없는 회차는 시험 단계면 건너뜀, 정식 단계면 실패", async () => {
    expect((await timestamp(withLog({ kind: "local" })))?.status).toBe("skip");
    expect((await timestamp(withLog({ kind: "local" }, "live")))?.status).toBe(
      "fail",
    );
  });
});

describe("앵커 저장소(GitHub raw)", () => {
  const RAW =
    "https://raw.githubusercontent.com/ybbarng/stardraw-ledger/refs/heads";
  const withAnchor = (genesis: Schedule, recordFile?: string) =>
    files((f) => {
      f[`${RAW}/main/genesis.txt`] = genesisAnchorFile(genesis);
      if (recordFile)
        f[`${RAW}/trial/${anchorPath(ledgerId(SCHEDULE), 1)}`] = recordFile;
    });
  const run = (fetch: typeof globalThis.fetch) =>
    checkServerLedger({ base: "", fetch, beaconVerifier: () => true });
  const good = anchorFile({
    ledger: ledgerId(SCHEDULE),
    round: 1,
    record: toHex(recordHash(RECORD)),
    seal: "-",
  });

  it("처음 일정표와 회차 기록 해시가 앵커와 같으면 통과한다(시험 회차는 trial 브랜치)", async () => {
    const result = await run(withAnchor(SCHEDULE, good));
    expect(statusOf(result.items)).toMatchObject({
      "anchor-genesis": "pass",
      anchor: "pass",
    });
    expect(result.problems).toEqual([]);
  });

  it("앵커의 처음 일정표와 다르면(장부를 다시 시작했다) 실패한다", async () => {
    const other: Schedule = { ...SCHEDULE, epoch: SCHEDULE.epoch + 3600 };
    const result = await run(withAnchor(other, good));
    expect(result.items.find((i) => i.id === "anchor-genesis")).toMatchObject({
      status: "fail",
      detail:
        "처음 일정표: 앵커 저장소의 장부와 다릅니다(장부를 다시 시작했습니다).",
    });
  });

  describe("장부 사본(findGitHubLedger)", () => {
    const id = ledgerId(SCHEDULE);
    /** 서버 파일을 그 브랜치의 ledgers/{id} 아래로 옮긴 가짜 raw */
    const mirrored = (branches: string[], withGenesis = true) =>
      files((f) => {
        for (const path of Object.keys(f)) {
          for (const b of branches)
            f[`${githubLedgerBase("ybbarng/stardraw-ledger", b, id)}${path}`] =
              f[path];
          delete f[path];
        }
        if (withGenesis)
          f[`${RAW}/main/genesis.txt`] = genesisAnchorFile(SCHEDULE);
        f[`${RAW}/trial/${anchorPath(id, 1)}`] = good;
      });

    it("main의 genesis.txt로 장부 id를 찾고, 정식 전에는 trial 사본을 쓴다. 기준 주소만 바꾸면 서버와 같게 검사된다", async () => {
      const fetch = mirrored(["trial"]);
      const source = await findGitHubLedger({ fetch });
      expect(source).toMatchObject({ branch: "trial", ledger: id });
      expect(source.head.rounds).toBe(1);
      const result = await checkPublicLedger({
        base: source.base,
        fetch,
        beaconVerifier: () => true,
      });
      expect(result.problems).toEqual([]);
      expect(statusOf(result.items).anchor).toBe("pass");
    });

    it("main에 사본이 있으면 main(정식 시작 뒤에는 지난 시험 회차도 main에 있다)", async () => {
      const source = await findGitHubLedger({
        fetch: mirrored(["trial", "main"]),
      });
      expect(source.branch).toBe("main");
    });

    it("genesis.txt나 사본이 없으면 알린다", async () => {
      await expect(
        findGitHubLedger({ fetch: mirrored(["trial"], false) }),
      ).rejects.toThrow("에 genesis.txt가 없습니다");
      await expect(findGitHubLedger({ fetch: mirrored([]) })).rejects.toThrow(
        `장부 ${id}의 JSON 사본이 아직 없습니다`,
      );
    });

    it("genesis.txt를 받지 못했거나 모양이 틀린 것은 없는 것과 가른다", async () => {
      const answers = (body: string, status: number) =>
        findGitHubLedger({
          fetch: async () => new Response(body, { status }),
        });
      await expect(answers("", 503)).rejects.toThrow(
        "genesis.txt를 받지 못했습니다",
      );
      const cut = genesisAnchorFile(SCHEDULE).replace(
        /(genesis [0-9a-f]{63})[0-9a-f]/,
        "$1",
      );
      for (const body of ["다른 파일", cut])
        await expect(answers(body, 200)).rejects.toThrow(
          "genesis.txt 모양이 맞지 않습니다",
        );
    });
  });
});

describe("검사하지 않은 것은 통과로 보이지 않는다", () => {
  const RAW =
    "https://raw.githubusercontent.com/ybbarng/stardraw-ledger/refs/heads";
  const GENESIS_URL = `${RAW}/main/genesis.txt`;
  const ROUND_URL = `${RAW}/trial/${anchorPath(ledgerId(SCHEDULE), 1)}`;
  const down = () => Promise.reject(new TypeError("fetch failed"));
  /** 앵커 저장소의 두 파일이 있을 때, 없을 때(404), 받지 못할 때 두 앵커 항목의 상태와 덧말 */
  const anchorItems = async (
    genesis: "ok" | "missing" | "down",
    round: "ok" | "missing" | "down",
  ) => {
    const served = files((f) => {
      if (genesis === "ok") f[GENESIS_URL] = genesisAnchorFile(SCHEDULE);
      if (round === "ok")
        f[ROUND_URL] = anchorFile({
          ledger: ledgerId(SCHEDULE),
          round: 1,
          record: toHex(recordHash(RECORD)),
          seal: "-",
        });
    });
    const result = await checkServerLedger({
      base: "",
      beaconVerifier: () => true,
      fetch: (async (url: string) =>
        (url === GENESIS_URL && genesis === "down") ||
        (url === ROUND_URL && round === "down")
          ? down()
          : served(url)) as unknown as typeof fetch,
    });
    expect(result.items.filter((i) => i.status === "fail")).toEqual([]);
    const states = result.items.flatMap(({ id, status, detail }) =>
      id === "anchor-genesis" || id === "anchor" ? [[status, detail]] : [],
    );
    return { states, skipped: result.skipped };
  };

  it.each([
    [
      "없으면",
      "missing",
      ["skip", "앵커 저장소에 처음 일정표가 아직 없습니다"],
      ["skip", "앵커 저장소에 이 장부의 기록이 아직 없습니다"],
    ],
    [
      "받지 못하면",
      "down",
      ["skip", "앵커 저장소에서 처음 일정표를 받지 못했습니다"],
      ["skip", "앵커 저장소에서 기록을 받지 못했습니다"],
    ],
    ["같으면", "ok", ["pass", undefined], ["pass", undefined]],
  ] as const)(
    "앵커 파일이 %s 두 항목이 저마다 그렇게 적는다",
    async (_name, state, genesis, round) => {
      expect((await anchorItems(state, "ok")).states).toEqual([
        genesis,
        ["pass", undefined],
      ]);
      expect((await anchorItems("ok", state)).states).toEqual([
        ["pass", undefined],
        round,
      ]);
    },
  );

  it("앵커에서 받지 못한 것은 건너뜀 줄에도 남는다", async () => {
    expect((await anchorItems("down", "down")).skipped).toEqual([
      "앵커의 처음 일정표(받지 못함)",
      "1회차: 앵커(받지 못함)",
    ]);
  });

  /** 회차마다 앵커와 견준 결과를 바꿔 끼운 「앵커의 기록 해시」 항목 */
  const anchorRounds = async (
    compared: number[],
    missing: number[],
    unreachable: number[],
    beyond: AnchorsBeyond = { rounds: [], partial: false, saved: false },
  ) => {
    const report = await verifyLedger(SCHEDULE, [RECORD], [[]], [[]], {
      beaconVerifier: () => true,
    });
    const rounds = { compared, missing, unreachable };
    const item = checkItemsFrom(
      { ...report, anchors: { genesis: null, rounds } },
      [],
      {},
      beyond,
    ).find((i) => i.id === "anchor");
    return [item?.status, item?.detail];
  };

  it.each<[string, number[], number[], number[], boolean, string[]]>([
    [
      "세 회차까지는 검사하는 사이에 닫힌 것일 수 있어 통과에 적는다",
      [1, 2],
      [],
      [3, 4, 5],
      false,
      [
        "pass",
        "2개 가운데 2개 확인 / 앵커에는 있는데 이 장부에 없음: 3회차, 4회차, 5회차",
      ],
    ],
    [
      "셋을 넘으면 주의다",
      [1, 2],
      [],
      [3, 4, 5, 6],
      false,
      [
        "warn",
        "2개 가운데 2개 확인 / 앵커에는 있는데 이 장부에 없음: 3회차, 4회차, 5회차, 6회차",
      ],
    ],
    [
      "받아 둔 장부면 셋을 넘어도 통과에 적는다",
      [1, 2],
      [],
      [3, 4, 5, 6],
      true,
      [
        "pass",
        "2개 가운데 2개 확인 / 앵커에는 있는데 이 장부에 없음: 3회차, 4회차, 5회차, 6회차",
      ],
    ],
    [
      "뒤 회차가 있으면 이 장부의 끝 회차가 없는 것은 중간에 빠진 것이다",
      [1],
      [2],
      [3],
      false,
      [
        "warn",
        "2개 가운데 1개 확인 / 중간에 빠진 기록: 2회차 / 앵커에는 있는데 이 장부에 없음: 3회차",
      ],
    ],
    [
      "닫힌 회차가 없는 장부여도 셋을 넘으면 주의다",
      [],
      [],
      [1, 2, 3, 4],
      false,
      [
        "warn",
        "닫힌 회차가 없습니다 / 앵커에는 있는데 이 장부에 없음: 1회차, 2회차, 3회차, 4회차",
      ],
    ],
  ])(
    "앵커에만 있는 뒤 회차: %s",
    async (_name, compared, missing, rounds, saved, expected) => {
      const beyond = { rounds, partial: false, saved };
      expect(await anchorRounds(compared, missing, [], beyond)).toEqual(
        expected,
      );
    },
  );

  it("받지 못한 앵커 목록이 있으면 뒤 회차가 더 있는지 확인하지 못했다고 적는다", async () => {
    const beyond = { rounds: [], partial: true, saved: false };
    expect(await anchorRounds([1, 2], [], [], beyond)).toEqual([
      "pass",
      "2개 가운데 2개 확인 / 뒤 회차가 더 있는지 확인 못 함",
    ]);
  });

  it.each<[string, number[], number[], number[], string, string]>([
    ["닫힌 회차가 없으면", [], [], [], "skip", "닫힌 회차가 없습니다"],
    [
      "끝의 세 회차까지 없으면(아직 오르지 않았을 수 있다)",
      [1, 2, 3],
      [4, 5, 6],
      [],
      "pass",
      "6개 가운데 3개 확인 / 기록 없음: 4회차, 5회차, 6회차",
    ],
    [
      "끝에서 셋을 넘게 없으면(다섯까지만 적고 나머지는 수로)",
      [1, 2, 3],
      [4, 5, 6, 7, 8, 9, 10],
      [],
      "warn",
      "10개 가운데 3개 확인 / 기록 없음: 4회차, 5회차, 6회차, 7회차, 8회차 외 2개",
    ],
    [
      "일부를 받지 못하면(중간이어도)",
      [1, 3],
      [],
      [2],
      "pass",
      "3개 가운데 2개 확인 / 받지 못함: 2회차",
    ],
    [
      "없거나 받지 못해 견준 것이 없으면(셋을 넘게 없어도)",
      [],
      [2, 3, 4, 5],
      [1],
      "skip",
      "기록 없음: 2회차, 3회차, 4회차, 5회차 / 받지 못함: 1회차",
    ],
    [
      "뒤 회차는 있는데 앞 회차가 없으면",
      [1, 4],
      [2, 3, 5],
      [],
      "warn",
      "5개 가운데 2개 확인 / 중간에 빠진 기록: 2회차, 3회차 / 기록 없음: 5회차",
    ],
  ])(
    "앵커의 기록 해시는 %s 그렇게 적는다",
    async (_name, compared, missing, unreachable, status, detail) => {
      expect(await anchorRounds(compared, missing, unreachable)).toEqual([
        status,
        detail,
      ]);
    },
  );

  /** 처음 일정표만 바꿔 끼운 서버 장부 검사 */
  const checkWithSchedule = (schedule: unknown) =>
    checkServerLedger({
      base: "",
      beaconVerifier: () => true,
      fetch: files((f) => {
        f["/ledger/genesis.json"] = { v: 1, schedule };
      }),
    });
  const withEntry = (change: Partial<ScheduleEntry>) => ({
    ...SCHEDULE,
    entries: SCHEDULE.entries.map((e) => ({ ...e, ...change })),
  });

  it.each([
    ["빈 일정표", { ...SCHEDULE, entries: [] }],
    ["목록이 아닌 일정표", { ...SCHEDULE, entries: null }],
    ["음수 목표값", withEntry({ powTarget: -1 })],
    ["소수 목표값", withEntry({ powTarget: 1.5 })],
    ["4바이트를 넘는 회차 길이", withEntry({ length: 2 ** 32 })],
  ])(
    "%s도 오류로 멈추지 않고 처음 일정표가 실패한다",
    async (_name, schedule) => {
      const result = await checkWithSchedule(schedule);
      expect(result.stopped).toBe(true);
      expect(
        result.items.filter((i) => i.status === "fail").map((i) => i.id),
      ).toEqual(["genesis"]);
    },
  );

  it("처음 일정표가 틀리면 일정표를 따라가야 하는 항목은 모두 건너뜀이다", async () => {
    const result = await checkWithSchedule(withEntry({ powTarget: 0 }));
    expect(result).toMatchObject({
      stopped: true,
      mode: null,
      head: null,
      directors: null,
      operations: null,
      qualification: null,
    });
    expect(result.items.filter((i) => i.status !== "skip")).toEqual([
      {
        id: "genesis",
        label: "처음 일정표",
        status: "fail",
        detail: "처음 일정표: 작업 증명 목표값은 1~2^32-1 정수여야 합니다.",
      },
      // 회차 파일끼리만 견주는 항목은 일정표가 틀려도 볼 수 있다
      { id: "seal", label: "봉인 파일(seals)", status: "pass" },
      {
        id: "light",
        label: "가벼운 기록(요약이 회차 파일로 다시 계산한 값과 같다)",
        status: "pass",
        detail: "1회차 대조",
      },
    ]);
    // 까닭은 실패한 「처음 일정표」에 한 번만 적는다
    expect(result.items.filter((i) => i.status === "skip" && i.detail)).toEqual(
      [],
    );
    // 정상일 때와 같은 항목이 빠짐없이 보인다
    const usual = await checkWithSchedule(SCHEDULE);
    expect(result.items.map((i) => i.id)).toEqual(usual.items.map((i) => i.id));
  });

  it("가벼운 기록을 받지 못한 것은 빠지거나 다른 것과 가른다", async () => {
    const three = [1, 2, 3].map((round) => ({ ...RECORD, round }));
    const url = (r: number) => `/ledger/light/00000${r}.json`;
    /** 회차마다: 있음, 없음(404), 받지 못함, 다른 요약 */
    const light = async (
      ...states: ("ok" | "missing" | "down" | "lied" | "garbled")[]
    ) => {
      const served = files((f) => {
        for (const [i, record] of three.entries()) {
          const file = makeLightFile(toBase64Url(encodeRecord(record)), []);
          delete f[url(i + 1)];
          if (states[i] === "ok") f[url(i + 1)] = file;
          if (states[i] === "garbled") f[url(i + 1)] = "<html>";
          if (states[i] === "lied")
            f[url(i + 1)] = {
              ...file,
              summary: { ...file.summary, qualified: 3 },
            };
        }
      });
      const { status, detail } = await lightItem(
        "",
        (async (path: string) =>
          states.some((s, i) => s === "down" && path === url(i + 1))
            ? new Response("", { status: 400 })
            : served(path)) as unknown as typeof fetch,
        three,
        [],
      );
      return [status, detail];
    };
    expect(await light("ok", "ok", "ok")).toEqual(["pass", "3회차 대조"]);
    expect(await light("down", "down", "down")).toEqual([
      "skip",
      "가벼운 기록 파일을 받지 못했습니다",
    ]);
    expect(await light("ok", "down", "ok")).toEqual([
      "pass",
      "3회차 가운데 2회차 대조 / 받지 못함: 2회차",
    ]);
    expect(await light("down", "missing", "missing")).toEqual([
      "skip",
      "파일 없음: 2회차, 3회차 / 받지 못함: 1회차",
    ]);
    // 1회차를 받지 못해도 일부만 빠진 것은 실패다
    expect(await light("down", "missing", "ok")).toEqual([
      "fail",
      "2회차 가벼운 기록 파일이 없습니다.",
    ]);
    expect(await light("down", "lied", "ok")).toEqual([
      "fail",
      "2회차: 요약이 회차 파일로 다시 계산한 값과 다릅니다.",
    ]);
    expect(await light("ok", "garbled", "ok")).toEqual([
      "fail",
      "/ledger/light/000002.json의 모양이 맞지 않습니다.",
    ]);
  });

  it("지운 회차는 남긴 것만 봤다고 그 항목에 적는다", async () => {
    const report = await verifyLedger(SCHEDULE, [RECORD], [[]], [[]], {
      beaconVerifier: () => true,
      partialRounds: new Map([[1, { tickets: [], registrations: [] }]]),
    });
    expect(report.pruned).toEqual({ rounds: 1, tickets: 0, registrations: 0 });
    const noted = checkItemsFrom(
      { ...report, pruned: { rounds: 3, tickets: 2, registrations: 1 } },
      [],
      {},
    ).filter((i) => i.detail?.includes("지운"));
    const tickets = "예측서를 지운 지난 회차 3개는 남긴 예측서 2장만 확인";
    expect(noted.map((i) => [i.id, i.status, i.detail])).toEqual([
      [
        "registration",
        "pass",
        "등록을 지운 지난 회차 3개는 남긴 등록 1개만 확인",
      ],
      ["pow", "pass", `0장 계산 / ${tickets}`],
      ["qualification", "pass", tickets],
      ["ticket", "pass", tickets],
      ["merkle", "pass", tickets],
      ["draw", "pass", tickets],
    ]);
  });

  it("무효 회차의 관측 전 사본을 받지 못했으면 증거가 없는 것으로 넘기지 않는다", async () => {
    const voided = { ...RECORD, void: true, rootLoggedAt: 0 } as RoundRecord;
    const item = (fetchFn: typeof fetch) =>
      voidRoundsItem([voided], [[]], SCHEDULE, {
        anchorCopies: githubEarlySealSource({
          repo: "ybbarng/stardraw-ledger",
          genesis: SCHEDULE,
          fetchFn,
        }),
      });
    expect(await item(down)).toMatchObject({
      status: "warn",
      detail: "무효 1회: 1 / 관측 전 사본을 받지 못한 무효 회차: 1",
    });
    expect((await item(files())).detail).toBe("무효 1회: 1");
    // 받았지만 읽을 수 없는 사본
    const garbled = async () => new Response("<html>");
    expect((await item(garbled as unknown as typeof fetch)).detail).toBe(
      "무효 1회: 1 / 관측 전 사본의 모양이 맞지 않는 무효 회차: 1",
    );
  });

  it("무효 회차 사본의 토큰 칸을 읽을 수 없으면 검사가 멈추지 않고 모양이 맞지 않다고 적는다", async () => {
    const voided = { ...RECORD, void: true, rootLoggedAt: 0 } as RoundRecord;
    const item = await voidRoundsItem([voided], [[]], SCHEDULE, {
      earlySeals: async () => [
        {
          round: 1,
          digest: toHex(sealDigest(voided)),
          loggedAt: closesAt + 10,
          log: {
            kind: "tsa",
            tokens: [{ tsa: "digicert", genTime: closesAt + 10, token: "%" }],
          },
        },
      ],
    });
    expect(item.detail).toBe(
      "무효 1회: 1 / 받아 둔 봉인 파일의 모양이 맞지 않는 무효 회차: 1",
    );
  });

  it("무효 회차에 붙는 까닭 목록은 다섯까지만 적고 무효 회차 자체는 모두 적는다", async () => {
    const voided = Array.from({ length: 7 }, (_, i) => ({
      ...RECORD,
      round: i + 1,
      void: true,
      rootLoggedAt: 0,
    })) as RoundRecord[];
    const item = await voidRoundsItem(
      voided,
      voided.map(() => []),
      SCHEDULE,
      { earlySeals: async () => ["unknown"] },
    );
    expect(item.detail).toBe(
      "무효 7회: 1, 2, 3, 4, 5, 6, 7 / 관측 전 사본을 받지 못한 무효 회차: 1, 2, 3, 4, 5 외 2개",
    );
  });
});

describe("내 응모권 찾기", () => {
  it("공유 주소·영수증 앞자리·회차-일련번호를 읽는다", () => {
    const id = "ab".repeat(32);
    expect(
      parseTicketQuery(`https://game.byb.kr/stardraw/ticket#12-${id}`),
    ).toEqual({ round: 12, id });
    expect(parseTicketQuery("3 ABCD ef01 2345")).toEqual({
      round: 3,
      id: "abcdef012345",
    });
    expect(parseTicketQuery("3-abc")).toBeNull();
    expect(parseTicketQuery("0-abcdef012345")).toBeNull();
    expect(parseTicketQuery("abcdef012345")).toBeNull();
  });

  // 응모권 둘이 든 1회차(가짜 drand 서명)
  async function ledgerWithTickets(): Promise<{
    ledger: PublicLedger;
    ids: string[];
  }> {
    const keys = await signers(2);
    const prev = genesisHash(SCHEDULE);
    const registrations = await registerKeys(keys, prev);
    const tickets = await Promise.all(
      keys.map((k, i) => ticketFor(k, 1, [1, 2, 3, 4, 5, 6 + i], prev)),
    );
    const record = closeRound({
      schedule: SCHEDULE,
      round: 1,
      prev,
      tickets,
      registrations,
      rootLoggedAt: closesAt + 10,
      beacon: {
        round: drandRoundForClose(closesAt),
        signature: new Uint8Array(48).fill(7),
      },
    });
    return {
      ledger: {
        genesis: SCHEDULE,
        head: { rounds: 1, head: toHex(recordHash(record)), sealed: 1 },
        records: [record],
        tickets: [sortTickets(tickets)],
        registrations: [registrations],
        seals: [],
      },
      ids: tickets.map((t) => toHex(ticketId(t))),
    };
  }

  it("일련번호 앞자리로 찾아 머클 증명과 등수를 확인한다", async () => {
    const { ledger, ids } = await ledgerWithTickets();
    const id = ids[0] as string;
    const found = findTicket(ledger, { round: 1, id: id.slice(0, 12) });
    expect(found).toMatchObject({ found: true, id, included: true });
    if (found.found) {
      const record = ledger.records[0];
      const expected =
        ([1, 2, 3, 4, 5] as const).find((r) =>
          record?.winners[r].some((w) => toHex(w) === id),
        ) ?? null;
      expect(found.rank).toBe(expected);
    }
  });

  it("없는 일련번호, 닫히지 않은 회차는 이유와 함께 못 찾는다", async () => {
    const { ledger } = await ledgerWithTickets();
    expect(findTicket(ledger, { round: 1, id: "00000000" })).toMatchObject({
      found: false,
      reason: "1회차 예측서 2장 가운데 이 일련번호가 없습니다",
    });
    expect(findTicket(ledger, { round: 2, id: "00000000" })).toMatchObject({
      found: false,
    });
  });
});

describe("운영 기록이 실린 공개 장부(docs/36 11-12)", () => {
  async function opsLedger(serverKeyOf: (seal: Uint8Array) => Uint8Array) {
    const seal = await generateSigner();
    const [director] = await signers(1);
    const d = director as NonNullable<typeof director>;
    const op = await signAsSeal(
      {
        v: OP_VERSION,
        kind: "director-add",
        after: genesisHash(SCHEDULE),
        effectiveRound: 26,
        credentialId: d.credentialId,
        pub: d.publicKey,
      },
      seal,
    );
    const record = closeRound({
      schedule: SCHEDULE,
      round: 1,
      prev: genesisHash(SCHEDULE),
      tickets: [],
      rootLoggedAt: closesAt + 10,
      beacon: {
        round: drandRoundForClose(closesAt),
        signature: new Uint8Array(48).fill(7),
      },
      operations: [op],
    });
    const result = await checkServerLedger({
      base: "",
      anchorRepo: null,
      beaconVerifier: () => true,
      fetch: files((f) => {
        f["/ledger/head.json"] = {
          v: 1,
          rounds: 1,
          head: toHex(recordHash(record)),
          sealed: 1,
          serverKey: toBase64Url(serverKeyOf(seal.publicKey)),
        };
        f["/ledger/seals/000001.json"] = {
          v: 1,
          round: 1,
          digest: toHex(sealDigest(record)),
          loggedAt: record.rootLoggedAt,
        };
        f["/ledger/rounds/000001.json"] = {
          v: 1,
          record: toBase64Url(encodeRecord(record)),
          tickets: [],
          registrations: [],
        };
      }),
    });
    return { result, director: d };
  }

  it("관인 지정 기록은 국장 열쇠 내력에 지문과 함께 보이고, 관인이 head.json 서버 열쇠와 같으면 통과", async () => {
    const { result, director } = await opsLedger((k) => k);
    expect(result.problems).toEqual([]);
    expect(statusOf(result.items)["seal-key"]).toBe("pass");
    expect(statusOf(result.items).operations).toBe("pass");
    expect(result.directors).toEqual([
      {
        round: 1,
        action: "지정",
        fingerprint: directorFingerprint(director.publicKey),
        signedBy: "관인",
        effectiveRound: 26,
        status: "pending",
        cancelledIn: null,
      },
    ]);
  });

  it("장부의 관인이 head.json의 서버 열쇠와 다르면 실패", async () => {
    const other = (await generateSigner()).publicKey;
    const { result } = await opsLedger(() => other);
    expect(statusOf(result.items)["seal-key"]).toBe("fail");
  });
});

describe("장부 받기 — 묶음 파일과 낱개", () => {
  // 회차 n의 파일(모양만 본다: 받는 순서·조각 나누기 시험)
  const roundFile = (n: number) => ({
    v: 1,
    record: `r${n}`,
    tickets: [],
    registrations: [],
  });
  const sealFile = (n: number) => ({
    v: 1,
    round: n,
    digest: `d${n}`,
    loggedAt: n,
  });
  const bundle = (size: number, first: number) => ({
    v: 1,
    first,
    size,
    rounds: Array.from({ length: size }, (_, i) => roundFile(first + i)),
    seals: Array.from({ length: size }, (_, i) => sealFile(first + i)),
  });
  /** rounds개 회차가 닫힌 서버. withBundles면 다 찬 묶음을 함께 낸다 */
  function server(rounds: number, withBundles: boolean) {
    const files = new Map<string, unknown>();
    for (let n = 1; n <= rounds; n++) {
      files.set(roundFilePath(n), roundFile(n));
      files.set(sealFilePath(n), sealFile(n));
    }
    if (withBundles)
      for (const size of BUNDLE_SIZES)
        for (let first = 1; first + size - 1 <= rounds; first += size)
          files.set(bundleFilePath(size, first), bundle(size, first));
    const asked: string[] = [];
    const f = (async (url: string) => {
      asked.push(url);
      const body = files.get(url);
      return body === undefined
        ? new Response("없음", { status: 404 })
        : Response.json(body);
    }) as unknown as typeof fetch;
    return { f, asked, files };
  }

  it("큰 묶음부터 나누고, 맞지 않는 끝은 낱개로", () => {
    expect(ledgerPieces(1, 123)).toEqual([
      { first: 1, size: 100 },
      { first: 101, size: 10 },
      { first: 111, size: 10 },
      { first: 121, size: 1 },
      { first: 122, size: 1 },
      { first: 123, size: 1 },
    ]);
    // 중간부터(화면이 새로 닫힌 회차만 받을 때)는 경계가 맞는 곳만 묶음
    expect(ledgerPieces(5, 21).map((p) => p.size)).toEqual([
      1, 1, 1, 1, 1, 1, 10, 1,
    ]);
    expect(ledgerPieces(3, 2)).toEqual([]);
  });

  it("묶음이 있으면 묶음으로 받아 요청 수가 줄고, 결과는 낱개와 같다", async () => {
    const bundled = server(123, true);
    const single = server(123, false);
    const a = await loadRoundFiles("", bundled.f, 1, 123, { seals: true });
    const b = await loadRoundFiles("", single.f, 1, 123, { seals: true });
    expect(a).toEqual(b);
    expect(a.map((x) => x.seal?.round)).toEqual(
      Array.from({ length: 123 }, (_, i) => i + 1),
    );
    // 묶음 3개 + 낱개 3회차(회차·봉인 2개씩)
    expect(bundled.asked).toHaveLength(9);
    // 묶음을 내지 않는 서버: 묶음을 한 번씩 물어보고(404) 낱개로
    expect(single.asked).toHaveLength(3 + 123 * 2);
  });

  it("화면처럼 봉인 없이 받으면 낱개는 회차 파일만 받는다", async () => {
    const s = server(12, true);
    const out = await loadRoundFiles("", s.f, 1, 12);
    expect(out.map((x) => x.round.record)).toEqual(
      Array.from({ length: 12 }, (_, i) => `r${i + 1}`),
    );
    expect(out.every((x) => x.seal === undefined)).toBe(true);
    expect(s.asked.sort()).toEqual(
      [bundleFilePath(10, 1), roundFilePath(11), roundFilePath(12)].sort(),
    );
  });

  it("묶음의 모양이 틀리면(다른 구간) 멈춘다", async () => {
    const s = server(10, true);
    s.files.set(bundleFilePath(10, 1), bundle(10, 11));
    await expect(loadRoundFiles("", s.f, 1, 10)).rejects.toThrow(
      "모양이 맞지 않습니다",
    );
  });

  it("서버가 계속 막으면 쉬운 말로 알린다", async () => {
    const f = (async () =>
      new Response("", {
        status: 429,
        headers: { "retry-after": "0" },
      })) as unknown as typeof fetch;
    await expect(loadPublicLedger("", f)).rejects.toThrow(
      "/ledger/genesis.json을 받지 못했습니다. 서버가 요청이 많다며 잠시 막았습니다(429)",
    );
  });
});

describe("무효 회차를 따로 보인다(통과에 묻히지 않게)", () => {
  const rec = (round: number, isVoid: boolean) =>
    ({ ...RECORD, round, void: isVoid }) as RoundRecord;
  const withLive: Schedule = {
    ...SCHEDULE,
    entries: [
      ...SCHEDULE.entries,
      {
        ...(SCHEDULE.entries[0] as Schedule["entries"][number]),
        fromRound: 3,
        phase: "live",
      },
    ],
  };

  it("무효 회차가 없으면 통과, 있으면 주의로 회차 목록과 정식 단계 회차를 적는다", async () => {
    expect(await voidRoundsItem([rec(1, false)], [[]], SCHEDULE)).toMatchObject(
      {
        status: "pass",
      },
    );
    expect(
      await voidRoundsItem(
        [rec(1, true), rec(2, false), rec(3, true)],
        [[], [], []],
        withLive,
      ),
    ).toMatchObject({
      status: "warn",
      detail: "무효 2회: 1, 3 · 정식 단계 1회: 3",
    });
  });
});

describe("무효 회차를 결과보다 먼저 정하기(docs/36 11-20, 보안 표 O10)", () => {
  // 1회차를 운영자가 "봉인 증거를 못 받았다"며 무효로 닫은 장면
  const voided = { ...RECORD, void: true, rootLoggedAt: 0 } as RoundRecord;
  const drandRound = drandRoundForClose(closesAt);
  const tsa = new FakeTsa("tsa-a", () => RECORD.rootLoggedAt);
  const earlyFile = (genTime: number, digest = sealDigest(RECORD)) => ({
    round: 1,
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
  });
  const check = (files: ReturnType<typeof earlyFile>[]) =>
    voidRoundsItem([voided], [[]], SCHEDULE, {
      earlySeals: async (round) => (round === 1 ? files : []),
      tsaAuthorities: [tsa.authority],
    });

  it("추첨 전에 받은 봉인 증거가 나오면 무효로 닫은 장부는 실패다(증거를 숨기고 결과를 본 뒤 무효)", async () => {
    expect(await check([earlyFile(closesAt + 10)])).toMatchObject({
      status: "fail",
      detail:
        "1회: 결과 결정 전에 찍힌 맞는 시각 인증이 있는데 무효로 닫혔습니다. / 무효 1회: 1",
    });
  });

  it("drand 뒤에 찍힌 토큰이나 다른 봉인 값의 증거는 무효를 뒤집지 않는다(주의)", async () => {
    const late = drandTime(drandRound) + 1;
    expect((await check([earlyFile(late)])).status).toBe("warn");
    const other = sealDigest({ ...RECORD, count: 1 });
    expect((await check([earlyFile(closesAt + 10, other)])).status).toBe(
      "warn",
    );
  });

  it.each([
    { phase: "trial", branch: "trial", name: "시험" },
    { phase: "live", branch: "main", name: "정식" },
  ] as const)(
    "전체 검사는 $name 회차에서 앵커 저장소의 다른 사본을 실패로, 받아 둔 다른 파일을 주의로 가른다",
    async ({ phase, branch }) => {
      const schedule: Schedule = {
        ...SCHEDULE,
        entries: SCHEDULE.entries.map((e) => ({ ...e, phase })),
      };
      // 1회차가 무효로 닫힌 장부와, 예측서 목록이 다른 1회차의 봉인 파일
      const empty = closeRound({
        schedule,
        round: 1,
        prev: genesisHash(schedule),
        tickets: [],
        rootLoggedAt: 0,
        beacon: null,
      });
      const genTime = closesAt + 10;
      const other = earlyFile(genTime, sealDigest({ ...empty, count: 1 }));
      const path = earlySealPath(ledgerId(schedule), 1);
      const voidItem = async (
        published: Record<string, unknown>,
        kept?: PublicSealFile,
      ) => {
        const { items } = await checkPublicLedger({
          base: "",
          fetch: files((f) => {
            Object.assign(f, published);
            f["/ledger/genesis.json"] = { v: 1, schedule };
            f["/ledger/rounds/000001.json"] = {
              v: 1,
              record: toBase64Url(encodeRecord(empty)),
              tickets: [],
              registrations: [],
            };
          }),
          voidBeacon: async () => null,
          tsaAuthorities: [tsa.authority],
          ...(kept ? { earlySeals: async () => [kept] } : {}),
        });
        return items.find((i) => i.id === "void-rounds");
      };
      const raw =
        "https://raw.githubusercontent.com/ybbarng/stardraw-ledger/refs/heads";
      // 정식 회차만 묻는 커밋 시각
      const commits = `https://api.github.com/repos/ybbarng/stardraw-ledger/commits?sha=refs/heads/main&path=${encodeURIComponent(path)}&per_page=100`;
      const publish = (copy: unknown, committedAt: number) => {
        const date = new Date(committedAt * 1000).toISOString();
        return voidItem({
          [`${raw}/${branch}/${path}`]: copy,
          [commits]: [{ sha: "c1", commit: { committer: { date } } }],
        });
      };
      // 회차 칸을 바꿔 적은 사본도 토큰은 본다
      for (const copy of [other, { ...other, round: 9 }]) {
        const found = await publish(copy, genTime);
        expect(found?.status).toBe("fail");
        expect(found?.detail).toContain(
          `1회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 ${branch}/${path}).`,
        );
      }
      // 늦게 올린 사본은 정식 회차에서 규칙대로 무효다
      const late = await publish(
        earlyFile(genTime, sealDigest(empty)),
        drandTime(drandRound),
      );
      expect(late?.status).toBe(phase === "live" ? "warn" : "fail");
      const kept = await voidItem({}, other);
      expect(kept?.status).toBe("warn");
      expect(kept?.detail).toContain(
        "받아 둔 봉인 파일이 기록과 다른 무효 회차: 1",
      );
    },
  );

  it("무효가 아니었다면 나왔을 결과를 계산해, 1~3등이 있었으면 맨 앞에 적는다", async () => {
    const beacon = { round: drandRound, signature: new Uint8Array(48).fill(7) };
    const draw = drawNumbers(drawSeed(1, drandRandomness(beacon)));
    const winner = { numbers: draw.numbers } as Ticket;
    const item = await voidRoundsItem([voided], [[winner]], SCHEDULE, {
      beacon: async (r) => (r === drandRound ? beacon : null),
    });
    expect(item).toMatchObject({
      status: "warn",
      detail: "1회: 무효가 아니었다면 1등 1장 / 무효 1회: 1",
    });
    const unknown = await voidRoundsItem([voided], [[winner]], SCHEDULE, {
      beacon: async () => null,
    });
    expect(unknown.detail).toContain(
      "있었을 결과를 계산하지 못한 회차(drand를 받지 못함): 1",
    );
  });
});
