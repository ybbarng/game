import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ManualClock } from "@game/fair-play";
import {
  ByteWriter,
  concat,
  type DrandBeacon,
  decodeRecord,
  decodeRegistration,
  decodeTicket,
  drandRandomness,
  drandRoundForClose,
  drandTime,
  drawNumbers,
  drawSeed,
  encodeRegistration,
  encodeRegistrationProof,
  encodeTicket,
  fromBase64Url,
  fromHex,
  generateSigner,
  type KeyRegistration,
  leafHash,
  makeRegistration,
  makeTicket,
  OBSERVE_SECONDS,
  type PowParams,
  p1363ToDer,
  type QualHolding,
  type RekorLog,
  type RoundRecord,
  roundTimes,
  type Schedule,
  type SoftPasskey,
  sha256,
  signRegistrationProof,
  softPasskeySigner,
  solveGate,
  type Ticket,
  taggedHash,
  toHex,
} from "@game/stardraw-core";

import { DEFAULT_PREFIX_LIMITS } from "./config";
import {
  type FrontGateOptions,
  type QualificationOptions,
  StardrawServer,
} from "./engine";
import {
  type Anchor,
  type DrandSource,
  LocalRootLog,
  type LogOptions,
  type LogResult,
  noAnchor,
  type RootLog,
} from "./outside";
import type { PowChecker } from "./pow-pool";
import {
  type GenesisFile,
  type HeadFile,
  Publisher,
  pad,
  type RoundFile,
} from "./publish";
import { DEFAULT_RELAY_LIMITS, Relay, type RelayLimits } from "./relay";
import { loadServerKey, type ServerKey } from "./server-key";
import { Store } from "./store";

/**
 * 시험 도구. 작업 증명은 가장 작은 메모리와 넉넉한 목표값으로 몇 번 만에 풀린다.
 * drand는 회차마다 정해진 가짜 서명(검사기는 서명 확인을 바꿔 끼운다), 로그는 지금 시각을 적는다.
 */

export const TEST_POW: PowParams = { memorySize: 8, iterations: 1 };
export const EASY = 2 ** 31;
/** 시험 앞단 작업 증명: 가벼운 세기, 평균 2번(docs/36 11-31) */
export const TEST_GATE: FrontGateOptions & { params: PowParams } = {
  target: EASY,
  params: { memorySize: 8, iterations: 1 },
};
// 2026-10-29 14:55 KST. 1회차 마감 15:55, 추첨 16:00(매시 정각 추첨 · 55분 마감)
export const EPOCH = 1793253300;

export const SCHEDULE: Schedule = {
  epoch: EPOCH,
  entries: [
    {
      fromRound: 1,
      length: 3600,
      closeMargin: 5,
      powTarget: EASY,
      registerPowTarget: EASY,
    },
  ],
};

export function fakeBeacon(round: number): DrandBeacon {
  const tag = (i: number) =>
    taggedHash("test/beacon", new ByteWriter().u64(round).u8(i).done());
  return { round, signature: concat(tag(0), tag(1).slice(0, 16)) };
}

/** 정해진 가짜 drand. `missing`에 든 회차는 아직 안 나온 것처럼 null */
export class FakeDrand implements DrandSource {
  missing = new Set<number>();
  async get(round: number): Promise<DrandBeacon | null> {
    return this.missing.has(round) ? null : fakeBeacon(round);
  }
}

/** 실패를 흉내 내는 로그 */
export class SwitchLog implements RootLog {
  failing = false;
  constructor(private readonly inner: RootLog) {}
  async log(
    digest: Uint8Array,
    options?: LogOptions,
  ): Promise<LogResult | null> {
    return this.failing ? null : this.inner.log(digest, options);
  }
  held(digest: Uint8Array): LogResult | null {
    return this.inner.held(digest);
  }
  verify(digest: Uint8Array, result: LogResult): Promise<boolean> {
    return this.inner.verify(digest, result);
  }
}

/** 회차 k에 나올 당첨 번호(가짜 drand라 미리 안다) */
export function drawOf(round: number) {
  const { closesAt } = roundTimes(SCHEDULE, round);
  return drawNumbers(
    drawSeed(round, drandRandomness(fakeBeacon(drandRoundForClose(closesAt)))),
  );
}

