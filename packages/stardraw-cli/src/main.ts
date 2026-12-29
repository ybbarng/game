import { readFileSync } from "node:fs";
import { obj, wa } from "@game/mighty-engine/josa";
import {
  ANCHOR_LAG,
  checkPublicLedger,
  fetchFailure,
  findTicket,
  loadPublicLedger,
  MalformedLedgerFile,
  type PublicLedger,
  parseTicketQuery,
  STARDRAW_ANCHOR_REPO,
  ticketIdFromHex,
} from "@game/stardraw-core";

import { type Command, parseArgs, USAGE } from "./args";
import { folderEarlySealSource, watchOnce } from "./evidence";
import { ledgerReport } from "./report";
import {
  type BuildHashes,
  checkSiteFiles,
  diffTrees,
  HASHES_FILE,
  hashTree,
  parseBuildHashes,
  SITE_SCOPE_LABEL,
  type SiteCheck,
  siteScope,
  type TreeDiff,
  treeDigest,
} from "./site";
import { compareLedgers, type ResolvedSource, resolveSource } from "./source";

/**
 * 하늘의 별 따기 독립 검사기(docs/36 7절, 11-8). 규칙 코드는 화면과 같은 @game/stardraw-core지만,
 * 공개 저장소에서 내가 받아 돌리므로 운영자가 내주는 화면 코드를 믿지 않아도 된다.
 */

/** 바깥과 닿는 곳. 시험은 받아 둔 장부를 내주는 가짜 fetch와 글 모으기를 넣는다 */
export interface Io {
  fetch: typeof fetch;
  print: (text: string) => void;
  error: (text: string) => void;
  /** 받는 중·검사하는 중 n/m 표시(터미널일 때만, 표준 오류로). 세지 않는 항목은 이름만 */
  progress: ((label: string) => (done?: number, total?: number) => void) | null;
  /** 환경 변수(GITHUB_TOKEN만 읽는다) */
  env: Readonly<Record<string, string | undefined>>;
}

/** 받기 요청 하나를 보내는 최대 횟수 */
const ATTEMPTS = 3;

/**
 * 30초 안에 다 받지 못하면 끊고(멈춘 연결에 매달리지 않게) 1초, 2초 쉬었다 다시 받는다. 장부 파일은 하나만 받지 못해도 검사를
 * 할 수 없어, 잠깐 멈춘 파일 하나 때문에 통째로 그만두지 않게 한다. 끊는 때를 부르는 쪽이 정한 요청(`signal`)과 보내는
 * 요청(POST)은 한 번만 한다
 */
export function steadyFetch(
  fetchFn: typeof fetch,
  pause = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
): typeof fetch {
  return async (input, init) => {
    const limit = () => AbortSignal.timeout(30_000);
    if (init?.signal)
      return fetchFn(input, {
        ...init,
        signal: AbortSignal.any([init.signal, limit()]),
      });
    const request = input instanceof Request ? input : null;
    const method = init?.method ?? request?.method ?? "GET";
    const attempts = method === "GET" ? ATTEMPTS : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetchFn(input, { ...init, signal: limit() });
        // 머리글만 오고 본문이 멈추는 것도 여기서 다시 받게 본문까지 받아 둔다
        return res.body ? new Response(await res.arrayBuffer(), res) : res;
      } catch (err) {
        if (attempt < attempts) {
          await pause(attempt * 1000);
          continue;
        }
        const why = err instanceof Error ? err.message : String(err);
        throw new Error(`${request?.url ?? input} 주소에서 받지 못함(${why})`, {
          cause: err,
        });
      }
    }
  };
}

const DEFAULT_IO: Io = {
  fetch: steadyFetch(fetch),
  print: (text) => console.log(text),
  error: (text) => console.error(text),
  progress: process.stderr.isTTY
    ? (label) => (done, total) => {
        process.stderr.write(
          done === undefined ? label : `\r${label} ${done}/${total}`,
        );
        if (done === total) process.stderr.write("\n");
      }
    : null,
  env: process.env,
};

