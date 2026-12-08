import {
  DONE,
  HOME,
  type Piece,
  POINT_COUNT,
  type Position,
  sideCount,
  sideOf,
  type ThrowValue,
  throwOdds,
  travel,
  type YutRules,
} from "@game/yut-engine";

/*
 * 컴퓨터 평가(docs/37 3절). 곱셈·덧셈·비교만 쓴다: 온라인 판 끝 검증에서 참가자 기기가 컴퓨터 수를
 * 다시 계산하므로 기기마다 같은 값이 나와야 한다.
 */

type RuleKey = Pick<YutRules, "landOnHome" | "flatPercent" | "backDo">;

/** 말 자리: 점과 지나온 길(빽도는 지나온 길로 되돌아가므로 같은 점이라도 값이 다르다). 지나온 길이 없으면 빈 길 */
type Spot = Pick<Piece, "point"> & { trail?: readonly number[] };

/** 자리(점 + 지나온 길)마다 나기까지 남은 평균 던지기 수 */
type Table = Map<string, number>;

const spotKey = (point: number, trail: readonly number[]) =>
  `${point}|${trail.join(",")}`;

const tables = new Map<string, Table>();

/**
 * 말 하나만 혼자 움직인다고 보고, 나기까지 남은 평균 던지기 수를 자리마다 구한다(가치 반복, 정해진 횟수).
 * 자리는 점과 지나온 길이다. 판에 없는 말과 지나온 길이 없는 점마다의 말에서 결과를 되풀이해 닿는 자리를 모두 센다.
 * 모서리·방에 정확히 멈춰야 지름길을 타는 것, 빽도가 지나온 길로 되돌아가는 것까지 확률로 들어간다
 */
function expectedThrows(rules: RuleKey): Table {
  const odds = throwOdds(rules);
  const spots: Position[] = [{ point: HOME, trail: [] }];
  for (let point = 0; point < POINT_COUNT; point++)
    spots.push({ point, trail: [] });
  const index = new Map(spots.map((s, i) => [spotKey(s.point, s.trail), i]));
  // 결과마다 다음 자리 번호. -1 남, 제자리면 자기 번호
  const next: number[][] = [];
  for (let i = 0; i < spots.length; i++) {
    const from = spots[i] as Position;
    next.push(
      odds.map(({ value }) => {
        const moved = travel(from, value, rules.landOnHome);
        // 쓸 수 없는 결과(처음에서 빽도)는 제자리
        if (!moved) return i;
        if (moved.finished) return -1;
        const k = spotKey(moved.to.point, moved.to.trail);
        let at = index.get(k);
        if (at === undefined) {
          at = spots.length;
          spots.push(moved.to);
          index.set(k, at);
        }
        return at;
      }),
    );
  }
  let values = new Array<number>(spots.length).fill(0);
  for (let round = 0; round < 120; round++) {
    const fresh = next.map((outs) => {
      let e = 1;
      for (let j = 0; j < outs.length; j++) {
        const to = outs[j] as number;
        e += (odds[j]?.p ?? 0) * (to < 0 ? 0 : (values[to] as number));
      }
      return e;
    });
    values = fresh;
  }
  const table: Table = new Map();
  for (const [k, i] of index) table.set(k, values[i] as number);
  return table;
}

function tableFor(rules: RuleKey): Table {
  const key = `${rules.landOnHome}|${rules.flatPercent}|${rules.backDo}`;
  let table = tables.get(key);
  if (!table) {
    table = expectedThrows(rules);
    tables.set(key, table);
  }
  return table;
}

/** 말 하나가 나기까지 남은 평균 던지기 수. 지나온 길이 표에 없으면 같은 점의 지나온 길 없는 자리로 본다 */
export function pieceDistance(piece: Spot, rules: RuleKey): number {
  if (piece.point === DONE) return 0;
  const table = tableFor(rules);
  return (
    table.get(spotKey(piece.point, piece.trail ?? [])) ??
    table.get(spotKey(piece.point, [])) ??
    (table.get(spotKey(HOME, [])) as number)
  );
}

/** 말 하나가 처음보다 얼마나 나아갔나(처음 0, 났으면 처음 값). 단위는 던지기 수 */
export function pieceProgress(piece: Spot, rules: RuleKey): number {
  return pieceDistance({ point: HOME }, rules) - pieceDistance(piece, rules);
}

