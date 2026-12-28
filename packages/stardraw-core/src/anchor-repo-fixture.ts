import {
  anchorBranch,
  anchorFile,
  anchorPath,
  ledgerId,
  sealLogId,
} from "./anchor";
import { toHex } from "./bytes";
import type { PublicLedger, PublicSealFile } from "./public-ledger";
import { genesisHash, type RoundRecord, recordHash } from "./record";
import { closeRound, sealDigest } from "./round";
import { roundTimes, type Schedule, type ScheduleEntry } from "./schedule";
import { gitBlobHash } from "./seal-copy";

/** 시험용: 커밋과 활동 기록이 쌓이는 앵커 저장소와, 거기에 올리는 장부 */

export const REPO = "ybbarng/stardraw-ledger";
const RAW = `https://raw.githubusercontent.com/${REPO}/`;
const API = `https://api.github.com/repos/${REPO}`;
const ENTRY: ScheduleEntry = {
  fromRound: 1,
  length: 1200,
  closeMargin: 5,
  powTarget: 143165576,
  registerPowTarget: 7158278,
  phase: "trial",
};
export const GENESIS: Schedule = { epoch: 1793327700, entries: [ENTRY] };
const ID = ledgerId(GENESIS);
export const placeOf = (round: number) => anchorPath(ID, round);

/** 작업 증명을 쉽게 바꾸는 일정 줄 */
export const easier = (fromRound: number): ScheduleEntry => ({
  ...ENTRY,
  fromRound,
  powTarget: 2 ** 31,
});
/** 정식 단계를 시작하는 일정 줄 */
export const live = (fromRound: number): ScheduleEntry => ({
  ...ENTRY,
  fromRound,
  phase: "live",
});

/** 예측서 없이 무효로 닫힌 회차만 있는 장부. `changes`는 그 회차 기록에 싣는 일정 줄 */
export function ledgerWith(
  rounds: number,
  changes: Readonly<Record<number, ScheduleEntry>> = {},
): { ledger: PublicLedger; schedule: Schedule } {
  const schedule: Schedule = {
    ...GENESIS,
    entries: [ENTRY, ...Object.values(changes)],
  };
  const records: RoundRecord[] = [];
  let prev = genesisHash(GENESIS);
  for (let round = 1; round <= rounds; round++) {
    const entry = changes[round];
    const record = closeRound({
      schedule,
      round,
      prev,
      tickets: [],
      rootLoggedAt: 0,
      beacon: null,
      ...(entry ? { scheduleChanges: [entry] } : {}),
    });
    records.push(record);
    prev = recordHash(record);
  }
  const ledger: PublicLedger = {
    genesis: GENESIS,
    head: { rounds, head: toHex(prev), sealed: rounds, serverKey: "" },
    records,
    seals: records.map(
      (r) =>
        ({
          v: 1,
          round: r.round,
          digest: toHex(sealDigest(r)),
          loggedAt: 0,
          log: null,
        }) as PublicSealFile,
    ),
    tickets: records.map(() => []),
    registrations: records.map(() => []),
  };
  return { ledger, schedule };
}

/** 그 장부의 회차마다 앵커 파일 글 */
export function anchorsOf(ledger: PublicLedger): Map<number, string> {
  return new Map(
    ledger.records.map((record, i) => [
      record.round,
      anchorFile({
        ledger: ID,
        round: record.round,
        record: toHex(recordHash(record)),
        seal: sealLogId(ledger.seals[i]?.log),
      }),
    ]),
  );
}

interface Commit {
  sha: string;
  parent: string | null;
  at: number;
  files: ReadonlyMap<string, string>;
}

export class FakeAnchorRepo {
  private readonly commits = new Map<string, Commit>();
  private readonly heads = new Map<string, string>();
  private readonly activity: {
    ref: string;
    activity_type: string;
    after: string;
    at: number;
  }[] = [];
  /** api.github.com에 물은 것 */
  readonly asked: string[] = [];
  /** 물음마다 먼저 불러, 답을 주면 그것으로 대신한다 */
  answer: (path: string) => Response | undefined = () => undefined;
  now = 0;

