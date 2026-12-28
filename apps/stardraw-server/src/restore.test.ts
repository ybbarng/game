import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  anchorPath,
  ledgerId,
  OBSERVE_SECONDS,
  verifyLedger,
} from "@game/stardraw-core";
import { afterEach, describe, expect, it } from "vitest";

import { GitHubAnchor } from "./outside";
import { pad } from "./publish";
import { restoreFromAnchor } from "./restore";
import {
  drawTimeOf,
  EPOCH,
  enter,
  FakeGitHub,
  makeRig,
  type Player,
  player,
  type Rig,
  readLedger,
  SCHEDULE,
  TEST_POW,
} from "./testing";

/**
 * 앵커로 다시 세우기(docs/36 11-26): DB와 백업을 모두 잃었을 때 앵커 저장소 사본으로 DB를 다시 세우고,
 * 같은 장부 끝 해시로 다음 회차를 이어 간다
 */

const REPO = "ybbarng/stardraw-ledger";
const POLICY = { rpId: "game.byb.kr", origins: ["https://game.byb.kr"] };

let rigs: Rig[] = [];
let dirs: string[] = [];
afterEach(() => {
  for (const r of rigs) r.close();
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  rigs = [];
  dirs = [];
});

const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "stardraw-restore-"));
  dirs.push(dir);
  return dir;
};

/** 3회차를 닫은 장부(두 사람이 1·2회차에 응모)와 그 앵커 저장소 */
async function closedLedger(schedule = SCHEDULE) {
  const gh = new FakeGitHub();
  const rig = await makeRig({
    schedule,
    anchor: new GitHubAnchor(REPO, "test-token", gh.fetch),
  });
  rigs.push(rig);
  const a = await player();
  const b = await player();
  await rig.at(EPOCH + 10);
  await enter(rig, a, [1, 2, 3, 4, 5, 6]);
  await enter(rig, b, [7, 8, 9, 10, 11, 12], "198.51.100.9");
  await rig.finish(1);
  await enter(rig, a, [2, 3, 4, 5, 6, 7]);
  await rig.finish(2);
  await rig.finish(3);
  await rig.engine.anchorIdle();
  return { gh, rig, a, b };
}