export interface Rig {
  dir: string;
  clock: ManualClock;
  store: Store;
  engine: StardrawServer;
  relay: Relay;
  drand: FakeDrand;
  log: SwitchLog;
  serverKey: ServerKey;
  logs: string[];
  /** 앞단 작업 증명 설정(켰을 때만). enter·registerOnly가 이것으로 답을 풀어 붙인다 */
  frontGate?: FrontGateOptions;
  /** 시계를 초 단위 시각으로 옮기고 할 일을 한다 */
  at(seconds: number): Promise<void>;
  /** 회차를 정상으로 끝낸다: 마감 때 봉인하고, drand 시각에 추첨한다 */
  finish(round: number): Promise<void>;
  close(): void;
}

export async function makeRig(
  limits: {
    entriesPerPrefixPerRound?: number;
    registrationsPerPrefixPerDay?: number;
    /** 당첨자 확인 요청 상한(기본 DEFAULT_RELAY_LIMITS) */
    relay?: Partial<RelayLimits>;
    /** 처음 일정표(기본 SCHEDULE). 데이터 폴더에 장부가 있으면 그것이 우선이다 */
    schedule?: Schedule;
    /** 이미 있는 데이터 폴더(서버를 다시 띄우는 시험). 없으면 새 임시 폴더 */
    dir?: string;
    /** 시계를 놓을 시각(초, 기본 EPOCH) */
    at?: number;
    /** 투명성 로그(기본: 지금 시각을 적는 가짜). 서버 열쇠·시계를 받아 만든다 */
    rootLog?: (serverKey: ServerKey, clock: ManualClock) => RootLog;
    /** 앵커(기본: 남기지 않음) */
    anchor?: Anchor;
    /** 지난 회차 사본 커밋 하나의 글 크기 상한(기본 엔진 값) */
    mirrorCommitBytes?: number;
    /** 서버 열쇠(기본: 새로 만듦) */
    serverKey?: ServerKey;
    /** 다음 관인 열쇠(관인 교체, 기본: 없음) */
    nextServerKey?: ServerKey;
    /** 장부의 관인과 열쇠 파일이 다를 때(기본 refuse) */
    sealKeyMismatch?: "refuse" | "log";
    /** 서버 설정의 국장 열쇠(STARDRAW_DIRECTOR_KEYS) */
    directorKeys?: { credentialId: Uint8Array; pub: Uint8Array }[];
    /** 상품 자격 발급 설정 */
    qualification?: QualificationOptions;
    /** 작업 증명 확인(기본: 같은 스레드에서 실제 계산) */
    powChecker?: PowChecker;
    /** 응모 앞단 작업 증명(기본: 끔) */
    frontGate?: FrontGateOptions;
    /** Argon2 줄 길이(기본 32) */
    argonQueue?: number;
  } = {},
): Promise<Rig> {
  const dir = limits.dir ?? mkdtempSync(join(tmpdir(), "stardraw-"));
  const clock = new ManualClock();
  clock.advance((limits.at ?? EPOCH) * 1000);
  const store = new Store(join(dir, "stardraw.sqlite"));
  const drand = new FakeDrand();
  // 서버 열쇠를 주지 않으면 데이터 폴더의 열쇠 파일(없으면 만든다). 같은 폴더로 다시 띄우면 운영처럼 같은 관인
  const serverKey =
    limits.serverKey ??
    (await loadServerKey(join(dir, "server-key.pkcs8"), true));
  const log = new SwitchLog(
    limits.rootLog
      ? limits.rootLog(serverKey, clock)
      : new LocalRootLog(() => Math.floor(clock.now() / 1000)),
  );
  const logs: string[] = [];
  const engine = new StardrawServer({
    store,
    publisher: new Publisher(join(dir, "ledger")),
    clock,
    schedule: limits.schedule ?? SCHEDULE,
    pow: TEST_POW,
    policy: { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
    serverKey,
    ...(limits.nextServerKey ? { nextServerKey: limits.nextServerKey } : {}),
    ...(limits.sealKeyMismatch
      ? { sealKeyMismatch: limits.sealKeyMismatch }
      : {}),
    drand,
    rootLog: log,
    anchor: limits.anchor ?? noAnchor,
    ...(limits.mirrorCommitBytes
      ? { mirrorCommitBytes: limits.mirrorCommitBytes }
      : {}),
    limits: {
      entriesPerPrefixPerRound:
        limits.entriesPerPrefixPerRound ??
        DEFAULT_PREFIX_LIMITS.entriesPerPrefixPerRound,
      registrationsPerPrefixPerDay:
        limits.registrationsPerPrefixPerDay ??
        DEFAULT_PREFIX_LIMITS.registrationsPerPrefixPerDay,
      argonConcurrency: 2,
      argonQueue: limits.argonQueue ?? 32,
    },
    sealDeadline: 180,
    ...(limits.directorKeys ? { directorKeys: limits.directorKeys } : {}),
    ...(limits.qualification ? { qualification: limits.qualification } : {}),
    ...(limits.powChecker ? { powChecker: limits.powChecker } : {}),
    ...(limits.frontGate ? { frontGate: limits.frontGate } : {}),
    log: (m) => logs.push(m),
  });
  try {
    await engine.ready();
  } catch (err) {
    store.close();
    throw err;
  }
  const relay = new Relay(
    store,
    clock,
    { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] },
    { ...DEFAULT_RELAY_LIMITS, ...limits.relay },
    (pub) => engine.isActiveDirector(pub),
  );
  const at = async (seconds: number) => {
    const now = clock.now();
    if (seconds * 1000 > now) clock.advance(seconds * 1000 - now);
    await engine.tick();
  };
  return {
    dir,
    clock,
    store,
    engine,
    relay,
    drand,
    log,
    serverKey,
    logs,
    at,
    ...(limits.frontGate ? { frontGate: limits.frontGate } : {}),
    async finish(round) {
      const { closesAt } = roundTimes(engine.schedule(), round);
      await at(closesAt);
      // 정식 회차는 관측 전 사본을 확인한 뒤에 봉인을 공개한다(docs/36 11-51). 운영은 1초마다 진행하므로
      // 앵커 흐름이 돌고 있었으면 그 뒤에 올린다. 그 흉내로 앵커가 끝난 뒤 한 번 더 진행한다
      if (store.pendingSeal()) {
        await engine.earlySealIdle();
        await engine.anchorIdle();
        await at(closesAt + 1);
        await engine.earlySealIdle();
      }
      await at(drandTime(drandRoundForClose(closesAt)));
      // 관측 1분(모두의 의무 시간)이 지나야 다음 회차를 받는다
      await at(drandTime(drandRoundForClose(closesAt)) + OBSERVE_SECONDS);
    },
    close() {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/**
 * 시험 HTTP 서버를 바로 닫는다. `close()`만 부르면 받는 쪽이 붙잡고 있는 연결(다 읽지 않은 응답 등)이
 * 끊길 때까지 기다려, 부하 아래에서 가끔 3초씩 멈췄다(2026-11-01). 남은 연결을 모두 끊고 닫는다
 */
export function stopServer(server: {
  close(cb: () => void): unknown;
  closeAllConnections(): void;
}): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

/** 회차 k의 drand 시각(추첨이 되는 때) */
export function drawTimeOf(round: number): number {
  return drandTime(drandRoundForClose(roundTimes(SCHEDULE, round).closesAt));
}

export interface Player {
  signer: SoftPasskey;
  registered: boolean;
}

export async function player(): Promise<Player> {
  return {
    signer: softPasskeySigner(await generateSigner()),
    registered: false,
  };
}

/** 응모권(과 처음이면 열쇠 등록)을 만든다 */
export async function entryFor(
  p: Player,
  round: number,
  numbers: number[],
  challenge: Uint8Array,
  qual?: QualHolding | null,
): Promise<{ ticket: Ticket; registration?: KeyRegistration }> {
  const ticket = await makeTicket(
    p.signer,
    round,
    numbers,
    challenge,
    EASY,
    { params: TEST_POW },
    qual,
  );
  if (!ticket) throw new Error("예측서를 만들지 못했다");
  if (p.registered) return { ticket };
  const registration = await makeRegistration(
    p.signer,
    p.signer.credentialId,
    challenge,
    EASY,
    { params: TEST_POW },
  );
  if (!registration) throw new Error("등록을 만들지 못했다");
  return { ticket, registration };
}

/** 앞단 작업 증명 답(앞단을 켠 rig만, 화면이 하는 것처럼 문제 값과 열쇠로 푼다) */
export async function gateFor(
  rig: Rig,
  pub: Uint8Array,
  head: Uint8Array = rig.engine.head(),
): Promise<{ gate?: number }> {
  const g = rig.frontGate;
  if (!g) return {};
  const n = await solveGate(head, pub, g.target, {
    ...(g.params ? { params: g.params } : {}),
  });
  if (n === null) throw new Error("앞단을 풀지 못했다");
  return { gate: n };
}

/** 엔진에 낸다(성공하면 그 사람은 등록된 것으로 친다) */
export async function enter(
  rig: Rig,
  p: Player,
  numbers: number[],
  ip = "203.0.113.7",
  qual?: QualHolding | null,
) {
  const round = rig.engine.state().round;
  const { ticket, registration } = await entryFor(
    p,
    round,
    numbers,
    rig.engine.head(),
    qual,
  );
  const receipt = await rig.engine.submit({
    ticket: encodeTicket(ticket),
    ...(registration ? { registration: encodeRegistration(registration) } : {}),
    ...(await gateFor(rig, ticket.pub)),
    ip,
  });
  p.registered = true;
  return { ticket, receipt };
}

/** 응모 없이 등록만 올린다(우주인 등록 직후, 패스키 서명으로 증명) */
export async function registerOnly(
  rig: Rig,
  p: Player,
  ip = "203.0.113.7",
  head: Uint8Array = rig.engine.head(),
) {
  const registration = await makeRegistration(
    p.signer,
    p.signer.credentialId,
    head,
    EASY,
    { params: TEST_POW },
  );
  if (!registration) throw new Error("등록을 만들지 못했다");
  const proof = await signRegistrationProof(p.signer, registration);
  const out = await rig.engine.register({
    registration: encodeRegistration(registration),
    proof: encodeRegistrationProof(proof),
    head: toHex(head),
    ...(await gateFor(rig, registration.pub, head)),
    ip,
  });
  p.registered = true;
  return out;
}

/** 서버가 쓴 공개 장부 파일만 읽는다(검사기가 내려받는 것과 같다) */
export function readLedger(dir: string) {
  const ledger = join(dir, "ledger");
  const genesisFile = JSON.parse(
    readFileSync(join(ledger, "genesis.json"), "utf8"),
  ) as GenesisFile;
  const genesis = genesisFile.schedule;
  const head = JSON.parse(
    readFileSync(join(ledger, "head.json"), "utf8"),
  ) as HeadFile;
  const records: RoundRecord[] = [];
  const tickets: Ticket[][] = [];
  const registrations: KeyRegistration[][] = [];
  for (let r = 1; r <= head.rounds; r++) {
    const file = JSON.parse(
      readFileSync(join(ledger, "rounds", `${pad(r)}.json`), "utf8"),
    ) as RoundFile;
    records.push(decodeRecord(fromBase64Url(file.record)));
    tickets.push(file.tickets.map((t) => decodeTicket(fromBase64Url(t))));
    registrations.push(
      file.registrations.map((x) => decodeRegistration(fromBase64Url(x))),
    );
  }
  const seals = readdirSync(join(ledger, "seals")).length;
  return { genesis, head, records, tickets, registrations, seals };
}

/** 장부 seals/N 파일의 로그 증거(Rekor 항목 등) */
export function readSealLog(dir: string, round: number): unknown {
  const file = JSON.parse(
    readFileSync(join(dir, "ledger", "seals", `${pad(round)}.json`), "utf8"),
  ) as { log: unknown };
  return file.log;
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

/**
 * 가짜 Rekor: 자기 로그 열쇠(P-256)로 진짜와 같은 모양의 응답을 만든다(SET·체크포인트 서명, 잎 하나짜리 트리).
 * 검사기는 이 로그 정의(`log`)를 받아 진짜와 같은 규칙으로 확인한다.
 */
export class FakeRekor {
  /** 다음 응답 상태(201이 정상) */
  status = 201;
  /** SET을 일부러 틀리게 */
  tamperSet = false;
  posts = 0;

  private constructor(
    readonly log: RekorLog,
    private readonly key: CryptoKeyPair,
    private readonly nowSeconds: () => number,
  ) {}

  static async create(nowSeconds: () => number): Promise<FakeRekor> {
    const key = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    );
    const spki = new Uint8Array(
      await crypto.subtle.exportKey("spki", key.publicKey),
    );
    return new FakeRekor(
      {
        name: "fake.rekor.test",
        url: "https://fake.rekor.test",
        publicKeySpki: b64(spki),
        logID: toHex(sha256(spki)),
      },
      key,
      nowSeconds,
    );
  }

  private async signDer(message: Uint8Array): Promise<Uint8Array> {
    const raw = new Uint8Array(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        this.key.privateKey,
        new Uint8Array(message),
      ),
    );
    return p1363ToDer(raw);
  }

  fetch: typeof fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    if (!url.endsWith("/api/v1/log/entries") || init?.method !== "POST")
      return new Response("not found", { status: 404 });
    this.posts++;
    if (this.status !== 201)
      return new Response("오류", { status: this.status });
    const body = new TextEncoder().encode(String(init.body));
    const bodyB64 = b64(body);
    const integratedTime = this.nowSeconds();
    const logIndex = this.posts;
    const root = leafHash(body);
    const text = `${this.log.name} - 1\n1\n${b64(root)}\n`;
    const cpSig = concat(
      fromHex(this.log.logID).slice(0, 4),
      await this.signDer(new TextEncoder().encode(text)),
    );
    const checkpoint = `${text}\n— ${this.log.name} ${b64(cpSig)}\n`;
    const setPayload = `{"body":${JSON.stringify(bodyB64)},"integratedTime":${integratedTime + (this.tamperSet ? 1 : 0)},"logID":${JSON.stringify(this.log.logID)},"logIndex":${logIndex}}`;
    const set = await this.signDer(new TextEncoder().encode(setPayload));
    const uuid = toHex(sha256(body));
    return new Response(
      JSON.stringify({
        [uuid]: {
          body: bodyB64,
          integratedTime,
          logID: this.log.logID,
          logIndex,
          verification: {
            inclusionProof: {
              checkpoint,
              hashes: [],
              logIndex: 0,
              rootHash: toHex(root),
              treeSize: 1,
            },
            signedEntryTimestamp: b64(set),
          },
        },
      }),
      { status: 201 },
    );
  }) as typeof fetch;
}