  /** 커밋 하나를 올린다. null은 지우기. `date`는 커밋에 적는 시각(올린 시각과 다르게 적을 수 있다) */
  push(
    branch: string,
    at: number,
    change: Readonly<Record<string, string | null>>,
    date = at,
  ): string {
    const parent = this.heads.get(branch) ?? null;
    const files = new Map(parent ? this.commits.get(parent)?.files : []);
    for (const [path, text] of Object.entries(change))
      if (text === null) files.delete(path);
      else files.set(path, text);
    const sha = String(this.commits.size + 1)
      .padStart(12, "0")
      .padEnd(40, "c");
    this.commits.set(sha, { sha, parent, at: date, files });
    this.heads.set(branch, sha);
    this.activity.push({
      ref: `refs/heads/${branch}`,
      activity_type: parent ? "push" : "branch_creation",
      after: sha,
      at,
    });
    return sha;
  }

  /** 닫힌 회차를 저마다 닫힌 뒤에 올린다 */
  publish(
    { ledger, schedule }: ReturnType<typeof ledgerWith>,
    from = 1,
    to = ledger.records.length,
  ): void {
    const texts = anchorsOf(ledger);
    for (let round = from; round <= to; round++)
      this.push(
        anchorBranch(schedule, round),
        roundTimes(schedule, round).closesAt + 310,
        { [placeOf(round)]: texts.get(round) as string },
      );
  }

  private commitAt(ref: string): Commit | undefined {
    const branch = /^refs\/heads\/(.+)$/.exec(ref)?.[1];
    return this.commits.get(branch ? (this.heads.get(branch) ?? "") : ref);
  }

  readonly fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith(RAW)) {
      const m = /^(refs\/heads\/[^/]+|[0-9a-f]{40})\/(.+)$/.exec(
        url.slice(RAW.length),
      );
      const text = m
        ? this.commitAt(m[1] as string)?.files.get(m[2] as string)
        : undefined;
      return new Response(text ?? "", {
        status: text === undefined ? 404 : 200,
      });
    }
    if (!url.startsWith(API)) return new Response("", { status: 404 });
    const path = decodeURIComponent(url.slice(API.length));
    this.asked.push(path);
    return this.answer(path) ?? (await this.reply(path));
  }) as typeof fetch;

  private async reply(path: string): Promise<Response> {
    const { pathname, searchParams: query } = new URL(path, API);
    const size = Number(query.get("per_page") ?? 30);
    if (path.startsWith("/git/trees/")) {
      const [ref = "", folder = ""] = path
        .slice("/git/trees/".length)
        .split(":");
      const rows = [...(this.commitAt(ref)?.files ?? [])].flatMap(
        ([name, text]) => {
          const inside = name.startsWith(`${folder}/`)
            ? name.slice(folder.length + 1)
            : "/";
          return inside.includes("/") ? [] : [{ name: inside, text }];
        },
      );
      if (rows.length === 0) return new Response("", { status: 404 });
      return Response.json({
        truncated: false,
        tree: await Promise.all(
          rows.map(async ({ name, text }) => ({
            path: name,
            mode: "100644",
            type: "blob",
            sha: await gitBlobHash(text),
          })),
        ),
      });
    }
    if (pathname === "/commits") {
      const file = query.get("path") ?? "";
      const rows: unknown[] = [];
      let commit = this.commitAt(query.get("sha") ?? "");
      while (commit) {
        const before = this.commits.get(commit.parent ?? "");
        if (commit.files.get(file) !== before?.files.get(file))
          rows.push({
            sha: commit.sha,
            commit: {
              committer: { date: new Date(commit.at * 1000).toISOString() },
            },
          });
        commit = before;
      }
      return Response.json(rows.slice(0, size));
    }
    if (pathname === "/activity") {
      const span = { day: 86400, month: 30 * 86400 }[
        query.get("time_period") ?? ""
      ];
      const rows = this.activity.filter(
        (a) =>
          (!query.has("ref") || a.ref === query.get("ref")) &&
          (!query.has("activity_type") ||
            a.activity_type === query.get("activity_type")) &&
          (span === undefined || a.at >= this.now - span),
      );
      if (query.get("direction") !== "asc") rows.reverse();
      // 실제 주소의 다음 쪽은 `after` 표지로 잇는다. 여기서는 그 자리에 건너뛸 줄 수를 적는다
      const from = Number(query.get("after") ?? 0);
      const next = new URL(`${API}${path}`);
      next.searchParams.set("after", String(from + size));
      return Response.json(
        rows.slice(from, from + size).map(({ at, ...row }) => ({
          ...row,
          timestamp: new Date(at * 1000).toISOString(),
        })),
        from + size < rows.length
          ? { headers: { link: `<${next}>; rel="next"` } }
          : {},
      );
    }
    return new Response("", { status: 404 });
  }
}