async function runLedger(
  cmd: Extract<Command, { kind: "ledger" }>,
  io: Io,
): Promise<number> {
  const queries = cmd.tickets.map((text) => {
    const q = parseTicketQuery(text);
    if (!q)
      throw new Error(
        `예측서를 읽지 못했습니다: ${text} (예: 12-abcd ef01 2345)`,
      );
    return { text, q };
  });
  const source = await resolveSource(
    cmd.source,
    cmd.base,
    cmd.anchorRepo,
    io.fetch,
  );
  // 장부를 한 번 받아 내 응모권을 찾고, 찾은 응모권은 작업 증명까지 전부 계산하게 검사에 넘긴다
  const ledger = await loadPublicLedger(
    source.base,
    source.fetch,
    cmd.json ? undefined : io.progress?.("장부 받는 중"),
  );
  const pending =
    source.kind === "server" ? null : await pendingRounds(cmd.base, ledger, io);
  const compared = cmd.compare
    ? await compareSources(cmd, source, ledger, io)
    : null;
  const findings = queries.map(({ text, q }) => ({
    query: text,
    finding: findTicket(ledger, q),
  }));
  const mine = findings.flatMap(({ finding }) =>
    finding.found ? [ticketIdFromHex(finding.id) as Uint8Array] : [],
  );
  const result = await checkPublicLedger({
    base: source.base,
    ledger,
    // 폴더 원천이면 file:// 주소(가벼운 기록 대조)도 읽는 fetch. 그 밖의 주소는 io.fetch로 넘긴다
    fetch: source.fetch,
    powSample: cmd.powSample,
    saved: source.kind === "folder",
    ...(!cmd.json && io.progress
      ? {
          onRound: io.progress("검사하는 중"),
          onItem: (name, done, total) => io.progress?.(name)(done, total),
        }
      : {}),
    ...(cmd.anchorRepo !== undefined ? { anchorRepo: cmd.anchorRepo } : {}),
    ...(mine.length > 0 ? { mine } : {}),
    ...(cmd.evidence
      ? { earlySeals: folderEarlySealSource(cmd.evidence) }
      : {}),
    // 정식 회차의 관측 전 사본 커밋 시각·활동 기록은 모든 회차를 본다(docs/36 11-51). 토큰은 어디에도 찍지 않는다
    github: {
      scope: "all",
      fetch: io.fetch,
      ...(io.env.GITHUB_TOKEN ? { token: io.env.GITHUB_TOKEN } : {}),
    },
  });
  // 대조할 장부를 받지 못한 것은 어긋남이 아니라 검사를 다 하지 못한 것이다
  const unread = compared !== null && "error" in compared;
  const differs = compared !== null && !unread && !sameLedgers(compared);
  const failed =
    result.items.some((i) => i.status === "fail") ||
    findings.some((f) => !f.finding.found || !f.finding.included) ||
    differs;
  if (cmd.json) {
    const { ledger: _, ...rest } = result;
    io.print(
      JSON.stringify(
        {
          base: source.base,
          from: { kind: source.kind, label: source.label },
          pending,
          compare: compared,
          ...rest,
          mine: findings.map(({ query, finding }) =>
            finding.found
              ? {
                  query,
                  found: true,
                  round: finding.round,
                  id: finding.id,
                  included: finding.included,
                  rank: finding.rank,
                  void: finding.void,
                  numbers: finding.ticket.numbers,
                }
              : { query, found: false, reason: finding.reason },
          ),
          ok: !failed && !unread,
        },
        null,
        2,
      ),
    );
  } else
    io.print(
      ledgerReport(
        source.label,
        result,
        findings,
        sourceNotes(source.kind, pending, compared),
        differs ? "differs" : unread ? "unread" : null,
      ),
    );
  return failed ? 1 : unread ? 2 : 0;
}

/** 서버는 닫았지만 원천(앵커 저장소)에 아직 없는 회차. 서버에 닿지 못하면 error */
type Pending =
  | { server: number; source: number; from: number; to: number }
  | { error: string };