/** 이만큼 겹칠 때마다 모든 파일을 한 번 편다 */
const TREE_LAYERS = 64;

/**
 * 가짜 GitHub의 파일 묶음 하나: 앞 묶음에서 바뀐 파일만 든다. 커밋마다 모두 베끼면 회차가 수천인 장부의 리허설에서
 * 메모리를 몇 GB씩 쓴다. sha는 실제 git과 달리 앞 묶음과 바뀐 것으로 정한다
 */
class FileTree {
  readonly sha: string;
  private readonly depth: number;
  private readonly all: ReadonlyMap<string, string> | null;

  constructor(
    private readonly base: FileTree | null,
    private readonly changes: ReadonlyMap<string, string>,
  ) {
    this.depth = base ? base.depth + 1 : 0;
    this.sha = createHash("sha1")
      .update(JSON.stringify([base?.sha ?? "", ...changes]))
      .digest("hex");
    this.all = this.depth % TREE_LAYERS === 0 ? this.merged() : null;
  }

  private merged(): Map<string, string> {
    const layers: ReadonlyMap<string, string>[] = [this.changes];
    for (let t = this.base; t; t = t.all ? null : t.base)
      layers.push(t.all ?? t.changes);
    return new Map(layers.reverse().flatMap((l) => [...l]));
  }

