import type { KitLoggedAction } from "@/game/kit";
import type { StatsMode } from "@/stats/records";

/*
 * 복기용 게임 기록: 판이 끝날 때마다 그 게임의 시작 조건과 행동 기록을 이 기기(IndexedDB)에 남긴다.
 * 엔진이 결정적이라 시작 조건과 행동 기록만 있으면 어느 순간이든 다시 만든다(review/replay.ts).
 * 멘탈 포커 판은 시드가 패를 정하지 않으므로 판마다 실제 패(`deals`)를 함께 남긴다. docs/14.
 */

export interface GameArchive {
  /** 대국 키(내 기록과 같다: 혼자 `solo:시드`, 온라인 `online:방`) */
  id: string;
  /** 게임 키트 id(mighty, hearts) */
  game: string;
  mode: StatsMode;
  /** 처음 남긴 때와 마지막으로 고친 때 */
  startedAt: number;
  updatedAt: number;
  rules: unknown;
  seed: number;
  /** 첫 판 정해진 패(튜토리얼 등). 멘탈 포커는 `deals`를 쓴다 */
  presetDeal?: unknown;
  /** 멘탈 포커: 판 번호 → 그 판 실제 패(게임마다 모양이 다르다) */
  deals?: Record<number, unknown>;
  /** 행동 기록(실제 카드) */
  log: KitLoggedAction<unknown>[];
  /** 컴퓨터가 있던 판이면 그 컴퓨터의 계획 판 번호(`GameKit.botPlan`). 2026-11-17 전 기록에는 없다 */
  botPlan?: number;
  /** 내 자리 */
  seat: number;
  /** 온라인이면 자리 이름. 혼자면 null(화면이 컴퓨터 이름을 붙인다) */
  seatNames: string[] | null;
  /** 끝난 판 수와 게임이 끝났는지(목록에 보인다) */
  rounds: number;
  over: boolean;
  /**
   * 온라인 참가자: 이 기기의 게임 끝 검증이 실패한 사유(이 게임은 무효). 복기는 증거로 남기고 목록에 「무효」를 붙인다.
   * 내 기록에는 넣지 않는다(stats/pending.ts)
   */
  invalid?: string;
  /** 온라인 참가자: 이 기기의 게임 끝 검증이 부정을 찾지는 못했지만 끝까지 확인하지도 못한 까닭 */
  unchecked?: string;
}

const DB = "mighty-review";
const STORE = "games";
/** 이보다 많으면 오래된 것부터 지운다 */
export const KEEP_GAMES = 50;

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore(STORE, { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      // 사생활 보호 창 등 IndexedDB를 쓸 수 없으면 복기만 안 된다.
      resolve(null);
    }
  });
}

function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) {
          resolve(null);
          return;
        }
        const tx = db.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
      }),
  );
}

export async function listArchives(): Promise<GameArchive[]> {
  const all = (await run("readonly", (s) => s.getAll())) as
    | GameArchive[]
    | null;
  return (all ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadArchive(id: string): Promise<GameArchive | null> {
  return ((await run("readonly", (s) => s.get(id))) as GameArchive) ?? null;
}

let writing: Promise<unknown> = Promise.resolve();

/** 읽고 고쳐 쓰는 일을 부른 차례대로 하나씩 한다. 겹치면 저장이 무효 표시를 놓치거나 지운다 */
function inTurn(work: () => Promise<void>): Promise<void> {
  const done = writing.then(work);
  writing = done.catch(() => {});
  return done;
}

/** 같은 대국이면 덮어쓴다(검증 결과 표시는 지우지 않는다). 많아지면 오래된 것부터 지운다 */
export function saveArchive(archive: GameArchive): Promise<void> {
  return inTurn(() => write(archive));
}

async function write(archive: GameArchive): Promise<void> {
  const before = await loadArchive(archive.id);
  const invalid = archive.invalid ?? before?.invalid;
  const unchecked = archive.unchecked ?? before?.unchecked;
  await run("readwrite", (s) =>
    s.put({
      ...archive,
      startedAt: before?.startedAt ?? archive.startedAt,
      ...(invalid ? { invalid } : {}),
      ...(unchecked ? { unchecked } : {}),
    }),
  );
  const all = await listArchives();
  for (const old of all.slice(KEEP_GAMES))
    await run("readwrite", (s) => s.delete(old.id));
}

/** 내보내기: 이 기기의 복기 기록 전체(JSON) */
export async function exportArchives(): Promise<string> {
  return JSON.stringify({ version: 1, games: await listArchives() });
}

/** 가져오기: 없는 게임이나 더 나중에 고친 게임만 넣는다. 넣은 수(파일이 아니면 null) */
export async function importArchives(text: string): Promise<number | null> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const games = (parsed as { version?: unknown; games?: unknown }) ?? {};
  if (games.version !== 1 || !Array.isArray(games.games)) return null;
  let count = 0;
  for (const g of games.games as GameArchive[]) {
    if (typeof g?.id !== "string" || !Array.isArray(g.log)) continue;
    const before = await loadArchive(g.id);
    if (before && before.updatedAt >= g.updatedAt) continue;
    await saveArchive(g);
    count++;
  }
  return count;
}

/**
 * 그 대국의 복기 기록에 게임 끝 검증 결과(무효, 확인하지 못함)를 표시한다. 끝까지 확인했으면(`unchecked: null`) 앞서 단
 * 확인하지 못했다는 표시를 지운다. 저장하는 중이면 기다린다(기록이 없으면 아무것도 하지 않는다)
 */
export function markArchive(
  id: string,
  mark: { invalid: string } | { unchecked: string | null },
): Promise<void> {
  return inTurn(async () => {
    const before = await loadArchive(id);
    if (!before || before.invalid) return;
    if ("unchecked" in mark && mark.unchecked === null) {
      const { unchecked, ...rest } = before;
      if (unchecked) await run("readwrite", (s) => s.put(rest));
      return;
    }
    await run("readwrite", (s) => s.put({ ...before, ...mark }));
  });
}

/** 그 대국의 무효 표시를 `isGone`인 까닭일 때만 지운다 */
export function unmarkInvalid(
  id: string,
  isGone: (invalid: string) => boolean,
): Promise<void> {
  return inTurn(async () => {
    const before = await loadArchive(id);
    if (!before?.invalid || !isGone(before.invalid)) return;
    const { invalid: _, ...rest } = before;
    await run("readwrite", (s) => s.put(rest));
  });
}

export async function deleteArchive(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
}
