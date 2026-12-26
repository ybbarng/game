import { anchorPath, branchRef, earlySealPath, rawUrl } from "./anchor";
import { drandRoundForClose, drandTime } from "./drand";
import type { CheckItem, CheckStatus, PublicSealFile } from "./public-ledger";
import type { RoundRecord } from "./record";
import { roundList } from "./round-list";
import { phaseOf, roundTimes, type Schedule } from "./schedule";
import {
  type CopyArchive,
  type CopyBranch,
  type CopyText,
  copyPast,
  type EarlySealCommit,
  gitBlobHash,
  HISTORY_PAGE,
  readSealCopy,
  readSealEvidence,
  UNKNOWN,
  type Unknown,
} from "./seal-copy";
import type { TsaAuthority } from "./tsa";

/**
 * 정식 회차의 관측 전 사본(docs/36 11-51, 보안 표 O10).
 * 정식 단계 회차는 봉인 파일이 앵커 저장소 main의 `early-seals/`에 「drand 시각 − EARLY_SEAL_MARGIN」까지 올라야 유효다.
 * 서버는 그 사본을 확인한 뒤에야 우리 서버에 봉인 파일을 공개하고, 기한까지 확인하지 못하면 토큰을 버리고 무효로 닫는다.
 * 그래서 「유효인데 사본이 없음」과 「무효인데 제때 올린 사본이 있음」이 모두 검사 실패다.
 * 커밋 시각은 커밋하는 쪽이 정할 수 있어, GitHub가 남기는 활동 기록(서명 없음)과 대조해 늦으면 「주의」로 둔다.
 */

/** 관측 전 사본을 올려야 하는 기한: drand 시각보다 이만큼(초) 앞 */
export const EARLY_SEAL_MARGIN = 60;

/** 사본이 있어야 유효한 회차인지(정식 단계). 시험 단계와 단계가 없는 연습 장부는 아니다 */
export function requiresEarlySeal(schedule: Schedule, round: number): boolean {
  return phaseOf(schedule, round) === "live";
}

/** 그 회차의 관측 전 사본 기한(초): drand 시각 − EARLY_SEAL_MARGIN */
export function earlySealDeadline(schedule: Schedule, round: number): number {
  const { closesAt } = roundTimes(schedule, round);
  return drandTime(drandRoundForClose(closesAt)) - EARLY_SEAL_MARGIN;
}

export type { EarlySealCommit, Malformed, Unknown } from "./seal-copy";
export { MALFORMED, UNKNOWN } from "./seal-copy";

/** 저장소 활동 기록 한 줄(GitHub Activity API) */
export interface RepoActivity {
  ref: string;
  type: string;
  after: string;
  /** GitHub가 남긴 시각(초) */
  at: number;
}

/** main·trial의 강제 push·브랜치 삭제 기록 */
export interface RewriteLog {
  /** 찾은 기록. 나머지를 받지 못했어도 찾은 것은 남긴다 */
  found: RepoActivity[];
  /** 다 받아 모두 읽었나. 아니면 `found`가 비어 있어도 없다고 말할 수 없다 */
  complete: boolean;
}

/**
 * 공개 증인(앵커 저장소 main). 다른 증인(다른 저장소, 기기 사본)을 더할 때도 이 모양을 따른다
 */
export interface GitHubWitness {
  /** main의 관측 전 사본 글. 없으면 null */
  copy(round: number): Promise<string | null | Unknown>;
  /** 그 사본을 직접 열어 볼 수 있는 자리(브랜치와 경로) */
  where(round: number): string;
  /** 그 사본 경로를 마지막으로 바꾼 main 커밋. 없으면 null */
  commit(round: number): Promise<EarlySealCommit | null | Unknown>;
  /**
   * 그 커밋으로 브랜치(없으면 main)를 옮긴 push의 시각(활동 기록). 기록에서 찾지 못하면 null.
   * `until`을 주면 활동 기록을 처음부터 읽고 그 시각을 지나면 그만 읽는다(오래된 push는 이쪽이 가깝다)
   */
  pushedAt(
    commit: EarlySealCommit,
    branch?: CopyBranch,
    until?: number,
  ): Promise<number | null | Unknown>;
  /** main·trial의 강제 push·브랜치 삭제 기록 */
  rewrites(): Promise<RewriteLog>;
}

