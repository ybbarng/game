/*
 * 검증을 기다리는 기록. 온라인 참가자의 판·게임 기록은 게임 끝 검증(방장이 공개한 기록을 이 기기가 다시 계산해 내가 본
 * 화면과 맞춰 보기)이 끝난 뒤에 내 기록에 넣는다. 통과하면 검증이 다시 계산한 기록을 넣고(내가 끊긴 사이에 끝나 화면으로
 * 보지 못한 판과 게임도), 실패하면(이 게임은 무효) 버린다.
 * 첫 결과로 정한다. 도중에 끝난 게임이 통과한 뒤에 실패로 바뀌면, 이미 넣은 끝난 판은 내 기록에 남는다.
 * 방장과 이어지지 않아 기록을 받지 못한 동안은 방장이 돌아올 수 있어 버리지 않고 기다린다(`settleOwnAudit`).
 * 기다리는 동안은 이 탭(sessionStorage)에만 둔다: 새로고침해도 이어 가고, 검증 전에 창을 닫으면 확인하지 못한 기록도
 * 함께 사라져 다음에 열 때 남지 않는다.
 * 방장과 혼자 하기는 기다리지 않는다(이 기기가 엔진이라 따로 검증하지 않는다, `StatsTarget.hold`).
 */

import {
  addGame,
  addRound,
  type GameRecord,
  type RoundRecord,
} from "./records";

/** 검증이 다시 계산한 판·게임 기록(`checkedStats`). 내 기록에는 이것을 넣는다 */
export interface CheckedStats {
  rounds: RoundRecord[];
  games: GameRecord[];
}

/** 한 대국(내 기록 키)의 기다리는 기록과, 결과가 나왔으면 그 결과 */
export interface HeldStats {
  rounds: RoundRecord[];
  games: GameRecord[];
  /** 검증 결과. 나온 뒤에 화면으로 보는 판·게임은 담지 않는다(통과했으면 다시 계산한 기록을 이미 넣었다) */
  verdict?: "ok" | "invalid";
}

type Shelf = Record<string, HeldStats>;

const KEY = "mighty-stats-pending";
/** 이 탭에서 기억할 대국 수(한 판 더를 여러 번 해도 넘치지 않게) */
const KEEP = 20;

/** sessionStorage를 쓸 수 없을 때(사생활 보호 창 등) 이 페이지 안에서만 기억한다 */
let memory: Shelf = {};

function load(): Shelf {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Shelf) : {};
  } catch {
    return memory;
  }
}

function save(shelf: Shelf): void {
  const keys = Object.keys(shelf);
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP)))
    delete shelf[old];
  memory = shelf;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(shelf));
  } catch {
    // 남기지 못해도 이 페이지 안에서는 기억한다.
  }
}

function entry(shelf: Shelf, key: string): HeldStats {
  const found = shelf[key];
  if (found) return found;
  const fresh: HeldStats = { rounds: [], games: [] };
  shelf[key] = fresh;
  return fresh;
}

/**
 * 내 기록에 넣을 값: 검증이 다시 계산한 값(`again`, 끝난 차례대로)에, 화면으로 보고 담아 둔 것(`held`)이 있으면 그 끝난 때와
 * 같이 한 사람을 쓴다. 보지 못한 것의 끝난 때는 알 수 없어, 그 뒤에 본 것의 때로 두어 차례를 지킨다. 뒤에 본 것도 없으면
 * 확인한 때다
 */
function settled<R extends RoundRecord | GameRecord>(
  again: readonly R[],
  held: readonly R[],
): R[] {
  let seenLater: number | null = null;
  return again
    .toReversed()
    .map((record) => {
      const seen = held.find((r) => r.id === record.id);
      if (!seen) return { ...record, at: seenLater ?? record.at };
      seenLater = seen.at;
      const { with: _, ...rest } = record;
      const people = seen.with ? { with: seen.with } : {};
      return { ...rest, at: seen.at, ...people } as R;
    })
    .toReversed();
}

/** 검증 결과가 나올 때까지 판 기록을 담아 둔다 */
export function holdRound(key: string, record: RoundRecord): void {
  hold(key, "rounds", record);
}

/** 검증 결과가 나올 때까지 게임 기록을 담아 둔다 */
export function holdGame(key: string, record: GameRecord): void {
  hold(key, "games", record);
}

function hold<K extends "rounds" | "games">(
  key: string,
  kind: K,
  record: HeldStats[K][number],
): void {
  const shelf = load();
  const held = entry(shelf, key);
  if (held.verdict || held[kind].some((r) => r.id === record.id)) return;
  held[kind].push(record);
  save(shelf);
}

/**
 * 게임 끝 검증 결과로 이 대국의 기록을 정한다. 통과했으면 검증이 다시 계산한 기록(`checked`)을 내 기록에 넣고, 실패했으면
 * (null) 담아 둔 것을 버린다. 결과는 그 대국에 남긴다. 처음 나온 결과만 쓴다
 */
export function settleStats(key: string, checked: CheckedStats | null): void {
  const shelf = load();
  const held = entry(shelf, key);
  if (held.verdict !== undefined) return;
  held.verdict = checked ? "ok" : "invalid";
  if (checked) {
    for (const r of settled(checked.rounds, held.rounds)) addRound(r);
    for (const g of settled(checked.games, held.games)) addGame(g);
  }
  held.rounds = [];
  held.games = [];
  save(shelf);
}

/** 그 대국의 기다리는 기록(시험·화면에서 본다) */
export function heldStats(key: string): HeldStats | undefined {
  return load()[key];
}
