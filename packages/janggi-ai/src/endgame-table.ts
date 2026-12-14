import type { Board, Cell, Kind, Move } from "@game/janggi-engine";
import * as engine from "@game/janggi-engine";

import {
  A,
  attacked,
  C,
  E,
  ELEPHANT_FROM,
  generate,
  HORSE_FROM,
  K,
  moveFrom,
  moveTo,
  N,
  P,
  PALACE_FROM,
  PAWN_FROM,
  R,
  RAYS,
} from "./fast-board";

const { CELLS, WIDTH } = engine;

/*
 * 장기 끝내기 승패표(docs/60 2-4절 「남은 기물로 외통할 수 있나」). 초(공격 쪽, 판 아래)에 궁과 공격 기물 몇,
 * 한(막는 쪽)에 궁과 사 0~2개가 남은 판에서, 놓일 수 있는 모든 판마다 「초가 몇 수 만에 외통하나」를 채운다.
 * 체스 끝내기 표(`@game/chess-ai` tablebase.ts)와 같은 거꾸로 넓히기다: 외통된 판에서 시작해 한 수씩 거꾸로 넓힌다.
 * - 초 차례 판: 한 차례 판 가운데 n수 만에 외통되는 판으로 갈 수 있으면 n+1(가장 짧은 것)
 * - 한 차례 판: 모든 수(쉬기 포함)가 초가 이기는 판으로 가면, 그 가운데 가장 긴 것 + 1
 * - 외통된 판은 0수. 값은 수 + 1로 둔다(0은 「초가 외통으로 이기지 못한다」 또는 놓일 수 없는 판).
 * 「수」는 엔진이 200수 한도를 세는 단위(두 편의 수를 모두, 쉬기 포함, `played.length`)와 같다.
 *
 * 규칙(엔진 match.ts `afterTurn`·`step`과 같게):
 * - 쉬기: 장군을 받지 않았을 때 쉴 수 있다. 막는 쪽(한)의 쉬기만 표의 수에 넣는다. 초의 쉬기는 넣지 않는다
 *   (두 편이 잇달아 쉬면 점수로 끝나는데, 이는 바로 앞 수에 달려 판만 보는 표에 넣을 수 없다. 초가 쉬지 않으면 생기지 않는다).
 * - 빅장: 기본 규칙(`score`)은 두 궁이 마주 보게 되는 수를 둘 수 있고 그 판은 점수로 끝난다(외통이 먼저다:
 *   마주 보게 되며 외통이면 외통). 「빅장 금지」(`forbidden`)는 그런 수를 둘 수 없다. 두 규칙마다 표를 따로 만든다.
 * - 같은 판 세 번·200수는 지나온 수에 달려 표 밖(쓰는 쪽)에서 다룬다(docs/60 2-4절).
 * - 기물이 잡혀 조합이 바뀌는 수는 바뀐 조합의 표를 먼저 만들어 값을 가져온다. 초가 공격 기물을 모두 잃으면 이기지 못한다.
 * - 초 궁은 초 궁성에, 한 궁·사는 한 궁성에만 있어 한은 초 궁에 장군을 부를 수 없다.
 *   초 졸은 뒤로 가지 못하므로 처음 자리(7번 가로줄) 아래에는 없다고 본다.
 *
 * 판 번호: 차례(초 0, 한 1) 다음에 자리 칸을 차례로 붙인다. 칸 차례는 초 궁, 한 궁, 한 사들, 공격 기물들.
 * 궁·사 자리는 궁성 아홉 점 안의 번호(0~8), 다른 기물은 판 칸 번호(0~89). 같은 종류 기물 둘은 칸 번호가
 * 작은 것이 앞에 오는 판만 쓴다(뒤집힌 차례의 번호는 놓일 수 없는 판).
 */

/** 공격 쪽(초) 기물: 차·포·마·상·졸·사 */
export type AttackKind = "R" | "C" | "N" | "E" | "P" | "A";

/** 빅장 규칙: 점수로(기본) 또는 금지(엔진 `Bikjang`과 같은 값) */
export type TableRule = "score" | "forbidden";

/** 기물 조합: 초의 공격 기물(궁 빼고)과 한의 사 수 */
export interface EndgameMaterial {
  attack: readonly AttackKind[];
  guards: 0 | 1 | 2;
}