/** 활동 기록에서 거슬러 볼 기간: 지난 24시간, 지난 30일 */
export type AnchorPeriod = "day" | "month";

/** 지난 시점의 앵커 폴더 목록 */
export interface PastAnchors {
  /** 그 시점의 커밋 */
  sha: string;
  /** 그 커밋을 올린 시각(초, 활동 기록) */
  at: number;
  /** 이름 → git 해시 */
  files: ReadonlyMap<string, string>;
}

/** 앵커 파일이 든 폴더 */
export interface AnchorFolder {
  /**
   * 그 브랜치의 앵커 폴더에 지금 있는 것: 이름 → git 해시. 목록이 잘렸으면 받지 못한 것이다.
   * 목록 없이도 파일을 하나씩 받아 견줄 수 있어, 뒤에 꼭 물을 것(`CALLS_AFTER_ANCHORS`)의 몫이 남을 때만 묻는다
   */
  anchors(branch: string): Promise<ReadonlyMap<string, string> | Unknown>;
  /**
   * 그 기간의 첫 push 바로 뒤에 그 폴더에 있던 것. 그 기간에 push가 없었으면 null.
   * 요청은 두 번이고, 뒤에 꼭 물을 것의 몫(`reserve`, 없으면 가장 많을 때의 `CALLS_AFTER_ANCHORS`)이 남을 때만 묻는다
   */
  anchorsSince(
    branch: string,
    period: AnchorPeriod,
    reserve?: number,
  ): Promise<PastAnchors | null | Unknown>;
  /** 그 회차의 앵커 파일을 바꾼 커밋. 최근 것부터. push 시각을 물을 한 번은 남긴다 */
  anchorHistory(
    branch: CopyBranch,
    round: number,
  ): Promise<readonly EarlySealCommit[] | Unknown>;
}

export interface GitHubWitnessOptions {
  repo: string;
  ledger: string;
  /** raw.githubusercontent.com 받기(사본 글) */
  rawFetch: typeof fetch;
  /** api.github.com 받기(커밋 시각·활동 기록). 기본은 rawFetch */
  apiFetch?: typeof fetch;
  /** api.github.com 인증 토큰(터미널 검사기의 GITHUB_TOKEN). 어디에도 찍지 않는다 */
  token?: string;
  /** api.github.com에 보낼 요청 수 상한(검증 페이지는 IP당 1시간 60번 한도를 아낀다). 기본 끝없음 */
  maxApiCalls?: number;
}

/** 활동 기록에서 그 커밋을 찾으며 거슬러 볼 범위: 커밋 시각보다 하루 앞까지 */
const ACTIVITY_LOOKBACK = 86400;
const REWRITE_TYPES = ["force_push", "branch_deletion"] as const;
/**
 * 목록에서 파일로 보는 것. 실행 표시(100755)는 글과 상관없어 함께 받는다.
 * 서브모듈(160000)의 해시는 저장소에 없는 것도 적을 수 있고, 심볼릭 링크(120000)의 해시는 가리키는 경로의 것이다
 */
const FILE_MODES = new Set(["100644", "100755"]);
const COPY_BRANCHES: readonly string[] = [
  "main",
  "trial",
] satisfies CopyBranch[];
const WATCHED_REFS = COPY_BRANCHES.map(branchRef);

const seconds = (iso: unknown) =>
  typeof iso === "string" && Number.isFinite(Date.parse(iso))
    ? Math.floor(Date.parse(iso) / 1000)
    : null;

/** Link 머리글의 다음 쪽 주소 */
function nextLink(res: Response): string | null {
  const link = res.headers.get("link") ?? "";
  const m = /<([^>]+)>;\s*rel="next"/.exec(link);
  return m ? (m[1] as string) : null;
}