async function pendingRounds(
  server: string,
  ledger: PublicLedger,
  io: Io,
): Promise<Pending> {
  const have = ledger.records.length;
  try {
    const res = await io.fetch(`${server}/ledger/head.json`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(fetchFailure("head.json", res.status));
    const { rounds } = (await res.json()) as { rounds: number };
    if (!Number.isSafeInteger(rounds) || rounds < 0)
      throw new Error("head.json의 모양이 맞지 않습니다");
    return { server: rounds, source: have, from: have + 1, to: rounds };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** 두 원천 대조: 원천이 서버면 앵커 저장소와, 아니면 서버와 */
type Compared =
  | { other: string; rounds: number; differences: string[] }
  | { other: string; error: string };

const sameLedgers = (compared: Compared) =>
  "differences" in compared && compared.differences.length === 0;

async function compareSources(
  cmd: Extract<Command, { kind: "ledger" }>,
  source: ResolvedSource,
  ledger: PublicLedger,
  io: Io,
): Promise<Compared> {
  const kind = source.kind === "server" ? "github" : "server";
  let label = kind === "github" ? "앵커 저장소" : cmd.base;
  try {
    const otherSource = await resolveSource(
      { kind },
      cmd.base,
      cmd.anchorRepo,
      io.fetch,
    );
    label = otherSource.label;
    const other = await loadPublicLedger(otherSource.base, otherSource.fetch);
    let [server, anchor] =
      kind === "server" ? [other, ledger] : [ledger, other];
    let differences = compareLedgers(server, anchor);
    const short = () => server.records.length < anchor.records.length;
    // 서버를 먼저 받았으면 그 뒤에 닫힌 회차가 앵커에 올랐을 수 있다. 서버의 장부를 다시 받아 끝까지 견준다
    if (kind === "github" && short() && differences.length === 0) {
      label = source.label;
      server = await loadPublicLedger(source.base, source.fetch);
      label = otherSource.label;
      differences = compareLedgers(server, anchor);
    }
    // 회차는 서버가 닫은 뒤에 앵커에 오르니 서버가 더 짧을 수 없다
    if (short())
      differences.push(
        `서버의 장부가 앵커 사본보다 짧습니다(서버 ${server.records.length}회차, 앵커 ${anchor.records.length}회차)`,
      );
    return {
      other: label,
      rounds: Math.min(server.records.length, anchor.records.length),
      differences,
    };
  } catch (err) {
    // 받기는 했는데 읽을 수 없는 파일은 어긋난 것이다
    if (err instanceof MalformedLedgerFile)
      return { other: label, rounds: 0, differences: [err.message] };
    return {
      other: label,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function sourceNotes(
  kind: ResolvedSource["kind"],
  pending: Pending | null,
  compared: Compared | null,
): string[] {
  const out: string[] = [];
  if (pending && "error" in pending)
    out.push(
      `서버 head.json을 받지 못해 아직 앵커에 오르지 않은 회차를 세지 못했습니다(${pending.error})`,
    );
  else if (pending && pending.to >= pending.from) {
    const { from, to, server } = pending;
    const rounds = from === to ? from : `${from}~${to}`;
    const late = to - from + 1 > ANCHOR_LAG ? "주의    " : "";
    out.push(
      kind === "folder"
        ? `받아 둔 폴더에 없는 회차: ${rounds}(서버는 ${server}회차까지 닫음)`
        : `${late}아직 앵커에 오르지 않은 회차: ${rounds}(서버는 ${server}회차까지 닫음. 앵커는 회차가 닫힌 뒤 오르고, raw 주소는 약 5분 캐시됩니다)`,
    );
  } else if (pending && pending.server < pending.source)
    out.push(
      `주의    서버의 장부가 앵커 사본보다 짧습니다(서버 ${pending.server}회차, 앵커 ${pending.source}회차)`,
    );
  else if (pending)
    out.push(`서버가 닫은 ${pending.server}회차까지 모두 앵커에 있습니다`);
  if (compared && "error" in compared)
    out.push(
      `못 함   두 원천 대조: ${obj(compared.other)} 받지 못했습니다(${compared.error})`,
    );
  else if (compared && compared.differences.length === 0)
    out.push(
      `통과    두 원천 대조: ${wa(compared.other)} 겹치는 ${compared.rounds}회차가 같습니다`,
    );
  else if (compared) {
    out.push(`실패    두 원천 대조: ${wa(compared.other)} 다릅니다`);
    for (const d of compared.differences) out.push(`        ${d}`);
  }
  return out;
}

async function loadHashes(source: string, io: Io): Promise<BuildHashes> {
  if (/^https?:\/\//.test(source)) {
    const res = await io.fetch(source, { cache: "no-store" });
    if (!res.ok)
      throw new Error(`해시 목록을 받지 못했습니다(${res.status}): ${source}`);
    return parseBuildHashes(await res.text());
  }
  return parseBuildHashes(readFileSync(source, "utf8"));
}

const list = (paths: string[], max = 10) =>
  paths.length > max
    ? [...paths.slice(0, max), `… 외 ${paths.length - max}개`]
    : paths;

async function runSite(
  cmd: Extract<Command, { kind: "site" }>,
  io: Io,
): Promise<number> {
  const source = cmd.hashes ?? `${cmd.site}/${HASHES_FILE}`;
  const hashes = await loadHashes(source, io);
  const selfOk = treeDigest(hashes.files) === hashes.digest;
  let build: TreeDiff | undefined;
  // 기본은 SITE_SCOPE_LABEL 범위만 본다(--all이면 그림까지 전부)
  const inScope = (files: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(files).filter(([p]) => siteScope(p, cmd.all)),
    );
  if (cmd.build)
    build = diffTrees(inScope(hashes.files), inScope(hashTree(cmd.build)));
  let site: SiteCheck | undefined;
  if (cmd.download)
    site = await checkSiteFiles(cmd.site, hashes, {
      all: cmd.all,
      fetch: io.fetch,
      ...(cmd.json ? {} : { onProgress: io.progress?.("파일 받는 중") }),
    });
  const buildOk =
    !build ||
    (build.changed.length === 0 &&
      build.missing.length === 0 &&
      build.extra.length === 0);
  // 제대로 만든 목록에는 비교할 파일이 늘 있다
  const comparable = Object.keys(inScope(hashes.files)).length;
  // 목록에 있는 파일을 사이트가 없다고 답하면 어긋난 것이고, 받지 못했으면 비교하지 못한 것이다
  const siteDiffers =
    site !== undefined && site.changed.length + site.missing.length > 0;
  const differs = !selfOk || comparable === 0 || !buildOk || siteDiffers;
  const unread = (site?.failed.length ?? 0) > 0;
  const ok = !differs && !unread;
  const code = differs ? 1 : unread ? 2 : 0;
  if (cmd.json) {
    io.print(
      JSON.stringify(
        {
          hashes: source,
          commit: hashes.commit,
          dirty: hashes.dirty,
          env: hashes.env,
          digest: hashes.digest,
          files: Object.keys(hashes.files).length,
          comparable,
          digestOk: selfOk,
          build,
          site,
          ok,
        },
        null,
        2,
      ),
    );
    return code;
  }
  const out: string[] = [];
  out.push(`하늘의 별 따기 화면 코드 해시 비교 · ${source}`);
  out.push(
    `커밋 ${hashes.commit}${hashes.dirty ? " (커밋하지 않은 변경이 있던 빌드)" : ""} · 파일 ${Object.keys(hashes.files).length}개 · Node ${hashes.node}`,
  );
  out.push(
    `빌드 변수 ${
      Object.entries(hashes.env)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ") || "(없음)"
    }`,
  );
  out.push(
    `${selfOk ? "통과  " : "실패  "}  목록의 digest ${hashes.digest}${selfOk ? "" : " — 파일 목록으로 다시 계산한 값과 다릅니다"}`,
  );
  if (comparable === 0)
    out.push("실패    해시 목록에 비교할 파일이 하나도 없습니다");
  if (build) {
    out.push(
      `${buildOk ? "통과  " : "실패  "}  내 빌드(${cmd.build}): 같은 파일 ${build.same}개${cmd.all ? "" : `(${SITE_SCOPE_LABEL})`}`,
    );
    for (const p of list(build.changed)) out.push(`        다름: ${p}`);
    for (const p of list(build.missing))
      out.push(`        내 빌드에 없음: ${p}`);
    for (const p of list(build.extra))
      out.push(`        내 빌드에만 있음: ${p}`);
  }
  if (site) {
    out.push(
      `${siteDiffers ? "실패  " : unread ? "못 함 " : "통과  "}  사이트(${cmd.site})에서 받은 파일 ${site.checked}개${cmd.all ? "" : `(${SITE_SCOPE_LABEL})`}`,
    );
    for (const p of list(site.changed)) out.push(`        다름: ${p}`);
    for (const p of list(site.missing)) out.push(`        사이트에 없음: ${p}`);
    for (const p of list(site.failed)) out.push(`        받지 못함: ${p}`);
  }
  out.push(
    ok
      ? build && site
        ? "결과: 사이트가 내준 화면 코드가 이 커밋을 직접 빌드한 것과 같습니다"
        : build
          ? "결과: 내 빌드가 목록과 같습니다"
          : "결과: 사이트 파일이 목록과 같습니다. 목록이 그 커밋에서 나온 것인지는 --build로 직접 빌드해 확인하세요"
      : differs
        ? "결과: 어긋나는 파일이 있습니다"
        : "결과: 받지 못한 파일이 있어 모두 비교하지 못했습니다",
  );
  io.print(out.join("\n"));
  return code;
}

/** 봉인 파일을 나오는 대로 받아 둔다(docs/36 11-20). --once가 아니면 끌 때까지 */
async function runWatch(
  cmd: Extract<Command, { kind: "watch" }>,
  io: Io,
): Promise<number> {
  io.print(
    `${cmd.base}의 봉인 파일과 관측 전 사본을 ${cmd.out}에 받아 둡니다(${cmd.interval}초마다)`,
  );
  for (;;) {
    try {
      for (const line of await watchOnce(cmd.base, cmd.out, io.fetch, {
        anchorRepo:
          cmd.anchorRepo === undefined ? STARDRAW_ANCHOR_REPO : cmd.anchorRepo,
      }))
        io.print(line);
    } catch (err) {
      io.error(
        `묻지 못했습니다: ${err instanceof Error ? err.message : String(err)}`,
      );
      if (cmd.once) return 2;
    }
    if (cmd.once) return 0;
    await new Promise((r) => setTimeout(r, cmd.interval * 1000));
  }
}

export async function main(
  argv: readonly string[],
  overrides: Partial<Io> = {},
): Promise<number> {
  const io: Io = { ...DEFAULT_IO, ...overrides };
  let cmd: Command;
  try {
    cmd = parseArgs(argv);
  } catch (err) {
    io.error(`${err instanceof Error ? err.message : String(err)}\n`);
    io.error(USAGE);
    return 2;
  }
  if (cmd.kind === "help") {
    io.print(USAGE);
    return 0;
  }
  try {
    if (cmd.kind === "watch") return await runWatch(cmd, io);
    return cmd.kind === "ledger"
      ? await runLedger(cmd, io)
      : await runSite(cmd, io);
  } catch (err) {
    // 받은 파일을 읽을 수 없는 것은 검사를 못 한 것이 아니라 장부가 틀린 것이다
    if (err instanceof MalformedLedgerFile) {
      io.error(`실패: ${err.message}`);
      return 1;
    }
    io.error(
      `검사하지 못했습니다: ${err instanceof Error ? err.message : String(err)}`,
    );
    return 2;
  }
}