export interface EndgameTable {
  material: EndgameMaterial;
  rule: TableRule;
  /** 판 번호마다 외통까지 수 + 1. 0이면 초가 외통으로 이기지 못하거나 놓일 수 없는 판 */
  value: Uint8Array;
}

/** 공격 기물을 늘 같은 차례로 적는다(같은 조합은 같은 열쇠) */
const ATTACK_ORDER: readonly AttackKind[] = ["R", "C", "N", "E", "P", "A"];

export function normalizeMaterial(m: EndgameMaterial): EndgameMaterial {
  const attack = [...m.attack].sort(
    (a, b) => ATTACK_ORDER.indexOf(a) - ATTACK_ORDER.indexOf(b),
  );
  return { attack, guards: m.guards };
}

/** 조합 이름(열쇠): 「R+A/2」 = 초 차·사, 한 사 둘 */
export const materialKey = (m: EndgameMaterial) =>
  `${normalizeMaterial(m).attack.join("+")}/${m.guards}`;

/* ───────────────────────── 칸 표 ───────────────────────── */

const fx = (i: number) => i % WIDTH;
const fy = (i: number) => Math.floor(i / WIDTH);

/** 궁성 아홉 점(한 0, 초 1)의 칸 번호 */
const PALACE_CELLS: readonly Int8Array[] = [0, 1].map((p) => {
  const ys = p === 0 ? [0, 1, 2] : [7, 8, 9];
  const out: number[] = [];
  for (const y of ys) for (let x = 3; x <= 5; x++) out.push(y * WIDTH + x);
  return Int8Array.from(out);
});
/** 칸 → 그 궁성 안 번호(궁성 밖은 -1). [0] 한 궁성, [1] 초 궁성 */
const PALACE_INDEX: readonly Int8Array[] = PALACE_CELLS.map((cells) => {
  const out = new Int8Array(CELLS).fill(-1);
  cells.forEach((cell, i) => {
    out[cell] = i;
  });
  return out;
});
const H_PALACE = 0;
const C_PALACE = 1;

/** 기물 부호(fast-board와 같다): 초는 종류, 한은 8 + 종류 */
const ATTACK_CODE: Record<AttackKind, number> = { R, C, N, E, P, A };
const CK = K;
const HK = 8 | K;
const HA = 8 | A;

/* ───────────────────────── 조합 하나의 판 배치 ───────────────────────── */

/** 칸(자리) 하나의 범위: 0 판 전체 90칸, 1 한 궁성, 2 초 궁성 */
const SPAN_CELL = 0;
const SPAN_H = 1;
const SPAN_C = 2;

interface Layout {
  material: EndgameMaterial;
  /** 칸 수: 초 궁, 한 궁, 한 사 g개, 공격 기물 */
  slots: number;
  /** 칸마다 기물 부호 */
  code: Int8Array;
  /** 칸마다 범위 */
  span: Int8Array;
  /** 칸마다 같은 종류 묶음의 첫 칸(묶음 안은 칸 번호가 커지는 차례) */
  group: Int8Array;
  /** 칸마다 번호 자릿값 */
  radix: Float64Array;
  /** 차례 하나의 판 수 */
  half: number;
  size: number;
}

function layoutOf(m: EndgameMaterial): Layout {
  const material = normalizeMaterial(m);
  const codes: number[] = [CK, HK];
  const spans: number[] = [SPAN_C, SPAN_H];
  for (let g = 0; g < material.guards; g++) {
    codes.push(HA);
    spans.push(SPAN_H);
  }
  for (const k of material.attack) {
    codes.push(ATTACK_CODE[k]);
    spans.push(k === "A" ? SPAN_C : SPAN_CELL);
  }
  const slots = codes.length;
  const group = new Int8Array(slots);
  for (let s = 0; s < slots; s++)
    group[s] =
      s >= 2 && codes[s] === codes[s - 1] ? (group[s - 1] as number) : s;
  const radix = new Float64Array(slots);
  let half = 1;
  for (let s = slots - 1; s >= 0; s--) {
    radix[s] = half;
    half *= spans[s] === SPAN_CELL ? CELLS : 9;
  }
  return {
    material,
    slots,
    code: Int8Array.from(codes),
    span: Int8Array.from(spans),
    group,
    radix,
    half,
    size: half * 2,
  };
}