/** 같은 물음은 한 번만 보낸다. 받지 못한 것은 기억하지 않는다 */
function remembered<T>(
  ask: (key: string) => Promise<T | Unknown>,
): (key: string) => Promise<T | Unknown> {
  const known = new Map<string, T>();
  return async (key) => {
    if (known.has(key)) return known.get(key) as T;
    const got = await ask(key);
    if (got !== UNKNOWN) known.set(key, got as T);
    return got;
  };
}

/** GitHub 앵커 저장소를 증인으로. 사본의 폴더 목록과 커밋 기록(docs/36 11-84)도 같은 요청 수 상한 안에서 받는다 */
export function githubWitness(
  opts: GitHubWitnessOptions,
): GitHubWitness & CopyArchive & AnchorFolder {
  const api = `https://api.github.com/repos/${opts.repo}`;
  const apiFetch = opts.apiFetch ?? opts.rawFetch;
  const max = opts.maxApiCalls ?? Number.POSITIVE_INFINITY;
  let calls = 0;
  let limited = false;
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
  };
  const call = async (
    url: string,
    missing = false,
  ): Promise<Response | Unknown> => {
    if (limited || calls >= max) return UNKNOWN;
    calls++;
    try {
      const res = await apiFetch(url.startsWith("https://") ? url : api + url, {
        headers,
        cache: "no-store",
      });
      // 한도(403·429)에 걸리면 이번 검사에서는 더 묻지 않는다
      if (res.status === 403 || res.status === 429) {
        limited = true;
        return UNKNOWN;
      }
      return res.ok || (missing && res.status === 404) ? res : UNKNOWN;
    } catch {
      return UNKNOWN;
    }
  };

  const at = (ref: string, round: number) =>
    `${ref}/${earlySealPath(opts.ledger, round)}`;
  const readUrl = remembered<CopyText | null>(async (url) => {
    try {
      const res = await opts.rawFetch(url, { cache: "no-store" });
      if (res.status === 404) return null;
      if (!res.ok) return UNKNOWN;
      // 해시는 받은 바이트로 센다. 글로 읽었다가 다시 쓰면 달라질 수 있다
      const bytes = new Uint8Array(await res.arrayBuffer());
      return {
        text: new TextDecoder().decode(bytes),
        blob: await gitBlobHash(bytes),
      };
    } catch {
      return UNKNOWN;
    }
  });
  /** `ref`는 브랜치 이름이나 커밋 sha */
  const read = (ref: string, round: number) =>
    readUrl(
      rawUrl(
        opts.repo,
        COPY_BRANCHES.includes(ref) ? branchRef(ref) : ref,
        earlySealPath(opts.ledger, round),
      ),
    );
  const history = remembered<EarlySealCommit[]>(async (query) => {
    const res = await call(`/commits?${query}&per_page=${HISTORY_PAGE}`);
    if (res === UNKNOWN) return UNKNOWN;
    try {
      const rows = (await res.json()) as {
        sha?: string;
        commit?: { committer?: { date?: string } };
      }[];
      const commits: EarlySealCommit[] = [];
      for (const row of rows) {
        const date = seconds(row.commit?.committer?.date);
        if (!row.sha || date === null) return UNKNOWN;
        commits.push({ sha: row.sha, date });
      }
      return commits;
    } catch {
      return UNKNOWN;
    }
  });
  const changesOf = (branch: CopyBranch, path: string) =>
    history(`sha=${branchRef(branch)}&path=${encodeURIComponent(path)}`);
  const historyOf = (branch: CopyBranch, round: number) =>
    changesOf(branch, earlySealPath(opts.ledger, round));
  /** `path`가 든 폴더에 있는 파일의 이름 → git 해시. `ref`는 브랜치의 전체 이름이나 커밋 sha */
  const folderOf = async (
    ref: string,
    path: string,
  ): Promise<Map<string, string> | Unknown> => {
    const folder = path.replace(/\/[^/]*$/, "");
    const res = await call(
      `/git/trees/${encodeURIComponent(`${ref}:${folder}`)}`,
      true,
    );
    if (res === UNKNOWN) return UNKNOWN;
    if (res.status === 404) return new Map();
    try {
      const { truncated, tree } = (await res.json()) as {
        truncated?: boolean;
        tree?: { path?: string; mode?: string; type?: string; sha?: string }[];
      };
      // 잘린 목록으로는 없는 회차를 가릴 수 없다
      if (truncated !== false || !Array.isArray(tree)) return UNKNOWN;
      return new Map(
        tree.flatMap(({ path, mode, type, sha }) =>
          path && sha && type === "blob" && FILE_MODES.has(mode ?? "")
            ? [[path, sha] as const]
            : [],
        ),
      );
    } catch {
      return UNKNOWN;
    }
  };
  /** 이만큼 더 물어도 뒤에 꼭 물을 것의 몫이 남나 */
  const roomFor = (more: number, reserve = CALLS_AFTER_ANCHORS) =>
    calls + more + reserve <= max;
  const anchorsNow = remembered<ReadonlyMap<string, string>>(async (branch) =>
    roomFor(1)
      ? folderOf(branchRef(branch), anchorPath(opts.ledger, 1))
      : UNKNOWN,
  );
  const list = remembered<ReadonlyMap<number, string>>(async (branch) => {
    const files = await folderOf(
      branchRef(branch),
      earlySealPath(opts.ledger, 1),
    );
    if (files === UNKNOWN) return UNKNOWN;
    return new Map(
      [...files].flatMap(([path, sha]) => {
        const round = /^(\d+)\.json$/.exec(path)?.[1];
        return round ? [[Number(round), sha] as const] : [];
      }),
    );
  });

  // 브랜치와 읽는 방향마다 활동 기록(쪽마다 100줄). 여러 회차가 같은 목록을 나눠 쓴다
  const activityFrom = (branch: CopyBranch, order: string) => ({
    rows: [] as RepoActivity[],
    next: `/activity?ref=${branchRef(branch)}${order}&per_page=100` as
      | string
      | null,
    whole: true,
  });
  const activitiesFrom = (order: string) => ({
    main: activityFrom("main", order),
    trial: activityFrom("trial", order),
  });
  const latestFirst = activitiesFrom("");
  const oldestFirst = activitiesFrom("&direction=asc");
  /** 읽은 줄과, 받은 줄을 모두 읽었는지(`whole`). 읽지 못한 줄이 있으면 찾는 기록이 없다고 말할 수 없다 */
  const parse = (rows: unknown): { rows: RepoActivity[]; whole: boolean } => {
    if (!Array.isArray(rows)) return { rows: [], whole: false };
    const read = rows.flatMap((r) => {
      const at = seconds(r?.timestamp);
      return at === null ||
        typeof r.ref !== "string" ||
        typeof r.activity_type !== "string"
        ? []
        : [
            {
              ref: r.ref,
              type: r.activity_type,
              after: String(r.after ?? ""),
              at,
            },
          ];
    });
    return { rows: read, whole: read.length === rows.length };
  };

  /** 강제 push·브랜치 삭제 기록 한 쪽. `more`면 이 쪽에 다 담기지 않았다 */
  const rewritePage = async (type: string, ref?: string) => {
    const res = await call(
      `/activity?${ref ? `ref=${ref}&` : ""}activity_type=${type}&per_page=100`,
    );
    const none = { rows: [], whole: false, more: false };
    if (res === UNKNOWN) return none;
    try {
      const { rows, whole } = parse(await res.json());
      return {
        rows: rows.filter(
          (a) => WATCHED_REFS.includes(a.ref) && a.type === type,
        ),
        whole,
        more: nextLink(res) !== null,
      };
    } catch {
      return none;
    }
  };
  const readRewrites = async (): Promise<RewriteLog> => {
    const found = new Map<string, RepoActivity>();
    let complete = true;
    const take = (rows: readonly RepoActivity[]) => {
      for (const a of rows)
        found.set(`${a.type} ${a.ref} ${a.after} ${a.at}`, a);
    };
    for (const type of REWRITE_TYPES) {
      const all = await rewritePage(type);
      take(all.rows);
      if (!all.more) {
        complete &&= all.whole;
        continue;
      }
      // 한 쪽에 다 담기지 않았을 때만 브랜치마다 따로 묻는다
      for (const ref of WATCHED_REFS) {
        const own = await rewritePage(type, ref);
        take(own.rows);
        complete &&= own.whole && !own.more;
      }
    }
    return { found: [...found.values()], complete };
  };
  /** 여러 항목이 불러도 한 번만 묻는다 */
  let rewriteLog: Promise<RewriteLog> | null = null;

  return {
    where: (round) => at("main", round),
    async copy(round) {
      const got = await read("main", round);
      return got === UNKNOWN || got === null ? got : got.text;
    },
    async commit(round) {
      const commits = await historyOf("main", round);
      return commits === UNKNOWN ? UNKNOWN : (commits[0] ?? null);
    },
    list,
    anchors: anchorsNow,
    async anchorsSince(branch, period, reserve) {
      if (!roomFor(2, reserve)) return UNKNOWN;
      const res = await call(
        `/activity?ref=${branchRef(branch)}&direction=asc&time_period=${period}&per_page=1`,
      );
      if (res === UNKNOWN) return UNKNOWN;
      let first: RepoActivity | undefined;
      try {
        const { rows, whole } = parse(await res.json());
        if (!whole) return UNKNOWN;
        first = rows[0];
      } catch {
        return UNKNOWN;
      }
      if (!first) return null;
      if (first.ref !== branchRef(branch)) return UNKNOWN;
      // 브랜치를 지운 기록에는 그때의 커밋이 없다
      if (!/^(?!0+$)[0-9a-f]{40}$/.test(first.after)) return UNKNOWN;
      const files = await folderOf(first.after, anchorPath(opts.ledger, 1));
      return files === UNKNOWN
        ? UNKNOWN
        : { sha: first.after, at: first.at, files };
    },
    history: historyOf,
    read,
    at,
    async anchorHistory(branch, round) {
      return calls + 1 < max
        ? changesOf(branch, anchorPath(opts.ledger, round))
        : UNKNOWN;
    },
    async pushedAt(commit, branch = "main", until) {
      const activity = (until === undefined ? latestFirst : oldestFirst)[
        branch
      ];
      /** 여기까지 읽었으면 더 읽을 쪽에는 찾는 것이 없다 */
      const enough = (at: number) =>
        until === undefined ? at < commit.date - ACTIVITY_LOOKBACK : at > until;
      for (;;) {
        const hit = activity.rows.find(
          (a) => a.after === commit.sha && a.type !== "branch_deletion",
        );
        if (hit) return hit.at;
        const last = activity.rows.at(-1)?.at;
        if (activity.next === null || (last !== undefined && enough(last)))
          return activity.whole ? null : UNKNOWN;
        const res = await call(activity.next);
        if (res === UNKNOWN) return UNKNOWN;
        try {
          const { rows, whole } = parse(await res.json());
          activity.rows.push(...rows);
          activity.whole &&= whole;
        } catch {
          return UNKNOWN;
        }
        activity.next = nextLink(res);
      }
    },
    rewrites() {
      rewriteLog ??= readRewrites();
      return rewriteLog;
    },
  };
}