/** 앵커 저장소 main 브랜치를 git clone 한 폴더처럼 쓴다 */
function cloneOf(gh: FakeGitHub): string {
  const root = tempDir();
  for (const [path, text] of gh.files("main")) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const offline = (async () => {
  throw new Error("연결 없음");
}) as unknown as typeof fetch;

/** 앵커 저장소의 raw 주소(main 브랜치) */
const rawOf = (gh: FakeGitHub): typeof fetch =>
  (async (input: string | URL | Request) => {
    const prefix = `https://raw.githubusercontent.com/${REPO}/refs/heads/main/`;
    const url = String(input);
    const text = url.startsWith(prefix)
      ? gh.text("main", url.slice(prefix.length))
      : undefined;
    return text === undefined
      ? new Response("없음", { status: 404 })
      : new Response(text);
  }) as typeof fetch;

const restoreInto = (
  from: string,
  dir: string,
  options: {
    fetch?: typeof fetch;
    timeout?: (ms: number) => AbortSignal;
    log?: (message: string) => void;
  } = {},
) =>
  restoreFromAnchor({
    fetch: offline,
    ...options,
    from,
    out: join(dir, "stardraw.sqlite"),
    ledgerDir: join(dir, "ledger"),
    policy: POLICY,
    pow: TEST_POW,
    beaconVerifier: () => true,
  });

describe("앵커 저장소 폴더에서 다시 세우기", () => {
  it("같은 끝 해시로 되살리고, 공개 장부 파일도 같은 바이트로 다시 쓴다", async () => {
    const { gh, rig } = await closedLedger();
    const before = readLedger(rig.dir);
    const dir = tempDir();

    const result = await restoreInto(cloneOf(gh), dir);

    expect(result.rounds).toBe(3);
    expect(result.head).toBe(before.head.head);
    for (const path of [
      "genesis.json",
      `rounds/${pad(1)}.json`,
      `seals/${pad(3)}.json`,
    ])
      expect(readFileSync(join(dir, "ledger", path), "utf8")).toBe(
        readFileSync(join(rig.dir, "ledger", path), "utf8"),
      );
  });

  it("다시 띄운 서버가 다음 회차를 이어 닫고, 되살린 등록으로 등록 없이 응모한다", async () => {
    const { gh, rig, a } = await closedLedger();
    const head = readLedger(rig.dir).head.head;
    const dir = tempDir();
    await restoreInto(cloneOf(gh), dir);

    const back = await makeRig({
      dir,
      at: drawTimeOf(3) + OBSERVE_SECONDS,
      anchor: new GitHubAnchor(REPO, "test-token", gh.fetch),
    });
    rigs.push(back);
    expect(Buffer.from(back.engine.head()).toString("hex")).toBe(head);
    const again: Player = { signer: a.signer, registered: true };
    await enter(back, again, [3, 4, 5, 6, 7, 8]);
    await back.finish(4);
    await back.engine.anchorIdle();

    const after = readLedger(dir);
    expect(after.head.rounds).toBe(4);
    const report = await verifyLedger(
      after.genesis,
      after.records,
      after.tickets,
      after.registrations,
      { beaconVerifier: () => true, powParams: TEST_POW },
    );
    expect(report.problems).toEqual([]);
    // 1~3회차 앵커는 같은 내용이라 그대로 넘어가고, 4회차 앵커가 새로 오른다
    expect(back.logs.filter((l) => l.includes("다른 내용"))).toEqual([]);
    expect(
      gh.text("main", anchorPath(ledgerId(after.genesis), 4)),
    ).toBeDefined();
  });
});

describe("서버의 공개 장부 폴더에서 다시 세우기(DB만 잃음)", () => {
  it("공개 장부 폴더를 원본으로 같은 끝 해시가 된다", async () => {
    const { gh, rig } = await closedLedger();
    const dir = tempDir();
    const logs: string[] = [];
    const result = await restoreInto(join(rig.dir, "ledger"), dir, {
      fetch: rawOf(gh),
      log: (message) => logs.push(message),
    });
    expect(result.head).toBe(readLedger(rig.dir).head.head);
    expect(logs.filter((l) => l.includes("확인하지 못했다"))).toEqual([]);
  });

  it("앵커를 읽지 못하면 막지 않고, 견주지 못했다고 알린다", async () => {
    const { rig } = await closedLedger();
    const logs: string[] = [];
    const result = await restoreInto(join(rig.dir, "ledger"), tempDir(), {
      log: (message) => logs.push(message),
    });
    expect(result.rounds).toBe(3);
    expect(logs).toContain(
      `앵커를 읽지 못해 이 폴더가 앵커와 맞는지 확인하지 못했다: 앵커 저장소(${REPO})의 genesis.txt를 받지 못했습니다`,
    );
  });

  it.each([
    ["처음 일정표", 0],
    ["장부 머리", 1],
    ["마지막 앵커", 2],
  ])(
    "앵커 저장소가 %s 요청에 답하지 않으면 15초 뒤 견주지 못했다고 알리고 이어 간다",
    async (_, silentAt) => {
      const { gh, rig } = await closedLedger();
      const answer = rawOf(gh);
      const limits: number[] = [];
      const logs: string[] = [];
      let asked = 0;
      let stop = () => {};
      const result = await restoreInto(join(rig.dir, "ledger"), tempDir(), {
        timeout: (ms) => {
          limits.push(ms);
          const limit = new AbortController();
          stop = () => limit.abort(new Error("시간 초과"));
          return limit.signal;
        },
        fetch: ((input, init) => {
          if (asked++ !== silentAt) return answer(input, init);
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(init.signal?.reason),
            );
            stop();
          });
        }) as typeof fetch,
        log: (message) => logs.push(message),
      });
      expect(result.rounds).toBe(3);
      expect(limits).toEqual(Array(silentAt + 1).fill(15_000));
      expect(
        logs.filter((l) =>
          l.startsWith(
            "앵커를 읽지 못해 이 폴더가 앵커와 맞는지 확인하지 못했다",
          ),
        ),
      ).toHaveLength(1);
    },
  );

  it("앵커가 더 앞서 있으면 거절한다", async () => {
    const { gh, rig } = await closedLedger();
    const older = tempDir();
    cpSync(join(rig.dir, "ledger"), older, { recursive: true });
    await rig.finish(4);
    await rig.engine.anchorIdle();
    await expect(
      restoreInto(older, tempDir(), { fetch: rawOf(gh) }),
    ).rejects.toThrow("앵커 저장소가 4회차까지로 이 폴더(3회차)보다 앞선다");
  });

  it("다른 장부의 앵커 저장소면 거절한다", async () => {
    const { rig } = await closedLedger();
    const other = await closedLedger({
      ...SCHEDULE,
      entries: SCHEDULE.entries.map((e) => ({ ...e, phase: "live" })),
    });
    await expect(
      restoreInto(join(rig.dir, "ledger"), tempDir(), {
        fetch: rawOf(other.gh),
      }),
    ).rejects.toThrow("새 장부를 만든 서버의 폴더면");
  });
});

