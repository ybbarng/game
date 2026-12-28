import { describe, expect, it } from "vitest";

import {
  type AnchorMatch,
  anchorBranch,
  anchorFile,
  anchorPath,
  githubAnchorVerifier,
  ledgerId,
  sealLogId,
} from "./anchor";
import { listedAnchorVerifier } from "./anchor-list";
import { toHex } from "./bytes";
import { githubWitness } from "./early-seal";
import type { PublicSealFile } from "./public-ledger";
import { genesisHash, type RoundRecord, recordHash } from "./record";
import { closeRound } from "./round";
import type { Schedule } from "./schedule";
import { gitBlobHash, UNKNOWN } from "./seal-copy";

/** 앵커 폴더 목록으로 견주기(docs/36 11-87). 1~4회차는 시험(trial 브랜치), 5~12회차는 정식(main)인 장부 */

const ENTRY = {
  length: 1200,
  closeMargin: 5,
  powTarget: 143165576,
  registerPowTarget: 7158278,
};
const GENESIS: Schedule = {
  epoch: 1793327700,
  entries: [{ ...ENTRY, fromRound: 1, phase: "trial" }],
};
const CHANGED: Schedule = {
  ...GENESIS,
  entries: [...GENESIS.entries, { ...ENTRY, fromRound: 5, phase: "live" }],
};
const ID = ledgerId(GENESIS);
const REPO = "ybbarng/stardraw-ledger";
const RAW = `https://raw.githubusercontent.com/${REPO}/refs/heads/`;
const API = `https://api.github.com/repos/${REPO}`;

const RECORDS: RoundRecord[] = [];
for (let round = 1; round <= 12; round++) {
  const last = RECORDS.at(-1);
  RECORDS.push(
    closeRound({
      schedule: CHANGED,
      round,
      prev: last ? recordHash(last) : genesisHash(GENESIS),
      tickets: [],
      rootLoggedAt: 0,
      beacon: null,
    }),
  );
}
const SEALS = RECORDS.map(({ round }) => {
  const at = GENESIS.epoch + round * 1200 + 2;
  return {
    round,
    digest: "ab".repeat(32),
    loggedAt: at,
    log: {
      kind: "tsa",
      tokens: [
        { tsa: "digicert", genTime: at, token: "" },
        { tsa: "sectigo", genTime: at + 1, token: "" },
      ],
    },
  } as PublicSealFile;
});
const recordOf = (round: number) => RECORDS[round - 1] as RoundRecord;
const placeOf = (round: number) =>
  `${anchorBranch(CHANGED, round)}/${anchorPath(ID, round)}`;
const PLACE = placeOf(2);

/** 정직한 저장소의 앵커 파일: "브랜치/경로" → 글 */
const honest = () =>
  new Map(
    RECORDS.map((record, i) => [
      placeOf(record.round),
      anchorFile({
        ledger: ID,
        round: record.round,
        record: toHex(recordHash(record)),
        seal: sealLogId(SEALS[i]?.log),
      }),
    ]),
  );

type Answer = (url: string) => Response | undefined;
/** 폴더 목록 주소. 브랜치는 전체 이름으로 묻는다 */
const TREES = `${API}/git/trees/refs/heads/`;
const FILE = { mode: "100644", type: "blob" };