/** 봉인 파일 글이 공개 장부의 봉인 파일과 같은 내용인지(JSON 한 줄을 같은 차례로 다시 쓴 값으로) */
export function sameSealText(text: string, seal: PublicSealFile): boolean {
  try {
    return JSON.stringify(JSON.parse(text)) === JSON.stringify(seal);
  } catch {
    return false;
  }
}

/** 검증 페이지가 사본 글을 보는 최근 정식 회차 수 */
export const FOCUS_RECENT_COPIES = 24;
/** 검증 페이지가 커밋 시각·활동 기록을 보는 회차 수 상한과, 늘 넣는 최근 회차 수 */
export const FOCUS_API_ROUNDS = 12;
export const FOCUS_RECENT_API = 3;
/** 검증 페이지의 api.github.com 요청 상한(강제 push·삭제 2번, 한 쪽을 넘으면 6번까지 + 회차마다 커밋 1번 + 시험 회차 목록 1번 + 몫이 남으면 앵커 목록·지난 목록·예고가 실린 회차 + 남는 만큼 활동 기록) */
export const FOCUS_API_CALLS = 20;
/** 앵커 폴더 목록 뒤에 꼭 물을 것: 정식 회차의 커밋 시각(회차마다 1번), 시험 회차 폴더 목록 1번, push 시각을 찾을 활동 기록 1번 */
const callsAfterAnchors = (rounds: number) => rounds + 2;
/** 고른 회차가 가장 많을 때 */
const CALLS_AFTER_ANCHORS = callsAfterAnchors(FOCUS_API_ROUNDS);
/** 이 장부에서 검증 페이지가 고르는 회차로 셈한, 앵커 폴더 목록 뒤에 꼭 물을 것 */
export const focusReserve = (
  records: readonly RoundRecord[],
  schedule: Schedule,
) =>
  callsAfterAnchors(
    focusRounds(records.filter((r) => requiresEarlySeal(schedule, r.round)))
      .size,
  );