  files(): ReadonlyMap<string, string> {
    return this.all ?? this.merged();
  }

  get(path: string): string | undefined {
    let t: FileTree = this;
    while (!t.all) {
      const text = t.changes.get(path);
      if (text !== undefined || !t.base) return text;
      t = t.base;
    }
    return t.all.get(path);
  }

  has(path: string): boolean {
    return this.get(path) !== undefined;
  }

  /** `before`와 그 파일이 다른지 */
  differs(before: FileTree | undefined, path: string): boolean {
    if (before === this.base && !this.changes.has(path)) return false;
    return before?.get(path) !== this.get(path);
  }

  /** `before`와 다른 파일의 경로 */
  changedFrom(before: FileTree | undefined): string[] {
    const paths = before === this.base ? this.changes : this.files();
    return [...paths.keys()].filter((path) => this.differs(before, path));
  }
}

/**
 * 가짜 GitHub(앵커): Contents API(파일 하나 읽기·쓰기)와 git tree/commit API(여러 파일을 커밋 하나로).
 * 브랜치마다 끝 커밋과 그 파일들(경로 → 글)을 둔다. 쓰기(PUT·POST·PATCH)는 `failures`번 500으로,
 * 트리 만들기는 `treeFailures`번 500으로 실패한다. 실제처럼 Contents API는 없는 브랜치(main 말고)에 쓰지 못한다
 */
