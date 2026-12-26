import { ManualClock } from "@game/fair-play";
import {
  checkGate,
  closeRound,
  drandRoundForClose,
  encodeRecord,
  generateSigner,
  genesisAnchorFile,
  genesisHash,
  githubLedgerBase,
  ledgerId,
  makeRegistration,
  type RoundRecord,
  recordHash,
  roundTimes,
  type Schedule,
  signRegistrationProof,
  signTicket,
  softPasskeySigner,
  toBase64Url,
  toHex,
  unsignedTicket,
} from "@game/stardraw-core";
import { describe, expect, it } from "vitest";

import { type GateSolver, inlineGateSolver } from "./gate-solver";
import {
  RETRY_STOP_BEFORE_CLOSE_MS,
  RemoteLedger,
  retryDelay,
} from "./remote-ledger";

/**
 * 서버 장부의 대비책(docs/36 11-16): 우리 서버가 응답하지 않으면(네트워크 오류·5xx)
 * 지난 회차를 앵커 저장소 사본(GitHub raw)에서 받고, 서버가 돌아오면 서버로 돌아온다
 */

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

/** 응모 없이 닫힌 n회차(가짜 drand 서명, 모양만 쓴다) */
function records(n: number): RoundRecord[] {
  const out: RoundRecord[] = [];
  let prev = genesisHash(SCHEDULE);
  for (let round = 1; round <= n; round++) {
    const { closesAt } = roundTimes(SCHEDULE, round);
    const record = closeRound({
      schedule: SCHEDULE,
      round,
      prev,
      tickets: [],
      rootLoggedAt: closesAt + 10,
      beacon: {
        round: drandRoundForClose(closesAt),
        signature: new Uint8Array(48).fill(7),
      },
    });
    out.push(record);
    prev = recordHash(record);
  }
  return out;
}

const SERVER = "https://game.byb.kr/stardraw-api";
const REPO = "ybbarng/stardraw-ledger";
const RAW = `https://raw.githubusercontent.com/${REPO}`;
const ID = ledgerId(SCHEDULE);

/** 장부 파일(서버 /ledger/… 와 사본이 같다). 회차 파일만 쓴다 */
function ledgerFiles(base: string, recs: RoundRecord[]) {
  const files: Record<string, unknown> = {
    [`${base}/ledger/genesis.json`]: { v: 1, schedule: SCHEDULE },
    [`${base}/ledger/head.json`]: {
      v: 1,
      rounds: recs.length,
      head: toHex(recordHash(recs.at(-1) as RoundRecord)),
      sealed: recs.length,
    },
  };
  for (const r of recs)
    files[`${base}/ledger/rounds/${String(r.round).padStart(6, "0")}.json`] = {
      v: 1,
      record: toBase64Url(encodeRecord(r)),
      tickets: [],
      registrations: [],
    };
  return files;
}

/**
 * 서버(3회차까지 닫힘)와 앵커 저장소 trial 사본(2회차까지).
 * server: "up"(응답), "down"(네트워크 오류), "502"(앞단이 서버에 닿지 못함)
 */
function world(clock: ManualClock) {
  const all = records(3);
  const files: Record<string, unknown> = {
    ...ledgerFiles(SERVER, all),
    ...ledgerFiles(githubLedgerBase(REPO, "trial", ID), all.slice(0, 2)),
    [`${RAW}/refs/heads/main/genesis.txt`]: genesisAnchorFile(SCHEDULE),
  };
  const { closesAt } = roundTimes(SCHEDULE, 4);
  const w = {
    server: "up" as "up" | "down" | "502",
    /** 서버 상태는 되지만 장부 파일만 502 */
    filesBroken: false,
    /** 서버가 알리는 응모 앞단 목표값(없으면 옛 서버처럼 알리지 않는다) */
    gateTarget: undefined as number | undefined,
    asked: [] as string[],
    fetch: (async (input: string | URL | Request) => {
      const url = String(input);
      w.asked.push(url);
      if (url.startsWith(SERVER)) {
        if (w.server === "down") throw new TypeError("Failed to fetch");
        if (w.server === "502" || (w.filesBroken && url.includes("/ledger/")))
          return new Response("", { status: 502 });
        if (url === `${SERVER}/api/state`)
          return Response.json({
            now: Math.floor(clock.now() / 1000),
            round: 4,
            records: 3,
            sealed: 3,
            head: toHex(recordHash(all[2] as RoundRecord)),
            entries: 0,
            ...(w.gateTarget ? { gateTarget: w.gateTarget } : {}),
            serverKey: "",
            mode: "trial",
          });
      }
      const body = files[url];
      if (body === undefined) return new Response("없음", { status: 404 });
      return typeof body === "string"
        ? new Response(body)
        : Response.json(body);
    }) as typeof fetch,
  };
  clock.advance((closesAt - 600) * 1000);
  return w;
}