/** raw 주소 캐시(약 5분) 때문에 drand가 이만큼 안에 지난 회차의 사본이 안 보이면 확인 못 함으로 둔다 */
export const RAW_GRACE = 600;

/** 어디까지 보나: 모든 정식 회차(터미널 검사기) 또는 고른 회차(검증 페이지) */
export type EarlySealScope = "all" | "focus";

/** 검증 페이지가 고르는 회차: 입상(1~3등) 회차·무효 회차·최근 3회 가운데 최근 12회차 */
export function focusRounds(live: readonly RoundRecord[]): Set<number> {
  const picked = live.filter(
    (r) =>
      r.void ||
      r.winners?.[1]?.length ||
      r.winners?.[2]?.length ||
      r.winners?.[3]?.length,
  );
  const recent = live.slice(-FOCUS_RECENT_API);
  return new Set(
    [...new Set([...picked, ...recent].map((r) => r.round))]
      .sort((a, b) => a - b)
      .slice(-FOCUS_API_ROUNDS),
  );
}

export const EARLY_SEAL_LABEL =
  "관측 전 봉인 사본(정식 회차는 drand 1분 전까지 공개 저장소에 올라야 유효)";
export const ACTIVITY_LABEL =
  "GitHub 활동 기록(관측 전 사본을 올린 시각, 강제 push·브랜치 삭제)";