it("DB만 잃어 같은 장부의 공개 장부 폴더가 남아 있어도 앵커 사본으로 되살린다", async () => {
  const { gh, rig } = await closedLedger();
  const dir = tempDir();
  cpSync(join(rig.dir, "ledger"), join(dir, "ledger"), { recursive: true });
  const result = await restoreInto(cloneOf(gh), dir);
  expect(result.head).toBe(readLedger(rig.dir).head.head);
});

it("남은 공개 장부 폴더의 회차 파일이 깨졌으면 견주지 못했다고 알리고 이어 간다", async () => {
  const { gh, rig } = await closedLedger();
  const dir = tempDir();
  cpSync(join(rig.dir, "ledger"), join(dir, "ledger"), { recursive: true });
  writeFileSync(join(dir, "ledger", "rounds", `${pad(3)}.json`), "{");
  const logs: string[] = [];
  const result = await restoreInto(cloneOf(gh), dir, {
    log: (message) => logs.push(message),
  });
  expect(result.rounds).toBe(3);
  expect(logs).toContain(
    `공개 장부 폴더(${join(dir, "ledger")})의 3회차 기록을 읽지 못해 원본과 같은지 확인하지 못했다`,
  );
});

describe("거절", () => {
  it("앵커 저장소에 원본보다 앞선 회차 앵커가 있으면 거절하고 DB를 만들지 않는다", async () => {
    const { gh, rig } = await closedLedger();
    const root = cloneOf(gh);
    const id = ledgerId(readLedger(rig.dir).genesis);
    writeFileSync(join(root, anchorPath(id, 4)), "stardraw-anchor v1\n");
    const dir = tempDir();

    await expect(restoreInto(root, dir)).rejects.toThrow("4회차 앵커가 있는데");
    expect(existsSync(join(dir, "stardraw.sqlite"))).toBe(false);
  });

  it("원본 응모권 목록이 기록과 다르면 거절한다", async () => {
    const { gh, rig } = await closedLedger();
    const root = cloneOf(gh);
    const id = ledgerId(readLedger(rig.dir).genesis);
    const file = join(
      root,
      "ledgers",
      id,
      "ledger",
      "rounds",
      `${pad(1)}.json`,
    );
    const round = JSON.parse(readFileSync(file, "utf8")) as {
      tickets: string[];
    };
    round.tickets = round.tickets.slice(1);
    writeFileSync(file, `${JSON.stringify(round)}\n`);
    const dir = tempDir();

    await expect(restoreInto(root, dir)).rejects.toThrow(
      "검사가 통과하지 않는다",
    );
    expect(existsSync(join(dir, "stardraw.sqlite"))).toBe(false);
  });

  it("이미 DB 파일이 있으면 덮어쓰지 않는다", async () => {
    const { gh } = await closedLedger();
    const dir = tempDir();
    writeFileSync(join(dir, "stardraw.sqlite"), "");
    await expect(restoreInto(cloneOf(gh), dir)).rejects.toThrow(
      "덮어쓰지 않는다",
    );
  });

  it("공개 장부 폴더가 원본보다 앞서 있으면 거절한다", async () => {
    const { gh } = await closedLedger();
    const dir = tempDir();
    mkdirSync(join(dir, "ledger"));
    writeFileSync(
      join(dir, "ledger", "head.json"),
      `${JSON.stringify({ v: 1, rounds: 9, head: "", sealed: 9, serverKey: "" })}\n`,
    );
    await expect(restoreInto(cloneOf(gh), dir)).rejects.toThrow("앞선다");
  });
});