const localOf = (span: number, cell: number) =>
  span === SPAN_CELL
    ? cell
    : (PALACE_INDEX[span === SPAN_H ? H_PALACE : C_PALACE] as Int8Array)[cell];
const cellOfLocal = (span: number, local: number) =>
  span === SPAN_CELL
    ? local
    : ((PALACE_CELLS[span === SPAN_H ? H_PALACE : C_PALACE] as Int8Array)[
        local
      ] as number);

/** 판 번호(같은 종류 묶음은 칸 번호 차례로 맞춘다). stm 0 초 차례, 1 한 차례 */
function encode(L: Layout, stm: number, sq: Int8Array): number {
  // 같은 종류는 둘까지라(사 둘·같은 공격 기물 둘) 묶음의 둘째 칸에서 두 칸을 작은 것부터 센다
  let index = stm * L.half;
  for (let s = 0; s < L.slots; s++) {
    const span = L.span[s] as number;
    const cell = sq[s] as number;
    if (s + 1 < L.slots && L.group[s + 1] === s) {
      const next = sq[s + 1] as number;
      const lo = Math.min(cell, next);
      const hi = Math.max(cell, next);
      index +=
        (localOf(span, lo) as number) * (L.radix[s] as number) +
        (localOf(span, hi) as number) * (L.radix[s + 1] as number);
      s++;
      continue;
    }
    index += (localOf(span, cell) as number) * (L.radix[s] as number);
  }
  return index;
}

/** 판 번호를 칸 자리로(차례를 돌려준다). 묶음 차례가 어긋나거나 칸이 겹치면 -1 */
function decode(L: Layout, index: number, sq: Int8Array): number {
  const stm = index >= L.half ? 1 : 0;
  let rest = index - stm * L.half;
  for (let s = 0; s < L.slots; s++) {
    const r = L.radix[s] as number;
    const local = Math.floor(rest / r);
    rest -= local * r;
    sq[s] = cellOfLocal(L.span[s] as number, local);
  }
  for (let s = 0; s < L.slots; s++) {
    const cell = sq[s] as number;
    if (L.group[s] !== s && (sq[s - 1] as number) >= cell) return -1;
    for (let t = 0; t < s; t++) if (sq[t] === cell) return -1;
    if (L.code[s] === P && fy(cell) > 6) return -1;
  }
  return stm;
}

/* ───────────────────────── 판 그리기와 규칙 ───────────────────────── */

/** 두 궁이 같은 세로줄에서 사이에 기물 없이 마주 보나(빅장) */
function facing(b: Int8Array, ck: number, hk: number): boolean {
  if (fx(ck) !== fx(hk)) return false;
  for (let at = hk + WIDTH; at < ck; at += WIDTH) if (b[at] !== 0) return false;
  return true;
}

/** 칸 자리대로 판을 그린다(`slotAt`에 칸 → 자리 번호) */
function draw(L: Layout, sq: Int8Array, b: Int8Array, slotAt: Int8Array) {
  b.fill(0);
  slotAt.fill(-1);
  for (let s = 0; s < L.slots; s++) {
    b[sq[s] as number] = L.code[s] as number;
    slotAt[sq[s] as number] = s;
  }
}

/** 기물 하나(부호 `code`, 자리 `from`)가 `to`로 갈 수 있나. `to`가 빈칸일 때만 쓴다(잡지 않는 수) */
function reaches(
  b: Int8Array,
  code: number,
  from: number,
  to: number,
): boolean {
  const kind = code & 7;
  if (kind === R) {
    for (const ray of RAYS[from] as number[][])
      for (const t of ray) {
        if (t === to) return true;
        if (b[t] !== 0) break;
      }
    return false;
  }
  if (kind === C) {
    for (const ray of RAYS[from] as number[][]) {
      let i = 0;
      while (i < ray.length && b[ray[i] as number] === 0) {
        if (ray[i] === to) break;
        i++;
      }
      if (i >= ray.length || ray[i] === to) continue;
      if (((b[ray[i] as number] as number) & 7) === C) continue;
      for (i++; i < ray.length; i++) {
        const t = ray[i] as number;
        if (t === to) return true;
        if (b[t] !== 0) break;
      }
    }
    return false;
  }
  // 마·상·궁·사·졸은 거꾸로 표에서 고른 자리라 멱만 보면 된다(부르는 쪽이 본다)
  return true;
}