const iso = (s: number) => new Date(s * 1000).toISOString().slice(0, 19);

export interface EarlySealCheckOptions {
  witness: GitHubWitness;
  scope?: EarlySealScope;
  /** 지금(초). raw 캐시 여유 판단에만 쓴다 */
  now?: number;
  /** 커밋 시각을 보는 회차마다 사본을 고친 적이 있는지도 본다(docs/36 11-84). 없으면 보지 않는다 */
  archive?: CopyArchive;
  /** push 시각을 묻기 바로 앞에 부른다. 활동 기록이 요청 수를 다 쓰기 전에 물을 것을 여기서 묻는다 */
  beforePushes?: () => Promise<void>;
  tsaAuthorities?: readonly TsaAuthority[];
}

/**
 * 정식 유효 회차의 관측 전 사본(docs/36 11-51): 사본이 없거나·봉인 파일과 다르거나·커밋 시각이 기한보다 늦으면 실패.
 * 그 커밋의 활동 기록 push 시각이 늦거나 기록에 없으면 주의, main·trial의 강제 push·브랜치 삭제는 실패.
 * 무효 회차는 「무효 회차」 항목(voidRoundsItem)이 본다. 받지 못한 회차는 「확인 못 함」으로 적고 실패로 보지 않는다.
 * 사본이나 커밋 시각을 한 회차도 보지 못했거나, 강제 push·브랜치 삭제 기록을 다 받지 못했으면 통과가 아니라 건너뜀이다
 */