/** 이 편 말들의 나아간 정도 합 */
export function sideProgress(
  pieces: readonly Piece[],
  side: number,
  rules: RuleKey,
): number {
  let sum = 0;
  for (const p of pieces) if (p.side === side) sum += pieceProgress(p, rules);
  return sum;
}

/**
 * 공격 편이 다음 한 번 던져 그 점에 정확히 닿을 확률(잡을 확률). 닿게 하는 결과마다 한 번만 센다.
 * 판 위 말과 아직 나가지 않은 말(앞으로 나가는 결과만)을 모두 본다
 */
export function hitChance(
  pieces: readonly Piece[],
  attacker: number,
  target: number,
  rules: YutRules,
): number {
  if (target < 0) return 0;
  const odds = throwOdds(rules);
  let chance = 0;
  for (const { value, p } of odds) {
    if (reaches(pieces, attacker, target, value, rules)) chance += p;
  }
  return chance;
}

function reaches(
  pieces: readonly Piece[],
  attacker: number,
  target: number,
  value: ThrowValue,
  rules: YutRules,
): boolean {
  const seen = new Set<number>();
  for (const p of pieces) {
    if (p.side !== attacker || p.point === DONE || seen.has(p.point)) continue;
    seen.add(p.point);
    const moved = travel(p, value, rules.landOnHome);
    if (moved && !moved.finished && moved.to.point === target) return true;
  }
  return false;
}

/** 판 위 이 편 말 묶음(점 → 말 수와 묶음의 자리). 업힌 말은 지나온 길도 같다 */
function groupsOf(
  pieces: readonly Piece[],
  side: number,
): Map<number, { count: number; spot: Piece }> {
  const groups = new Map<number, { count: number; spot: Piece }>();
  for (const p of pieces) {
    if (p.side !== side || p.point < 0) continue;
    const group = groups.get(p.point);
    if (group) group.count += 1;
    else groups.set(p.point, { count: 1, spot: p });
  }
  return groups;
}

/** 바로 다음에 던지는 편이 잡을 기회의 무게 */
const NEXT_WEIGHT = 0.8;
/** 그다음에야 던지는 편이 잡을 기회의 무게(그사이 상대가 피하거나 먼저 잡을 수 있다) */
const LATER_WEIGHT = 0.3;

/**
 * 이 편에서 본 판의 값. 내 나아간 정도 − 가장 앞선 상대의 나아간 정도 − 잡힐 위험 + 잡을 기회.
 * 위험과 기회는 다음에 던질 편(`turn`의 편)이 누구냐에 따라 무게가 다르다. 이긴 판은 아주 크게, 진 판은 아주 작게
 */
export function evaluate(
  state: { pieces: readonly Piece[]; rules: YutRules; turn: number },
  side: number,
): number {
  const { pieces, rules } = state;
  const nextSide = sideOf(rules, state.turn);
  const weightFor = (attacker: number) =>
    attacker === nextSide ? NEXT_WEIGHT : LATER_WEIGHT;
  const sides = sideCount(rules);
  const mineAll = pieces.filter((p) => p.side === side);
  if (mineAll.every((p) => p.point === DONE)) return 1e6;
  let best = Number.NEGATIVE_INFINITY;
  for (let s = 0; s < sides; s++) {
    if (s === side) continue;
    const theirs = pieces.filter((p) => p.side === s);
    if (theirs.every((p) => p.point === DONE)) return -1e6;
    const progress = sideProgress(pieces, s, rules);
    if (progress > best) best = progress;
  }
  let value = sideProgress(pieces, side, rules) - best;
  for (let s = 0; s < sides; s++) {
    if (s === side) continue;
    for (const [point, { count, spot }] of groupsOf(pieces, side)) {
      const risk = hitChance(pieces, s, point, rules);
      if (risk > 0)
        value -= weightFor(s) * risk * count * pieceProgress(spot, rules);
    }
    for (const [point, { count, spot }] of groupsOf(pieces, s)) {
      const chance = hitChance(pieces, side, point, rules);
      if (chance > 0)
        value += weightFor(side) * chance * count * pieceProgress(spot, rules);
    }
  }
  return value;
}