/* ───────────────────────── 표 만들기 ───────────────────────── */

const tables = new Map<string, EndgameTable>();
const tableKey = (m: EndgameMaterial, rule: TableRule) =>
  `${materialKey(m)}|${rule}`;

/** 만들어 둔 표(같은 조합·규칙은 한 번만 만든다). 바뀐 조합의 표도 필요하면 먼저 만든다 */
export function endgameTable(
  m: EndgameMaterial,
  rule: TableRule,
): EndgameTable {
  const k = tableKey(m, rule);
  const cached = tables.get(k);
  if (cached) return cached;
  const built: EndgameTable = {
    material: normalizeMaterial(m),
    rule,
    value: solve(layoutOf(m), rule),
  };
  tables.set(k, built);
  return built;
}

/** 만들어 둔 표를 넣어 둔다(브라우저가 일꾼(Worker)에서 만든 표를 받을 때) */
export function setEndgameTable(table: EndgameTable): void {
  tables.set(tableKey(table.material, table.rule), table);
}

/** 이 조합·규칙의 표를 이미 만들었나 */
export const hasEndgameTable = (m: EndgameMaterial, rule: TableRule) =>
  tables.has(tableKey(m, rule));

/** 만들어 둔 표 모두(일꾼이 만든 표를 바뀐 조합의 표까지 함께 넘길 때) */
export const builtEndgameTables = (): EndgameTable[] => [...tables.values()];

/** 만들어 둔 표를 모두 버린다(bench가 메모리를 돌려받을 때) */
export const clearEndgameTables = () => tables.clear();

/** 표의 판 수(놓일 수 없는 판 포함) */
export const tableSize = (m: EndgameMaterial) => layoutOf(m).size;

/** 공격 기물 하나를 뺀 조합(한이 잡았을 때) */
const withoutAttack = (m: EndgameMaterial, i: number): EndgameMaterial => ({
  attack: m.attack.filter((_, j) => j !== i),
  guards: m.guards,
});

/** 한 사 하나를 뺀 조합(초가 잡았을 때) */
const withoutGuard = (m: EndgameMaterial): EndgameMaterial => ({
  attack: m.attack,
  guards: (m.guards - 1) as 0 | 1,
});

/** 공격 기물이 사뿐이면 한 궁성에 닿지 못해 외통을 부를 수 없다 */
const canMate = (m: EndgameMaterial) => m.attack.some((k) => k !== "A");