function ledgerIn(
  w: ReturnType<typeof world>,
  clock: ManualClock,
  gateSolver?: GateSolver,
) {
  return new RemoteLedger({
    base: SERVER,
    clock,
    policy: { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
    fetch: w.fetch,
    ...(gateSolver ? { gateSolver } : {}),
  });
}

const githubAsked = (w: ReturnType<typeof world>) =>
  w.asked.filter((u) => u.startsWith(RAW));

describe("서버 장부: 앵커 저장소 대비책", () => {
  it("서버가 응답하면 서버만 쓴다", async () => {
    const clock = new ManualClock();
    const w = world(clock);
    const ledger = ledgerIn(w, clock);
    await ledger.settle();
    expect(ledger.closed()).toHaveLength(3);
    expect(githubAsked(w)).toEqual([]);
  });

  it("서버에 닿지 못하면 처음 일정표와 지난 회차를 사본에서 받고, 서버가 돌아오면 서버로 이어 받는다", async () => {
    const clock = new ManualClock();
    const w = world(clock);
    w.server = "down";
    const ledger = ledgerIn(w, clock);
    await ledger.settle();
    expect(ledger.closed().map((c) => c.record.round)).toEqual([1, 2]);
    expect(ledger.id()).toBe(`server:${toHex(genesisHash(SCHEDULE))}`);
    expect(ledger.status().round).toBe(4);
    // main에 사본이 없어 trial을 쓴다
    expect(githubAsked(w)).toContain(
      `${githubLedgerBase(REPO, "trial", ID)}/ledger/head.json`,
    );

    // 1초 뒤에는 서버를 다시 두드리지 않는다
    const before = w.asked.filter((u) => u.startsWith(SERVER)).length;
    clock.advance(1000);
    await ledger.settle();
    expect(w.asked.filter((u) => u.startsWith(SERVER))).toHaveLength(before);

    w.server = "up";
    clock.advance(10_000);
    await ledger.settle();
    expect(ledger.closed().map((c) => c.record.round)).toEqual([1, 2, 3]);
  });

  it("서버가 마지막으로 답한 때를 알린다(서버에 닿지 못하는 동안에는 그대로)", async () => {
    const clock = new ManualClock();
    const w = world(clock);
    const ledger = ledgerIn(w, clock);
    await ledger.settle();
    const answered = clock.now() / 1000;
    expect(ledger.status().checkedAt).toBe(answered);
    w.server = "down";
    clock.advance(60_000);
    await ledger.settle().catch(() => {});
    expect(ledger.status()).toMatchObject({
      now: answered + 60,
      checkedAt: answered,
    });
  });

  it("앞단이 5xx를 내도(서버 멈춤) 사본으로, 상태는 되는데 장부 파일만 5xx여도 사본에 있는 회차까지", async () => {
    const clock = new ManualClock();
    const w = world(clock);
    w.server = "502";
    const ledger = ledgerIn(w, clock);
    await ledger.settle();
    expect(ledger.closed()).toHaveLength(2);

    const clock2 = new ManualClock();
    const w2 = world(clock2);
    w2.filesBroken = true;
    w2.fetch = ((orig) =>
      (async (input: string | URL | Request) => {
        // 처음 일정표는 받아 둔 것으로 치고 회차 파일만 깨진다
        if (String(input) === `${SERVER}/ledger/genesis.json`)
          return Response.json({ v: 1, schedule: SCHEDULE });
        return orig(input);
      }) as typeof fetch)(w2.fetch);
    const other = ledgerIn(w2, clock2);
    await other.settle();
    expect(other.closed()).toHaveLength(2);
    expect(other.status().round).toBe(4);
  });

  it("사본도 받지 못하면 서버 오류를 그대로 던지고, 서버가 틀린 응답(4xx)이면 사본으로 넘어가지 않는다", async () => {
    const clock = new ManualClock();
    const w = world(clock);
    w.server = "down";
    const ledger = new RemoteLedger({
      base: SERVER,
      clock,
      policy: { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
      fetch: w.fetch,
      anchorRepo: "someone/elsewhere",
    });
    await expect(ledger.settle()).rejects.toThrow("Failed to fetch");

    const clock2 = new ManualClock();
    const w2 = world(clock2);
    const notFound = ledgerIn(
      {
        ...w2,
        fetch: (async (input: string | URL | Request) =>
          String(input).startsWith(SERVER)
            ? new Response("", { status: 404 })
            : w2.fetch(input)) as typeof fetch,
      },
      clock2,
    );
    await expect(notFound.settle()).rejects.toThrow("(404)");
    expect(githubAsked(w2)).toEqual([]);
  });
});

describe("응모 요청: 작업 증명 줄이 가득 찼을 때(D2, docs/36 11-30)", () => {
  /**
   * 응모 요청에 정해 둔 응답을 차례로 내는 가짜 서버(나머지 요청은 world 그대로). 다 쓰면 마지막 응답을 되풀이한다.
   * `random`은 흔들림 값, `beforeClose`는 4회차 마감까지 남은 초. 다시 내기 전 기다림(ms)을 모은다
   */
  async function setup(
    statuses: number[],
    options: { random?: number; beforeClose?: number } = {},
  ) {
    const clock = new ManualClock();
    const w = world(clock);
    let posts = 0;
    const waits: number[] = [];
    const ledger = new RemoteLedger({
      base: SERVER,
      clock: {
        now: () => clock.now(),
        after: (ms, fn) => {
          waits.push(ms);
          return clock.after(ms, fn);
        },
      },
      policy: { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
      random: () => options.random ?? 0,
      fetch: (async (input: string | URL | Request) => {
        if (String(input) !== `${SERVER}/api/enter`) return w.fetch(input);
        const status = statuses[Math.min(posts++, statuses.length - 1)] ?? 200;
        return status === 200
          ? Response.json({ receivedAt: 1 })
          : Response.json({ error: `거절 ${status}` }, { status });
      }) as typeof fetch,
    });
    // world는 마감 600초 전에 둔다
    if (options.beforeClose !== undefined)
      clock.advance((600 - options.beforeClose) * 1000);
    await ledger.settle();
    const signer = softPasskeySigner(await generateSigner());
    const ticket = await signTicket(
      signer,
      unsignedTicket(signer, 4, [1, 2, 3, 4, 5, 6]),
      0,
    );
    return { clock, ledger, ticket, posts: () => posts, waits };
  }

  /** 시계를 0.1초씩 옮기며 일이 끝날 때까지 기다린다(조건으로, 상한은 멈춘 시험을 잡는 안전장치) */
  async function drive<T>(clock: ManualClock, run: Promise<T>) {
    let done = false;
    const watched = run.finally(() => {
      done = true;
    });
    watched.catch(() => {});
    for (let i = 0; i < 1000 && !done; i++) {
      await new Promise((r) => setTimeout(r, 0));
      clock.advance(100);
    }
    return watched;
  }

  it("흔들림: 1~4초 무작위에 차례로 0.5초씩 더하고, 4번째부터는 그대로", () => {
    expect([1, 2, 3, 4, 9].map((k) => retryDelay(k, 0))).toEqual([
      1000, 1500, 2000, 2500, 2500,
    ]);
    expect([1, 2, 3, 4, 9].map((k) => retryDelay(k, 0.5))).toEqual([
      2500, 3000, 3500, 4000, 4000,
    ]);
    expect([1, 2, 3, 4].map((k) => retryDelay(k, 0.999))).toEqual([
      3997, 4497, 4997, 5497,
    ]);
  });

  it("503이면 흔들어 기다린 뒤 다시 내 받는다", async () => {
    const s = await setup([503, 503, 200], { random: 0.5 });
    await expect(drive(s.clock, s.ledger.submit(s.ticket))).resolves.toEqual({
      receivedAt: 1,
    });
    expect(s.posts()).toBe(3);
    expect(s.waits).toEqual([2500, 3000]);
  });

  it("마감 5초 전까지만 다시 내고, 상한(429)은 다시 내지 않는다", async () => {
    // 마감 20초 전: 마지막으로 낼 수 있는 때는 15초 뒤. 0 → 1 → 2.5 → 4.5 → 7 → 9.5 → 12 → 14.5초에 내고, 다음(17초)은 넘는다
    const busy = await setup([503], { beforeClose: 20 });
    await expect(
      drive(busy.clock, busy.ledger.submit(busy.ticket)),
    ).rejects.toThrow("거절 503");
    expect(busy.posts()).toBe(8);
    expect(busy.waits).toEqual([1000, 1500, 2000, 2500, 2500, 2500, 2500]);
    expect(RETRY_STOP_BEFORE_CLOSE_MS).toBe(5000);
    // 마감 6초 전이면 1초만 기다려도 마감 5초 전을 넘지 않으니 한 번 더, 그 뒤로는 그만
    const late = await setup([503], { beforeClose: 6 });
    await expect(
      drive(late.clock, late.ledger.submit(late.ticket)),
    ).rejects.toThrow("거절 503");
    expect(late.posts()).toBe(2);
    const limited = await setup([429]);
    await expect(limited.ledger.submit(limited.ticket)).rejects.toThrow(
      "거절 429",
    );
    expect(limited.posts()).toBe(1);
  });
});

describe("응모 앞단 작업 증명(docs/36 11-31)", () => {
  /** 등록·응모 요청 본문을 모으는 가짜 서버. 푼 횟수를 센다 */
  async function setup(gateTarget?: number) {
    const clock = new ManualClock();
    const w = world(clock);
    w.gateTarget = gateTarget;
    const posts: { path: string; body: Record<string, unknown> }[] = [];
    let solved = 0;
    const ledger = ledgerIn(
      {
        ...w,
        fetch: (async (input: string | URL | Request, init?: RequestInit) => {
          const url = String(input);
          if (init?.method !== "POST") return w.fetch(input);
          posts.push({
            path: url.slice(SERVER.length),
            body: JSON.parse(String(init.body)),
          });
          return url.endsWith("/api/register")
            ? Response.json({ round: 4 })
            : Response.json({ receivedAt: 1 });
        }) as typeof fetch,
      },
      clock,
      (head, pub, target) => {
        solved++;
        return inlineGateSolver(head, pub, target);
      },
    );
    await ledger.settle();
    const signer = softPasskeySigner(await generateSigner());
    const head = ledger.head();
    const registration = await makeRegistration(
      signer,
      signer.credentialId,
      head,
      2 ** 31,
      { params: { memorySize: 8, iterations: 1 } },
    );
    if (!registration) throw new Error("등록을 만들지 못했다");
    const proof = await signRegistrationProof(signer, registration);
    const ticket = await signTicket(
      signer,
      unsignedTicket(signer, 4, [1, 2, 3, 4, 5, 6]),
      0,
    );
    return {
      ledger,
      signer,
      head,
      registration,
      proof,
      ticket,
      posts,
      solved: () => solved,
    };
  }

  it("서버가 목표값을 알리면 응모 화면에서 한 번 풀어 두고, 등록과 응모에 같은 답을 붙인다", async () => {
    const target = 2 ** 31;
    const s = await setup(target);
    s.ledger.prepare(s.signer.publicKey);
    s.ledger.prepare(s.signer.publicKey);
    await s.ledger.register(s.registration, s.proof, s.head);
    await s.ledger.submit(s.ticket);
    expect(s.solved()).toBe(1);
    const gates = s.posts.map((p) => p.body.gate);
    expect(s.posts.map((p) => p.path)).toEqual(["/api/register", "/api/enter"]);
    expect(gates[0]).toBe(gates[1]);
    expect(
      await checkGate(s.head, s.signer.publicKey, gates[0] as number, target),
    ).toBe(true);
  });

  it("옛 서버(목표값을 알리지 않음)에는 답을 붙이지 않고 풀지도 않는다", async () => {
    const s = await setup();
    s.ledger.prepare(s.signer.publicKey);
    await s.ledger.submit(s.ticket);
    expect(s.solved()).toBe(0);
    expect(s.posts[0]?.body).not.toHaveProperty("gate");
  });
});