/** 저장소 하나에 두 확인 함수를 차례로 붙인다. 목록은 저장소의 파일로 GitHub처럼 만든다 */
async function compare(
  files: ReadonlyMap<string, string>,
  answer: Answer = () => undefined,
  seals: readonly PublicSealFile[] = SEALS,
  /** 2회차 앵커 줄의 종류 */
  kind = FILE,
) {
  let asked: string[] = [];
  const fetchFn = (async (input: string | URL | Request) => {
    const url = decodeURIComponent(String(input));
    asked.push(url);
    const given = answer(url);
    if (given) return given;
    if (url.startsWith(RAW)) {
      const text = files.get(url.slice(RAW.length));
      return new Response(text ?? "", {
        status: text === undefined ? 404 : 200,
      });
    }
    const [branch, folder] = url.slice(TREES.length).split(":");
    const prefix = `${branch}/${folder}/`;
    const inside = [...files].filter(([path]) => path.startsWith(prefix));
    if (inside.length === 0) return new Response("", { status: 404 });
    return Response.json({
      truncated: false,
      tree: await Promise.all(
        inside.map(async ([path, text]) => ({
          path: path.slice(prefix.length),
          ...(path === PLACE ? kind : FILE),
          sha: await gitBlobHash(text),
        })),
      ),
    });
  }) as typeof fetch;
  const walk = async (
    verifier: (r: RoundRecord, s: Schedule) => Promise<AnchorMatch>,
  ) => {
    const out: AnchorMatch[] = [];
    for (const r of RECORDS)
      out.push(await verifier(r, r.round < 5 ? GENESIS : CHANGED));
    return out;
  };
  const before = await walk(
    githubAnchorVerifier({ repo: REPO, genesis: GENESIS, fetchFn }),
  );
  asked = [];
  const witness = githubWitness({ repo: REPO, ledger: ID, rawFetch: fetchFn });
  const now = await walk(
    listedAnchorVerifier({
      repo: REPO,
      genesis: GENESIS,
      records: RECORDS,
      seals,
      list: witness.anchors,
      fetchFn,
    }),
  );
  return {
    before,
    now,
    /** 파일을 받은 회차 */
    received: [
      ...new Set(
        asked.flatMap((u) =>
          u.startsWith(RAW) ? [Number(u.slice(-10, -4))] : [],
        ),
      ),
    ].sort((a, b) => a - b),
    lists: asked.filter((u) => u.startsWith(API)).length,
  };
}

const ALL = RECORDS.map((r) => r.round);