/** 늘어나는 Int32 목록 */
class Int32List {
  data = new Int32Array(1024);
  length = 0;
  push(v: number) {
    if (this.length === this.data.length) {
      const next = new Int32Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = v;
  }
}

/** 수 목록 버퍼(한 판에서 한 편 수는 이보다 적다) */
const MOVE_BUF = 256;

function solve(L: Layout, rule: TableRule): Uint8Array {
  // 판 수(`N`은 마 부호라 다른 이름을 쓴다)
  const total = L.size;
  const value = new Uint8Array(total);
  const m = L.material;
  if (!canMate(m)) return value;
  const forbidden = rule === "forbidden";
  const g = m.guards;
  const firstAttack = 2 + g;

  // 바뀐 조합의 표: 한이 공격 기물 i를 잡은 뒤, 초가 사를 잡은 뒤
  const lessAttack = m.attack.map((_, i) => {
    const sub = withoutAttack(m, i);
    return canMate(sub)
      ? { layout: layoutOf(sub), value: endgameTable(sub, rule).value }
      : null;
  });
  const lessGuard =
    g > 0
      ? {
          layout: layoutOf(withoutGuard(m)),
          value: endgameTable(withoutGuard(m), rule).value,
        }
      : null;

  const sq = new Int8Array(L.slots);
  const sub = new Int8Array(L.slots);
  const b = new Int8Array(CELLS);
  const slotAt = new Int8Array(CELLS);
  const moves = new Int32Array(MOVE_BUF);

  /** 한이 공격 기물(칸 s)을 잡은 뒤 초 차례 판의 값 */
  const afterHanCapture = (s: number): number => {
    const t = lessAttack[s - firstAttack];
    if (!t) return 0;
    let n = 0;
    for (let u = 0; u < L.slots; u++) if (u !== s) sub[n++] = sq[u] as number;
    return t.value[encode(t.layout, 0, sub)] as number;
  };
  /** 초가 한 사(칸 s)를 잡은 뒤 한 차례 판의 값 */
  const afterChoCapture = (s: number): number => {
    const t = lessGuard as { layout: Layout; value: Uint8Array };
    let n = 0;
    for (let u = 0; u < L.slots; u++) if (u !== s) sub[n++] = sq[u] as number;
    return t.value[encode(t.layout, 1, sub)] as number;
  };

  const left = new Uint8Array(total);
  const convMax = new Uint8Array(total);
  const done = new Uint8Array(total);
  const DEAD = 255;
  const buckets: Int32List[] = [];
  const bucket = (p: number) => {
    if (p > 253) throw new Error(`표 값이 너무 길다: ${materialKey(m)}`);
    buckets[p] ??= new Int32List();
    return buckets[p] as Int32List;
  };

  for (let i = 0; i < total; i++) {
    const stm = decode(L, i, sq);
    if (stm < 0) continue;
    draw(L, sq, b, slotAt);
    const ck = sq[0] as number;
    const hk = sq[1] as number;
    const face = facing(b, ck, hk);
    const hanChecked = attacked(b, hk, 0);
    if (stm === 0) {
      // 초 차례: 빅장이거나 한이 장군을 받고 있으면 놓일 수 없는 판
      if (face || hanChecked) continue;
      if (g === 0) continue;
      // 사를 잡는 수로 이길 수 있으면 그 값을 후보로 둔다(같은 조합 수로 더 빨리 이기면 그쪽이 먼저 정해진다)
      let best = 0;
      const n = generate(b, 0, moves, 0, true);
      for (let k = 0; k < n; k++) {
        const from = moveFrom(moves[k] as number);
        const to = moveTo(moves[k] as number);
        const victim = slotAt[to] as number;
        if (victim < 2 || victim >= firstAttack) continue; // 사만 잡는다(궁은 장군이 아니라 잡히지 않는다)
        const mover = slotAt[from] as number;
        const keep = sq[mover] as number;
        sq[mover] = to;
        const capturedAt = sq[victim] as number;
        // 빅장 금지면 마주 보게 되는 수는 둘 수 없다
        b[to] = b[from] as number;
        b[from] = 0;
        const illegal = forbidden && facing(b, sq[0] as number, hk);
        b[from] = b[to] as number;
        b[to] = L.code[victim] as number;
        let v = 0;
        if (!illegal) v = afterChoCapture(victim);
        sq[mover] = keep;
        sq[victim] = capturedAt;
        if (v > 0 && (best === 0 || v < best)) best = v;
      }
      if (best > 0) bucket(best).push(i); // 값 best는 다음 판 수 + 1 = 이 판의 수
      continue;
    }
    // 한 차례
    if (face) {
      // 두 궁이 마주 보는 한 차례 배치. 빅장 금지면 어느 편도 이렇게 둘 수 없어 생기지 않는다.
      // 점수 규칙이면 초가 방금 두어 빅장이 된 배치다. 엔진은 외통을 빅장보다 먼저 보므로, 한이 외통이면
      // 외통으로 끝난 배치(0수)로 남기고, 아니면 이미 점수로 끝난 배치라 뺀다
      if (forbidden || !hanChecked) continue;
    }
    let count = 0;
    let worst = 0;
    let dead = false;
    let legal = 0;
    const n = generate(b, 1, moves, 0, false);
    for (let k = 0; k < n && !dead; k++) {
      const from = moveFrom(moves[k] as number);
      const to = moveTo(moves[k] as number);
      const mover = slotAt[from] as number;
      const victim = slotAt[to] as number;
      const nk = mover === 1 ? to : hk;
      const movedCode = b[from] as number;
      const victimCode = b[to] as number;
      b[to] = movedCode;
      b[from] = 0;
      const ok = !attacked(b, nk, 0);
      const faces = ok && facing(b, ck, nk);
      b[from] = movedCode;
      b[to] = victimCode;
      if (!ok) continue;
      if (faces && forbidden) continue;
      legal++;
      if (face) continue; // 외통인지만 본다
      if (faces) {
        dead = true; // 빅장: 점수로 끝나 외통하지 못한다
        break;
      }
      if (victim >= 0) {
        const keep = sq[mover] as number;
        sq[mover] = to;
        const v = afterHanCapture(victim);
        sq[mover] = keep;
        if (v === 0) dead = true;
        else if (v > worst) worst = v;
        continue;
      }
      count++;
    }
    if (face) {
      if (legal === 0) {
        value[i] = 1;
        bucket(0).push(i);
      }
      continue;
    }
    if (dead) {
      left[i] = DEAD;
      continue;
    }
    if (legal === 0 && hanChecked) {
      value[i] = 1; // 외통: 0수
      bucket(0).push(i);
      continue;
    }
    if (!hanChecked) count++; // 쉬기
    convMax[i] = worst;
    if (count === 0) {
      value[i] = worst + 1;
      bucket(worst).push(i);
      continue;
    }
    if (count >= DEAD) throw new Error("수가 너무 많다");
    left[i] = count;
  }

  /** 이 판(sq, 차례 stm)으로 오는 앞 판들(잡지 않고 둔 수, 한의 쉬기 포함). 앞 판은 놓일 수 있는 판만 */
  const pred = new Int8Array(L.slots);
  const preds = (stm: number, see: (j: number) => void) => {
    draw(L, sq, b, slotAt);
    const ck = sq[0] as number;
    const hk = sq[1] as number;
    if (stm === 0) {
      // 한이 방금 두었다(또는 쉬었다)
      see(encode(L, 1, sq));
      for (let s = 1; s < firstAttack; s++) {
        const dst = sq[s] as number;
        const code = L.code[s] as number;
        for (const src of PALACE_FROM[CELLS + dst] as number[]) {
          if (b[src] !== 0) continue;
          b[src] = code;
          b[dst] = 0;
          const ok = !facing(b, ck, s === 1 ? src : hk);
          b[dst] = code;
          b[src] = 0;
          if (!ok) continue;
          pred.set(sq);
          pred[s] = src;
          see(encode(L, 1, pred));
        }
      }
      return;
    }
    // 초가 방금 두었다
    for (let s = 0; s < L.slots; s++) {
      if (s === 1 || (s >= 2 && s < firstAttack)) continue;
      const dst = sq[s] as number;
      const code = L.code[s] as number;
      const kind = code & 7;
      const visit = (src: number) => {
        b[src] = code;
        b[dst] = 0;
        let ok = reaches(b, code, src, dst);
        if (ok) ok = !(kind === P && fy(src) > 6);
        if (ok) ok = !facing(b, s === 0 ? src : ck, hk) && !attacked(b, hk, 0);
        b[dst] = code;
        b[src] = 0;
        if (!ok) return;
        pred.set(sq);
        pred[s] = src;
        see(encode(L, 0, pred));
      };
      if (kind === R || kind === C) {
        for (const ray of RAYS[dst] as number[][])
          for (const src of ray) if (b[src] === 0) visit(src);
      } else if (kind === N) {
        for (const [src, leg] of HORSE_FROM[dst] as [number, number][])
          if (b[src] === 0 && b[leg] === 0) visit(src);
      } else if (kind === E) {
        for (const [src, l1, l2] of ELEPHANT_FROM[dst] as [
          number,
          number,
          number,
        ][])
          if (b[src] === 0 && b[l1] === 0 && b[l2] === 0) visit(src);
      } else if (kind === P) {
        for (const src of PAWN_FROM[dst] as number[])
          if (b[src] === 0) visit(src);
      } else {
        for (const src of PALACE_FROM[dst] as number[])
          if (b[src] === 0) visit(src);
      }
    }
  };

  // 수가 적은 판부터 차례로 넓힌다
  for (let p = 0; p < buckets.length && p <= 253; p++) {
    const list = buckets[p];
    if (!list) continue;
    for (let n = 0; n < list.length; n++) {
      const i = list.data[n] as number;
      const stm = decode(L, i, sq);
      if (stm === 0) {
        if (done[i]) continue;
        if (value[i] !== 0 && value[i] !== p + 1) continue; // 더 빨리 이기는 값이 이미 있다
        value[i] = p + 1;
        done[i] = 1;
        // 이 판으로 오는 한 차례 판: 남은 수를 하나 줄이고, 모두 정해지면 값을 정한다
        preds(0, (j) => {
          const l = left[j] as number;
          if (l === 0 || l === DEAD) return;
          left[j] = l - 1;
          if (l === 1) {
            const q = Math.max(p, (convMax[j] as number) - 1) + 1;
            value[j] = q + 1;
            bucket(q).push(j);
          }
        });
      } else {
        // 한 차례 판(값은 이미 정해 두었다): 이 판으로 오는 초 차례 판은 p + 1수
        preds(1, (j) => {
          if (value[j] === 0) {
            value[j] = p + 2;
            bucket(p + 1).push(j);
          }
        });
      }
    }
  }
  return value;
}

/* ───────────────────────── 엔진 판과 잇기 ───────────────────────── */

/** 기물 부호(종류 부분) ↔ 종류 글자 */
const KIND_LETTER = ["", "K", "A", "R", "C", "N", "E", "P"] as const;
const CODE_OF_KIND: Record<Kind, number> = { K, A, R, C, N, E, P };

/** 엔진 판의 조합. 표가 다루지 않는 판(한에 궁·사 밖의 기물, 초 궁이 없음 등)이면 null */
export function materialOf(board: Board): EndgameMaterial | null {
  const attack: AttackKind[] = [];
  let guards = 0;
  let ck = 0;
  let hk = 0;
  for (const cell of board) {
    if (cell === "") continue;
    const kind = cell[1] as Kind;
    if (cell[0] === "h") {
      if (kind === "K") hk++;
      else if (kind === "A") guards++;
      else return null;
    } else if (kind === "K") ck++;
    else attack.push(kind as AttackKind);
  }
  if (ck !== 1 || hk !== 1 || guards > 2 || attack.length === 0) return null;
  return normalizeMaterial({ attack, guards: guards as 0 | 1 | 2 });
}

/** 엔진 판 → 칸 자리(조합 차례). 놓일 수 없는 자리(궁성 밖 궁 등)면 null */
function slotsOf(L: Layout, board: Board): Int8Array | null {
  const sq = new Int8Array(L.slots);
  const used = new Uint8Array(L.slots);
  for (let at = 0; at < CELLS; at++) {
    const cell = board[at] ?? "";
    if (cell === "") continue;
    const code = (cell[0] === "h" ? 8 : 0) | CODE_OF_KIND[cell[1] as Kind];
    let s = 0;
    while (s < L.slots && (used[s] || L.code[s] !== code)) s++;
    if (s >= L.slots) return null;
    if ((localOf(L.span[s] as number, at) ?? -1) < 0) return null;
    used[s] = 1;
    sq[s] = at;
  }
  return sq;
}

/** 엔진 판의 표 값(외통까지 수 + 1, 0이면 이기지 못함). 표가 다루지 않는 판이면 null */
export function probeEndgame(
  board: Board,
  toMove: "c" | "h",
  rule: TableRule,
): number | null {
  const m = materialOf(board);
  if (!m) return null;
  if (!canMate(m)) return 0;
  const L = layoutOf(m);
  const sq = slotsOf(L, board);
  if (!sq) return null;
  return (
    endgameTable(m, rule).value[encode(L, toMove === "c" ? 0 : 1, sq)] ?? 0
  );
}

/** 판의 결과: 외통까지 남은 수(두 편의 수, 쉬기 포함), 이기지 못하면 null */
export function endgameDistance(
  board: Board,
  toMove: "c" | "h",
  rule: TableRule,
): number | null {
  const v = probeEndgame(board, toMove, rule);
  return v ? v - 1 : null;
}

/** 엔진 판에서 그 편이 둘 수 있는 수(빅장 규칙에 따라) */
const legalOf = (board: Board, side: "c" | "h", rule: TableRule) =>
  engine.legalMoves(board, side, rule === "forbidden");

/** 수 하나를 둔 뒤의 결과: 외통이면 0, 판이 점수로 끝나면(빅장) null, 그 밖에는 표의 남은 수 */
function afterMove(
  board: Board,
  side: "c" | "h",
  move: Move,
  rule: TableRule,
): number | null {
  const after = engine.applyMove(board, move);
  const other = side === "c" ? "h" : "c";
  if (engine.inCheck(after, other) && legalOf(after, other, rule).length === 0)
    return 0;
  if (rule === "score" && engine.kingsFacing(after)) return null;
  return endgameDistance(after, other, rule);
}

/**
 * 초가 외통하는 판에서 외통하는 길을 지키며 남은 수를 줄이는 수들과 각 수 뒤 남은 수(외통이면 0).
 * 남은 수가 늘 줄어 같은 판이 다시 나올 수 없다(같은 판 세 번이 생기지 않는다)
 */
export function winningMoves(
  board: Board,
  rule: TableRule,
): { move: Move; left: number }[] {
  const now = endgameDistance(board, "c", rule);
  if (now === null) return [];
  const out: { move: Move; left: number }[] = [];
  for (const move of legalOf(board, "c", rule)) {
    const left = afterMove(board, "c", move, rule);
    if (left !== null && left < now) out.push({ move, left });
  }
  return out;
}

/** 가장 빨리 외통하는 수들(표의 남은 수가 가장 작은 수) */
export function fastestMoves(board: Board, rule: TableRule): Move[] {
  const moves = winningMoves(board, rule);
  const best = Math.min(...moves.map((m) => m.left));
  return moves.filter((m) => m.left === best).map((m) => m.move);
}

/**
 * 한의 가장 오래 버티는 받기: 이기는 판이면 외통까지 가장 먼 수(쉬기는 null), 같으면 쉬기보다 수,
 * 그다음 칸 번호가 작은 수(늘 같은 수). 이기지 못하게 하는 수(빅장·공격 기물 잡기)가 있으면 그 수를 먼저 고른다
 */
export function longestDefense(
  board: Board,
  rule: TableRule,
): { move: Move | null; left: number | null } {
  const options: { move: Move | null; left: number | null }[] = [];
  for (const move of legalOf(board, "h", rule))
    options.push({ move, left: afterMove(board, "h", move, rule) });
  if (!engine.inCheck(board, "h"))
    options.push({ move: null, left: endgameDistance(board, "c", rule) });
  const rank = (o: { left: number | null }) =>
    o.left === null ? Number.POSITIVE_INFINITY : o.left;
  let best = options[0] ?? { move: null, left: null };
  for (const o of options) {
    const better =
      rank(o) > rank(best) ||
      (rank(o) === rank(best) &&
        best.move !== null &&
        o.move !== null &&
        (o.move.from < best.move.from ||
          (o.move.from === best.move.from && o.move.to < best.move.to))) ||
      (rank(o) === rank(best) && best.move === null && o.move !== null);
    if (better) best = o;
  }
  return best;
}

/** 시험·bench가 쓰는 안쪽 도구(판 번호를 엔진 판으로) */
export function boardOfIndex(
  m: EndgameMaterial,
  index: number,
): { board: Cell[]; toMove: "c" | "h" } | null {
  const L = layoutOf(m);
  const sq = new Int8Array(L.slots);
  const stm = decode(L, index, sq);
  if (stm < 0) return null;
  const board = new Array<Cell>(CELLS).fill("");
  for (let s = 0; s < L.slots; s++) {
    const code = L.code[s] as number;
    const side = code & 8 ? "h" : "c";
    board[sq[s] as number] = `${side}${KIND_LETTER[code & 7]}` as Cell;
  }
  return { board, toMove: stm === 0 ? "c" : "h" };
}

/** 시험이 쓰는 안쪽 도구: 엔진 판의 판 번호 */
export function indexOfBoard(
  m: EndgameMaterial,
  board: Board,
  toMove: "c" | "h",
): number {
  const L = layoutOf(m);
  const sq = slotsOf(L, board);
  if (!sq) return -1;
  return encode(L, toMove === "c" ? 0 : 1, sq);
}