export class FakeGitHub {
  /** 브랜치 → 끝 커밋 */
  private refs = new Map<string, string>();
  private commitsBySha = new Map<
    string,
    { tree: string; parents: string[]; message: string; date: number }
  >();
  /** 활동 기록(GitHub Activity API 흉내): 브랜치를 옮길 때마다 한 줄 */
  activity: {
    ref: string;
    before: string;
    after: string;
    type: string;
    at: number;
  }[] = [];
  /** 커밋 시각을 지금보다 이만큼(초) 옮겨 적는다(커밋하는 쪽이 시각을 정할 수 있다는 것을 흉내) */
  commitDateShift = 0;
  private trees = new Map<string, FileTree>();
  failures = 0;
  treeFailures = 0;
  /** 읽기(GET)를 이만큼 500으로 */
  readFailures = 0;
  /** 브랜치에 들어간 커밋(차례대로): 메시지와 바꾼 경로 */
  commits: { branch: string; message: string; paths: string[] }[] = [];
  /** 받은 API 요청 수 */
  calls = 0;
  /** 마지막 요청에 토큰 머리글이 있었는지(값은 보지 않는다) */
  sawAuth = false;

  /** 커밋 시각·활동 기록 시각(초). 기본은 0(시각을 보지 않는 시험) */
  constructor(private readonly now: () => number = () => 0) {
    this.addTree(null, new Map());
  }