describe("앵커 폴더 목록으로 견주기", () => {
  it("다시 만든 파일의 해시가 목록과 모두 같으면 파일을 받지 않는다. 목록은 브랜치마다 한 번이다", async () => {
    const { before, now, received, lists } = await compare(honest());
    expect(now).toEqual(ALL.map(() => true));
    expect(now).toEqual(before);
    // 5회차부터 main인 것을 모르고 미리 본 trial 자리에는 없어, 그 회차만 파일을 찾아본다
    expect(received).toEqual([5, 6, 7, 8, 9, 10, 11]);
    expect(lists).toBe(2);
  });

  const edit = (from: RegExp, to: string) => (files: Map<string, string>) => {
    const text = files.get(PLACE) as string;
    expect(text).toMatch(from);
    files.set(PLACE, text.replace(from, to));
  };
  it.each<[string, (files: Map<string, string>) => void, AnchorMatch]>([
    ["기록 해시가 다르면", edit(/record ../, "record zz"), false],
    ["회차 번호가 다르면", edit(/round 2/, "round 3"), false],
    ["장부 id가 다르면", edit(/ledger ../, "ledger zz"), false],
    ["봉인 줄만 다르면", edit(/seal tsa/, "seal rekor"), true],
    ["끝에 빈 줄이 더 있으면", edit(/$/, "\n"), true],
    ["읽을 수 없는 글이면", edit(/^stardraw/, "other"), false],
    ["파일이 없으면", (files) => files.delete(PLACE), null],
    [
      "다른 브랜치에만 있으면",
      (files) => {
        files.set(`main/${anchorPath(ID, 2)}`, files.get(PLACE) as string);
        files.delete(PLACE);
      },
      null,
    ],
  ])(
    "%s 파일을 받아, 목록이 없을 때와 같게 판정한다",
    async (_, change, match) => {
      const files = honest();
      change(files);
      const { before, now, received } = await compare(files);
      expect(now).toEqual(before);
      expect(now[1]).toBe(match);
      expect(received).toContain(2);
      expect(received).not.toContain(1);
    },
  );

  const tree = (rows: unknown) => () =>
    Response.json({ truncated: false, tree: rows });
  const whole = [...honest()].map(([place]) => ({
    path: place.slice(-10),
    ...FILE,
    sha: "aa".repeat(20),
  }));
  it.each<[string, () => Response]>([
    ["잘린 목록", () => Response.json({ truncated: true, tree: whole })],
    ["목록 404", () => new Response("", { status: 404 })],
    ["목록 429", () => new Response("", { status: 429 })],
    ["목록 500", () => new Response("", { status: 500 })],
    ["깨진 JSON", () => new Response("{")],
    ["모양이 틀린 목록", tree({})],
    ["빈 목록", tree([])],
    ["해시가 없는 줄", tree(whole.map(({ path }) => ({ path, ...FILE })))],
    ["해시가 모두 다른 목록", tree(whole)],
  ])(
    "%s: 모든 회차를 파일로 판정하고 목록을 거듭 묻지 않는다",
    async (_, list) => {
      const files = honest();
      files.delete(PLACE);
      files.set(placeOf(6), "다른 글");
      const { before, now, received, lists } = await compare(files, (url) =>
        url.startsWith(API) ? list() : undefined,
      );
      expect(now).toEqual(before);
      expect(now).toEqual(ALL.map((r) => (r === 2 ? null : r !== 6)));
      expect(received).toEqual(ALL);
      expect(lists).toBeLessThanOrEqual(2);
    },
  );

  it.each([
    // 서브모듈은 저장소에 없는 해시도 적을 수 있다. 파일 주소에는 아무것도 없다
    ["서브모듈", { mode: "160000", type: "commit" }, null],
    ["종류만 파일이라는 서브모듈", { mode: "160000", type: "blob" }, null],
    ["모드만 파일이라는 서브모듈", { mode: "100644", type: "commit" }, null],
    ["심볼릭 링크", { mode: "120000", type: "blob" }, null],
    ["폴더", { mode: "040000", type: "tree" }, null],
    ["실행 표시가 붙은 파일", { mode: "100755", type: "blob" }, true],
  ])("해시가 맞아도 파일인 줄만 믿는다: %s", async (_, kind, match) => {
    const { before, now } = await compare(
      honest(),
      (url) =>
        url === `${RAW}${PLACE}`
          ? new Response("", { status: 404 })
          : undefined,
      SEALS,
      kind,
    );
    expect(before[1]).toBeNull();
    expect(now[1]).toBe(match);
  });

  it("파일을 받지 못하면 목록이 없을 때처럼 받지 못한 것으로 둔다", async () => {
    const files = honest();
    files.set(PLACE, `${files.get(PLACE)} `);
    const { before, now } = await compare(files, (url) =>
      url === `${RAW}${PLACE}` ? new Response("", { status: 500 }) : undefined,
    );
    expect(now).toEqual(before);
    expect(now[1]).toBe("unreachable");
  });

  it("목록의 해시가 같으면 파일 주소가 잠깐 옛 답(404)을 줘도 같은 것으로 본다", async () => {
    const { before, now } = await compare(honest(), (url) =>
      url === `${RAW}${PLACE}` ? new Response("", { status: 404 }) : undefined,
    );
    expect(before[1]).toBeNull();
    expect(now[1]).toBe(true);
  });

  it("봉인 파일의 모양이 틀려 앵커 파일을 다시 만들 수 없으면 파일을 받아 판정한다", async () => {
    const seals = SEALS.map((s) =>
      s.round === 2 ? { ...s, log: { kind: "tsa", tokens: [null] } } : s,
    );
    const { before, now, received } = await compare(
      honest(),
      () => undefined,
      seals,
    );
    expect(now).toEqual(before);
    expect(received).toContain(2);
  });

  it("목록을 못 받으면 뒤 일곱 회차까지 미리 받고, 결과는 회차마다 제 것을 준다", async () => {
    const waiting = new Map<number, (res: Response) => void>();
    const verifier = listedAnchorVerifier({
      repo: REPO,
      genesis: GENESIS,
      records: RECORDS,
      seals: SEALS,
      list: async () => UNKNOWN,
      fetchFn: ((input: string) =>
        new Promise<Response>((resolve) =>
          waiting.set(Number(input.slice(-10, -4)), resolve),
        )) as unknown as typeof fetch,
    });
    const files = honest();
    const first = verifier(recordOf(1), GENESIS);
    await expect
      .poll(() => [...waiting.keys()])
      .toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // 뒤 회차가 먼저 와도 앞 회차의 답이 되지 않는다
    waiting.get(3)?.(new Response("", { status: 404 }));
    waiting.get(2)?.(new Response("다른 글"));
    waiting.get(1)?.(new Response(files.get(placeOf(1))));
    expect(await first).toBe(true);
    expect(await verifier(recordOf(2), GENESIS)).toBe(false);
    expect(await verifier(recordOf(3), GENESIS)).toBeNull();
    expect([...waiting.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});