export async function earlySealItems(
  records: readonly RoundRecord[],
  seals: readonly PublicSealFile[],
  schedule: Schedule,
  options: EarlySealCheckOptions,
): Promise<[CheckItem, CheckItem]> {
  const { witness } = options;
  const scope = options.scope ?? "focus";
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const live = records.filter((r) => requiresEarlySeal(schedule, r.round));
  const sealOf = new Map(records.map((r, i) => [r.round, seals[i]]));
  const focus = focusRounds(live);
  const recentCopies = new Set(
    live.slice(-FOCUS_RECENT_COPIES).map((r) => r.round),
  );
  const fails: string[] = [];
  const warns: string[] = [];
  const copyUnknown: number[] = [];
  const timeUnknown: number[] = [];
  const pushUnknown: number[] = [];
  const pastUnknown: number[] = [];
  /** 올린 뒤에 고치거나 지운 기록이 있는 사본 */
  const edited: number[] = [];
  /** 커밋 시각이 기한 안인 회차. push 시각을 물을 것 */
  const timely: { round: number; commit: EarlySealCommit; deadline: number }[] =
    [];
  let copies = 0;
  let timed = 0;
  let pushed = 0;
  // 요청 상한이나 GitHub 한도에 걸려도 볼 수 있게, 회차 수와 상관없이 많아야 6번인 이 기록부터 묻는다
  const rewrites = await witness.rewrites();
  for (const record of live) {
    if (record.void) continue;
    const round = record.round;
    if (scope === "focus" && !focus.has(round) && !recentCopies.has(round))
      continue;
    const deadline = earlySealDeadline(schedule, round);
    const seal = sealOf.get(round);
    const copy = await witness.copy(round);
    if (copy === UNKNOWN) copyUnknown.push(round);
    else if (copy === null) {
      if (now < deadline + EARLY_SEAL_MARGIN + RAW_GRACE)
        copyUnknown.push(round);
      else fails.push(`${round}회: 관측 전 사본이 없습니다.`);
    } else if (!seal || !sameSealText(copy, seal))
      fails.push(`${round}회: 관측 전 사본이 봉인 파일과 다릅니다.`);
    else copies++;
    if (scope === "focus" && !focus.has(round)) continue;
    const commit = await witness.commit(round);
    if (commit === UNKNOWN || commit === null) {
      timeUnknown.push(round);
      continue;
    }
    // 기한 뒤에 고치거나 지운 사본도 커밋 시각만 적고 넘기지 않게, 고친 기록부터 본다
    const past = options.archive
      ? await copyPast(options.archive, "main", round)
      : null;
    if (past === UNKNOWN || past?.partial) pastUnknown.push(round);
    if (past && past !== UNKNOWN) {
      if (past.edited || past.removed) edited.push(round);
      for (const { where, date, text } of past.versions) {
        if (date > deadline) continue;
        const file = readSealEvidence(text);
        if (!file) continue;
        const reading = await readSealCopy(
          record,
          schedule,
          file,
          options.tsaAuthorities,
        );
        if (!reading.other) continue;
        fails.push(
          `${round}회: 결과 결정 전에 올린 봉인 사본의 봉인 값이 기록과 다릅니다(앵커 저장소 ${where}).`,
        );
        break;
      }
    }
    if (commit.date > deadline) {
      fails.push(
        `${round}회: 관측 전 사본 커밋 시각(${iso(commit.date)}Z)이 기한(${iso(deadline)}Z)보다 늦습니다.`,
      );
      continue;
    }
    timed++;
    timely.push({ round, commit, deadline });
  }
  // push 시각은 옛 회차일수록 활동 기록을 여러 쪽 거슬러 받아야 한다. 요청 상한이 있어도 시험 회차를 볼 수 있게,
  // 시험 회차 폴더 목록(docs/36 11-84)을 먼저 받고 push 시각은 마지막에 묻는다
  await options.archive?.list("trial");
  await options.beforePushes?.();
  for (const { round, commit, deadline } of timely) {
    const at = await witness.pushedAt(commit);
    if (at === UNKNOWN) pushUnknown.push(round);
    else if (at === null)
      warns.push(`${round}회: 활동 기록에서 사본 커밋을 찾지 못했습니다.`);
    else if (at > deadline)
      warns.push(
        `${round}회: 활동 기록의 push 시각(${iso(at)}Z)이 기한(${iso(deadline)}Z)보다 늦습니다.`,
      );
    else pushed++;
  }

  const unknownText = (label: string, rounds: number[]) =>
    rounds.length > 0 ? [`${label} 확인 못 함: ${roundList(rounds)}`] : [];
  const item = (
    id: string,
    label: string,
    status: CheckStatus,
    detail: string,
  ): CheckItem => ({ id, label, status, detail });

  const editedText =
    edited.length > 0
      ? [`고치거나 지운 기록이 있는 사본: ${roundList(edited)}`]
      : [];

  let copyItem: CheckItem;
  if (live.length === 0)
    copyItem = item(
      "early-seal",
      EARLY_SEAL_LABEL,
      "skip",
      "정식 회차가 아직 없습니다",
    );
  else if (fails.length > 0)
    copyItem = item(
      "early-seal",
      EARLY_SEAL_LABEL,
      "fail",
      [...fails, ...editedText].join(" / "),
    );
  else if (live.every((r) => r.void))
    copyItem = item(
      "early-seal",
      EARLY_SEAL_LABEL,
      "skip",
      "정식 회차가 모두 무효라 볼 사본이 없습니다",
    );
  else
    copyItem = item(
      "early-seal",
      EARLY_SEAL_LABEL,
      // 사본이 봉인 파일과 같은지와 제때 올랐는지 가운데 하나라도 본 회차가 없으면 이 항목을 확인한 것이 아니다
      edited.length > 0
        ? "warn"
        : copies === 0 || timed === 0
          ? "skip"
          : "pass",
      [
        ...editedText,
        `사본 ${copies}회차 · 커밋 시각 ${timed}회차 확인${scope === "focus" ? "(검증 페이지는 고른 회차만, 전체는 터미널 검사기)" : ""}`,
        ...unknownText("사본", copyUnknown),
        ...unknownText("커밋 시각", timeUnknown),
        ...unknownText("고치거나 지웠는지", pastUnknown),
      ].join(" / "),
    );

  let activityItem: CheckItem;
  if (rewrites.found.length > 0)
    activityItem = item(
      "github-activity",
      ACTIVITY_LABEL,
      "fail",
      [
        ...rewrites.found.map(
          (r) =>
            `${r.ref.replace("refs/heads/", "")}: ${r.type === "force_push" ? "강제 push" : "브랜치 삭제"} ${iso(r.at)}Z`,
        ),
        ...(rewrites.complete
          ? []
          : ["나머지 강제 push·브랜치 삭제 확인 못 함"]),
      ].join(" / "),
    );
  else if (warns.length > 0)
    activityItem = item(
      "github-activity",
      ACTIVITY_LABEL,
      "warn",
      [
        ...warns,
        "활동 기록에는 서명이 없고 늦게 기록된 사례가 있어 실패로 보지 않습니다.",
        ...(rewrites.complete ? [] : ["강제 push·브랜치 삭제 확인 못 함"]),
      ].join(" / "),
    );
  else
    activityItem = item(
      "github-activity",
      ACTIVITY_LABEL,
      // 강제 push·브랜치 삭제 기록을 다 받지 못했거나, 유효한 정식 회차가 있는데 push 시각을 하나도 보지 못했으면
      // 이 항목을 확인한 것이 아니다
      rewrites.complete && (pushed > 0 || live.every((r) => r.void))
        ? "pass"
        : "skip",
      [
        live.length === 0
          ? "정식 회차가 아직 없습니다"
          : live.every((r) => r.void)
            ? "정식 회차가 모두 무효라 볼 push 시각이 없습니다"
            : `push 시각 ${pushed}회차 확인`,
        rewrites.complete
          ? "강제 push·브랜치 삭제 없음"
          : "강제 push·브랜치 삭제 확인 못 함",
        ...unknownText("push 시각", pushUnknown),
      ].join(" / "),
    );
  return [copyItem, activityItem];
}