  /** 실제 git처럼 바뀐 것이 없으면 같은 묶음(같은 sha)이다 */
  private addTree(
    base: FileTree | null,
    files: ReadonlyMap<string, string>,
  ): FileTree {
    const changes = new Map(
      [...files].filter(([path, text]) => base?.get(path) !== text),
    );
    if (base && changes.size === 0) return base;
    const tree = new FileTree(base, changes);
    this.trees.set(tree.sha, tree);
    return tree;
  }

  /** 물음에 적힌 브랜치. 전체 이름으로 묻지 않으면 실패한다 */
  private branchIn(url: URL, name: string): string {
    const ref = url.searchParams.get(name) ?? "";
    const branch = /^refs\/heads\/(.+)$/.exec(ref)?.[1];
    if (!branch) throw new Error(`브랜치의 전체 이름이 아니다: ${url}`);
    return branch;
  }

  /** 브랜치 이름이나 커밋 sha로 그때의 파일들 */
  private filesOf(ref: string): FileTree | undefined {
    const c = this.commitsBySha.get(this.refs.get(ref) ?? ref);
    return c ? this.trees.get(c.tree) : undefined;
  }

  /** 브랜치에 커밋 하나를 더한다(바뀐 경로를 commits에 남긴다) */
  private addCommit(tree: string, parents: string[], message: string): string {
    const sha = createHash("sha1")
      .update(
        `${tree} ${parents.join(",")} ${message} ${this.commitsBySha.size}`,
      )
      .digest("hex");
    this.commitsBySha.set(sha, {
      tree,
      parents,
      message,
      date: this.now() + this.commitDateShift,
    });
    return sha;
  }

