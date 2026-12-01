// 다 익혔는지 확인(docs/57 3절 6, `/cube/train?set=pll&group=pll-adjacent&mode=check`).
// 고른 범위(묶음 하나나 전체)의 경우를 한 번씩 무작위 차례·무작위 윗면 돌리기로 내고, 공식을 보이지 않는다. 경우마다
// 첫 면 돌리기부터 맞출 때까지가 기준 시간(내 공식 「익숙함」과 같은 값, `algs/habit.ts` KNOWN_MS) 안이면 통과,
// 공식을 펼쳐 보거나 기준 시간을 넘기면 그 경우는 실패. 틀린 경우만 다시 하기를 준다.
// 기록은 이 기기 localStorage `cube.algcheck.v1`(겉모양 검사, 틀린 값은 버림). 경우마다 마지막 결과를 두고, 범위의 모든
// 경우가 통과면 그 범위를 「다 익힘」으로 본다. 내 공식 버릇 상태(`cube.algs.v1` habit)는 바꾸지 않는다(사람이 정하는 칸).
// 화면과 떨어진 순수 모듈이다. 시각은 부르는 쪽이 넣는다.
import { createRngFromSeed, type Seed } from "@game/cube-engine";
import { nextInt } from "@game/mighty-engine";

import { KNOWN_MS } from "../algs/habit";
import type { AlgSet } from "./types";

export const CHECK_KEY = "cube.algcheck.v1";

/** 경우 하나의 기준 시간(ms). 익숙함 기준과 같다 */
export function checkLimitMs(set: AlgSet): number {
  return KNOWN_MS[set] ?? 6000;
}

/** 경우 하나의 결과 */
export type CheckOutcome = "pass" | "slow" | "peeked";

/** 맞춘 시간과 공식을 펼쳤는지로 판정 */
export function judgeCheck(
  set: AlgSet,
  r: { ms: number; peeked: boolean },
): CheckOutcome {
  if (r.peeked) return "peeked";
  return r.ms <= checkLimitMs(set) ? "pass" : "slow";
}

/**
 * 한 번씩 무작위 차례. 같은 경우가 이어 나오지 않는다: 한 판 안에서는 한 번씩이라 저절로 그렇고, 다시 하기 판의 첫
 * 경우는 앞 판의 마지막 경우(`avoidFirst`)와 다르게 둔다(고를 것이 둘 이상일 때)
 */
export function checkDeck(
  ids: readonly string[],
  seed: Seed,
  avoidFirst?: string,
): string[] {
  const rng = createRngFromSeed(seed);
  const deck = [...ids];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [deck[i], deck[j]] = [deck[j] as string, deck[i] as string];
  }
  if (deck.length > 1 && deck[0] === avoidFirst) {
    const j = 1 + nextInt(rng, deck.length - 1);
    [deck[0], deck[j]] = [deck[j] as string, deck[0] as string];
  }
  return deck;
}

// ── 한 판 ──────────────────────────────────────────────

export interface CheckResult {
  caseId: string;
  outcome: CheckOutcome;
  /** 첫 면 돌리기부터 맞출 때까지(펼쳐 보고 그만둔 경우는 null) */
  ms: number | null;
}

/** 확인 한 판: 차례대로 경우를 내고 결과를 모은다 */
export class CheckRun {
  index = 0;
  readonly results: CheckResult[] = [];

  constructor(
    readonly set: AlgSet,
    readonly deck: readonly string[],
  ) {}

  get current(): string | undefined {
    return this.deck[this.index];
  }

  get over(): boolean {
    return this.index >= this.deck.length;
  }

  /** 지금 경우를 맞췄다 */
  solved(ms: number, peeked: boolean): CheckResult | null {
    const id = this.current;
    if (!id) return null;
    const r: CheckResult = {
      caseId: id,
      outcome: judgeCheck(this.set, { ms, peeked }),
      ms,
    };
    this.results.push(r);
    return r;
  }

  /** 지금 경우를 맞추지 않고 공식을 펼쳐 봤다(그 경우는 실패) */
  gaveUp(): CheckResult | null {
    const id = this.current;
    if (!id) return null;
    const r: CheckResult = { caseId: id, outcome: "peeked", ms: null };
    this.results.push(r);
    return r;
  }

  /** 다음 경우로. 지금 경우의 결과가 있어야 넘어간다 */
  next(): boolean {
    if (this.over || this.results.length <= this.index) return false;
    this.index++;
    return !this.over;
  }

  get failed(): string[] {
    return this.results
      .filter((r) => r.outcome !== "pass")
      .map((r) => r.caseId);
  }

  /** 틀린 경우만 다시 하는 판(앞 판 마지막 경우가 첫 경우로 이어 나오지 않게) */
  retry(seed: Seed): CheckRun | null {
    const failed = this.failed;
    if (failed.length === 0) return null;
    return new CheckRun(
      this.set,
      checkDeck(failed, seed, this.deck[this.deck.length - 1]),
    );
  }
}

// ── 기록 ──────────────────────────────────────────────

export interface CheckEntry {
  /** 마지막 확인에서 통과했나 */
  ok: boolean;
  /** 마지막 확인 시각(Date.now) */
  at: number;
  /** 통과한 시간(ms) */
  ms?: number;
}

export type CheckBook = Record<string, CheckEntry>;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/** 겉모양만 맞춘다. 칸이 틀린 경우는 버린다 */
export function sanitizeCheck(data: unknown): CheckBook {
  const out: CheckBook = {};
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return out;
  for (const [id, v] of Object.entries(data)) {
    if (typeof v !== "object" || v === null || Array.isArray(v)) continue;
    const r = v as Partial<Record<keyof CheckEntry, unknown>>;
    if (typeof r.ok !== "boolean" || !isCount(r.at)) continue;
    out[id] = isCount(r.ms)
      ? { ok: r.ok, at: Math.floor(r.at), ms: Math.round(r.ms) }
      : { ok: r.ok, at: Math.floor(r.at) };
  }
  return out;
}

export function loadCheck(
  storage: StorageLike | null = defaultStorage(),
): CheckBook {
  try {
    const text = storage?.getItem(CHECK_KEY);
    return text ? sanitizeCheck(JSON.parse(text)) : {};
  } catch {
    return {};
  }
}

/** 경우 하나의 결과를 남긴다(그 경우만 바꿔 다른 탭의 기록을 덮지 않는다) */
export function recordCheck(
  r: CheckResult,
  now: number,
  storage: StorageLike | null = defaultStorage(),
): CheckBook {
  const book = loadCheck(storage);
  const entry: CheckEntry =
    r.outcome === "pass" && r.ms !== null
      ? { ok: true, at: now, ms: r.ms }
      : { ok: false, at: now };
  const next = { ...book, [r.caseId]: entry };
  try {
    storage?.setItem(CHECK_KEY, JSON.stringify(next));
  } catch {
    // 저장소가 막혔으면 이번 기록만 잃는다
  }
  return next;
}

/** 범위의 경우 가운데 마지막 확인을 통과한 것 */
export function passedIds(book: CheckBook, ids: readonly string[]): string[] {
  return ids.filter((id) => book[id]?.ok === true);
}

/** 범위를 다 익혔나: 모든 경우의 마지막 확인이 통과 */
export function mastered(book: CheckBook, ids: readonly string[]): boolean {
  return ids.length > 0 && passedIds(book, ids).length === ids.length;
}