  /** 브랜치를 커밋으로 옮기고, 부모 커밋과 달라진 경로를 남긴다 */
  private moveRef(branch: string, sha: string): void {
    this.activity.push({
      ref: `refs/heads/${branch}`,
      before: this.refs.get(branch) ?? "0".repeat(40),
      after: sha,
      type: "push",
      at: this.now(),
    });
    this.refs.set(branch, sha);
    const c = this.commitsBySha.get(sha);
    const parent = c?.parents[0] ? this.commitsBySha.get(c.parents[0]) : null;
    const before = parent ? this.trees.get(parent.tree) : undefined;
    const after = c ? this.trees.get(c.tree) : undefined;
    this.commits.push({
      branch,
      message: c?.message ?? "",
      paths: after?.changedFrom(before) ?? [],
    });
  }

  fetch: typeof fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    this.calls++;
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    this.sawAuth = (headers.get("authorization") ?? "").startsWith("Bearer ");
    const method = init?.method ?? "GET";
    const rest = /^\/repos\/[^/]+\/[^/]+\/(.+)$/.exec(url.pathname)?.[1];
    if (!rest) return new Response("not found", { status: 404 });
    if (method === "GET" && this.readFailures > 0) {
      this.readFailures--;
      return new Response("오류", { status: 500 });
    }
    if (method !== "GET" && this.failures > 0) {
      this.failures--;
      return new Response("오류", { status: 500 });
    }
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const json = (value: unknown, status = 200) =>
      new Response(JSON.stringify(value), { status });

    const contents = /^contents\/(.+)$/.exec(rest);
    if (contents) {
      const path = decodeURIComponent(contents[1] as string);
      if (method === "PUT") {
        const { branch, content, message } = body as {
          branch: string;
          content: string;
          message: string;
        };
        const files = this.filesOf(branch);
        if (!files && branch !== "main")
          return json({ message: "Branch not found" }, 404);
        if (files?.has(path)) return json({ message: "sha" }, 422);
        const tree = this.addTree(
          files ?? null,
          new Map([[path, Buffer.from(content, "base64").toString()]]),
        ).sha;
        const parent = this.refs.get(branch);
        this.moveRef(
          branch,
          this.addCommit(tree, parent ? [parent] : [], message),
        );
        return json({}, 201);
      }
      const text = this.filesOf(this.branchIn(url, "ref"))?.get(path);
      return text === undefined
        ? json({ message: "Not Found" }, 404)
        : json({ content: Buffer.from(text).toString("base64") });
    }
    if (rest === "commits" && method === "GET") {
      // 그 경로를 바꾼 커밋(최근부터, 첫 부모를 따라)
      const path = url.searchParams.get("path") ?? "";
      const out: unknown[] = [];
      let sha = this.refs.get(this.branchIn(url, "sha"));
      while (sha) {
        const c = this.commitsBySha.get(sha);
        if (!c) break;
        const parent = c.parents[0]
          ? this.commitsBySha.get(c.parents[0])
          : null;
        const before = parent ? this.trees.get(parent.tree) : undefined;
        if (this.trees.get(c.tree)?.differs(before, path))
          out.push({
            sha,
            commit: {
              message: c.message,
              committer: { date: new Date(c.date * 1000).toISOString() },
            },
          });
        sha = c.parents[0];
      }
      return json(out.slice(0, Number(url.searchParams.get("per_page") ?? 30)));
    }
    if (rest === "activity" && method === "GET") {
      const ref = url.searchParams.get("ref");
      const type = url.searchParams.get("activity_type");
      const days = { day: 1, month: 30 }[
        url.searchParams.get("time_period") ?? ""
      ];
      const rows = this.activity
        .filter(
          (a) =>
            (!ref || a.ref === ref || a.ref === `refs/heads/${ref}`) &&
            (!type || a.type === type) &&
            (days === undefined || a.at >= this.now() - days * 86400),
        )
        .map((a) => ({
          ref: a.ref,
          before: a.before,
          after: a.after,
          activity_type: a.type,
          timestamp: new Date(a.at * 1000).toISOString(),
        }));
      if (url.searchParams.get("direction") !== "asc") rows.reverse();
      // 실제 주소의 다음 쪽은 `after` 표지로 잇는다. 여기서는 그 자리에 건너뛸 줄 수를 적는다
      const size = Number(url.searchParams.get("per_page") ?? 30);
      const from = Number(url.searchParams.get("after") ?? 0);
      const next = new URL(url);
      next.searchParams.set("after", String(from + size));
      return new Response(JSON.stringify(rows.slice(from, from + size)), {
        headers:
          from + size < rows.length ? { link: `<${next}>; rel="next"` } : {},
      });
    }
    const branch = /^branches\/(.+)$/.exec(rest);
    if (branch && method === "GET") {
      const sha = this.refs.get(decodeURIComponent(branch[1] as string));
      const c = sha ? this.commitsBySha.get(sha) : undefined;
      return c
        ? json({ commit: { sha, commit: { tree: { sha: c.tree } } } })
        : json({ message: "Branch not found" }, 404);
    }
    // 폴더 하나의 목록: git/trees/<refs/heads/브랜치 또는 커밋 sha>:<폴더>
    const folder =
      /^git\/trees\/(?:refs\/heads\/([^:]+)|([0-9a-f]{40})):(.+)$/.exec(
        decodeURIComponent(rest),
      );
    if (folder && method === "GET") {
      const prefix = `${folder[3]}/`;
      const tree = [
        ...(this.filesOf((folder[1] ?? folder[2]) as string)?.files() ?? []),
      ]
        .filter(
          ([path]) =>
            path.startsWith(prefix) && !path.slice(prefix.length).includes("/"),
        )
        .map(([path, text]) => ({
          path: path.slice(prefix.length),
          mode: "100644",
          type: "blob",
          sha: createHash("sha1")
            .update(`blob ${Buffer.byteLength(text)}\0${text}`)
            .digest("hex"),
        }));
      return tree.length > 0
        ? json({ truncated: false, tree })
        : json({ message: "Not Found" }, 404);
    }
    if (rest === "git/trees" && method === "POST") {
      if (this.treeFailures > 0) {
        this.treeFailures--;
        return json({ message: "오류" }, 500);
      }
      const { base_tree, tree } = body as {
        base_tree: string;
        tree: { path: string; content: string }[];
      };
      const base = this.trees.get(base_tree);
      if (!base) return json({ message: "base_tree" }, 422);
      const { sha } = this.addTree(
        base,
        new Map(tree.map((t) => [t.path, t.content])),
      );
      return json({ sha }, 201);
    }
    if (rest === "git/commits" && method === "POST") {
      const { tree, parents, message } = body as {
        tree: string;
        parents: string[];
        message: string;
      };
      return json({ sha: this.addCommit(tree, parents, message) }, 201);
    }
    if (rest === "git/refs" && method === "POST") {
      const { ref, sha } = body as { ref: string; sha: string };
      const name = ref.replace(/^refs\/heads\//, "");
      if (this.refs.has(name)) return json({ message: "exists" }, 422);
      this.moveRef(name, sha);
      return json({}, 201);
    }
    const ref = /^git\/refs\/heads\/(.+)$/.exec(rest);
    if (ref && method === "PATCH") {
      const name = ref[1] as string;
      const { sha } = body as { sha: string };
      const current = this.refs.get(name);
      // 빨리 감기만(끝 커밋이 새 커밋의 부모일 때)
      if (!current || !this.commitsBySha.get(sha)?.parents.includes(current))
        return json({ message: "not fast forward" }, 422);
      this.moveRef(name, sha);
      return json({});
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  /** raw.githubusercontent.com 주소의 답. 그 주소가 아니면 null. 시험과 리허설(bench/rehearsal.ts)이 함께 쓴다 */
  raw(url: string): Response | null {
    const m =
      /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/(?:refs\/heads\/([^/]+)|([0-9a-f]{40}))\/(.+)$/.exec(
        url,
      );
    if (!m) return null;
    const text = this.text(
      (m[1] ?? m[2]) as string,
      decodeURIComponent(m[3] as string),
    );
    return text === undefined
      ? new Response("404", { status: 404 })
      : new Response(text);
  }

  text(branch: string, path: string): string | undefined {
    return this.filesOf(branch)?.get(path);
  }

  /** 브랜치의 모든 파일(git clone 한 폴더를 흉내 낼 때) */
  files(branch: string): [path: string, text: string][] {
    return [...(this.filesOf(branch)?.files() ?? [])];
  }
}
