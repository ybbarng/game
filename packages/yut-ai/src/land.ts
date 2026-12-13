import {
  DONE,
  HOME,
  isBonusThrow,
  legalMoves,
  type MoveOption,
  type Piece,
  type Position,
  type ThrowValue,
  throwOdds,
  travel,
  type YutRules,
} from "@game/yut-engine";

/*
 * 한 차례 안에 설 확률(docs/60-curriculum-yut.md 중급 「잡힐 자리 피하기」).
 * 컴퓨터 평가(`evaluate`)는 이 함수를 쓰지 않는다: 배우기 문제의 정답과 해설 숫자를 실제 차례 규칙으로 세는 데 쓴다.
 *
 * 실제 차례 규칙(match.ts `step`·`settle`과 같게):
 * - 던질 것을 다 던진 뒤 결과를 모은다. 윷·모가 나오면 한 번 더 던진다. 낙은 없다고 본다.
 * - 모은 결과는 원하는 차례로, 원하는 말에 하나씩 쓴다(엔진 `legalMoves`가 주는 수만). 판에 없는 말은 하나씩 나가고,
 *   판 위 말은 업힌 말이 함께 간다. 내 말이 있는 점에 서면 업혀 지나온 길을 함께 쓴다.
 * - 상대 말을 잡으면 남은 결과를 그대로 둔 채 한 번 더 던진다(그 던지기도 윷·모면 또 던진다).
 * 던지는 편은 겨냥한 점에 서는 확률이 가장 커지게 쓴다고 본다.
 */

/** 한 차례에 이어 던지는 윷·모를 이만큼까지 센다. 그보다 길게 이어질 확률은 「실제 윷처럼」에서 1e-7보다 작다 */
export const BONUS_CAP = 8;

type RuleKey = Pick<YutRules, "flatPercent" | "backDo">;

/** 한 번 던지기 시작해 윷·모가 아닌 결과에서 멈출 때까지 모이는 결과(작은 값부터)와 그 확률 */
export interface TurnBag {
  chance: number;
  values: ThrowValue[];
}

const bagCache = new Map<string, TurnBag[]>();

/** 한 번 던지기(이어 던지는 윷·모까지)로 모일 수 있는 결과 묶음 모두. 던진 차례만 다른 것은 하나로 합친다 */
export function turnBags(rules: RuleKey): TurnBag[] {
  const cacheKey = `${rules.flatPercent}|${rules.backDo}`;
  const cached = bagCache.get(cacheKey);
  if (cached) return cached;
  const odds = throwOdds(rules);
  const merged = new Map<string, TurnBag>();
  const walk = (values: ThrowValue[], chance: number, bonus: number) => {
    for (const { value, p } of odds) {
      const next = [...values, value];
      const c = chance * p;
      if (isBonusThrow(value)) {
        if (bonus < BONUS_CAP) walk(next, c, bonus + 1);
        continue;
      }
      next.sort((a, b) => a - b);
      const k = next.join(",");
      const seen = merged.get(k);
      if (seen) seen.chance += c;
      else merged.set(k, { chance: c, values: next });
    }
  };
  walk([], 1, 0);
  const bags = [...merged.values()];
  bagCache.set(cacheKey, bags);
  return bags;
}

/**
 * 수 하나를 엔진(match.ts `step`의 "move")과 같게 둔다. 잡은 말 수를 함께 돌려준다.
 * 판에 없는 말은 하나만 나가고, 판 위 말은 업힌 말이 함께 간다
 */
export function applyMove(
  pieces: readonly Piece[],
  side: number,
  move: Pick<MoveOption, "value" | "from">,
  rules: Pick<YutRules, "landOnHome">,
): { pieces: Piece[]; captured: number } {
  const next = pieces.map((p) => ({ ...p, trail: [...p.trail] }));
  const group = next.filter((p) => p.side === side && p.point === move.from);
  const movers = move.from === HOME ? group.slice(0, 1) : group;
  const sample = movers[0];
  const moved = sample ? travel(sample, move.value, rules.landOnHome) : null;
  if (!moved) throw new Error("그 말로 그 결과를 쓸 수 없다");
  let captured = 0;
  if (!moved.finished) {
    for (const p of next) {
      if (p.point !== moved.to.point || p.point < 0) continue;
      if (p.side !== side) {
        captured += 1;
        p.point = HOME;
        p.trail = [];
      } else if (!movers.includes(p)) p.trail = [...moved.to.trail];
    }
  }
  for (const p of movers) {
    p.point = moved.to.point;
    p.trail = [...moved.to.trail];
  }
  return { pieces: next, captured };
}

const pieceKey = (p: Piece) => `${p.side}:${p.point}:${p.trail.join(".")}`;

/**
 * `side` 편이 다음 한 차례(던지기부터, 실제 차례 규칙) 안에 자기 말을 `targets` 가운데 한 점에라도 세울 확률.
 * 상대 말이 있는 점에 서면 잡는 것이다. 그래서 `targets`를 내 말들이 선 점으로 주면 「상대가 다음 차례에 내 말을 하나라도
 * 잡을 확률」이다. 던지는 편은 그 확률이 가장 커지게 결과를 쓴다고 본다. `side`의 자리는 같은 번호의 자리로 본다
 * (각자 놀이는 편 = 자리, 편 놀이는 0·1번 자리가 0·1편)
 */
export function landChance(
  state: { pieces: readonly Piece[]; rules: YutRules },
  side: number,
  targets: readonly number[],
): number {
  const aims = new Set(targets.filter((t) => t >= 0));
  if (aims.size === 0) return 0;
  // 판 위 다른 편 말이 모두 겨냥한 점에 있으면 잡는 순간이 곧 서는 순간이라 잡은 뒤 한 번 더가 셈에 끼지 않는다.
  // 그때는 말 묶음마다 따로 보는 빠른 셈과 같다(land.test.ts가 두 셈을 맞춰 본다)
  const others = state.pieces.filter((p) => p.side !== side && p.point >= 0);
  if (others.every((p) => aims.has(p.point)))
    return landChanceByGroups(state, side, targets);
  return landChanceBySearch(state, side, targets);
}

/**
 * 빠른 셈: 잡은 뒤 한 번 더가 셈에 끼지 않을 때만 맞다. 겨냥한 점에 서는 수는 어느 한 말 묶음(판에 없는 말이면 그 하나)이
 * 모은 결과 가운데 몇 개를 어떤 차례로 이어 써서 둔다. 다른 말에 쓴 결과는 그 묶음이 서는 곳을 바꾸지 못한다
 * (업혀도 움직인 말의 지나온 길을 그대로 쓰므로, 업기 전에 그 말만 움직인 것과 같다)
 */
export function landChanceByGroups(
  state: { pieces: readonly Piece[]; rules: YutRules },
  side: number,
  targets: readonly number[],
): number {
  const { rules } = state;
  const aims = new Set(targets.filter((t) => t >= 0));
  if (aims.size === 0) return 0;
  const groups = new Map<string, Position>();
  for (const p of state.pieces) {
    if (p.side !== side || p.point === DONE) continue;
    const k = p.point === HOME ? "home" : pieceKey(p);
    if (!groups.has(k)) groups.set(k, { point: p.point, trail: [...p.trail] });
  }
  const memo = new Map<string, boolean>();
  /** 이 자리에서 남은 결과(값마다 개수)를 이어 써서 겨냥한 점에 설 수 있나 */
  const lands = (at: Position, counts: number[]): boolean => {
    const k = `${at.point}:${at.trail.join(".")}#${counts.join(",")}`;
    const seen = memo.get(k);
    if (seen !== undefined) return seen;
    let ok = false;
    for (let i = 0; i < VALUES.length && !ok; i++) {
      if (!counts[i]) continue;
      const moved = travel(at, VALUES[i] as ThrowValue, rules.landOnHome);
      if (!moved || moved.finished) continue;
      if (aims.has(moved.to.point)) ok = true;
      else {
        counts[i] = (counts[i] as number) - 1;
        ok = lands(moved.to, counts);
        counts[i] = (counts[i] as number) + 1;
      }
    }
    memo.set(k, ok);
    return ok;
  };
  let chance = 0;
  for (const bag of turnBags(rules)) {
    const counts = VALUES.map((v) => bag.values.filter((x) => x === v).length);
    for (const at of groups.values())
      if (lands(at, counts)) {
        chance += bag.chance;
        break;
      }
  }
  return chance;
}

const VALUES: readonly ThrowValue[] = [-1, 1, 2, 3, 4, 5];

/** 온전한 셈: 판 전체와 모은 결과를 상태로 두고 모든 수를 둬 본다. 잡은 뒤 한 번 더는 새로 던질 묶음마다 기댓값으로 센다 */
export function landChanceBySearch(
  state: { pieces: readonly Piece[]; rules: YutRules },
  side: number,
  targets: readonly number[],
): number {
  const { rules } = state;
  const aims = new Set(targets.filter((t) => t >= 0));
  if (aims.size === 0) return 0;
  const bags = turnBags(rules);
  const memo = new Map<string, number>();

  const best = (pieces: Piece[], pending: ThrowValue[]): number => {
    const k = `${pieces.map(pieceKey).sort().join("/")}#${pending.join(",")}`;
    const seen = memo.get(k);
    if (seen !== undefined) return seen;
    let result = 0;
    const moves = legalMoves({ pieces, pending, turn: side, rules });
    for (const move of moves) {
      if (!move.finished && aims.has(move.to)) {
        result = 1;
        break;
      }
    }
    if (result < 1) {
      for (const move of moves) {
        const { pieces: after, captured } = applyMove(
          pieces,
          side,
          move,
          rules,
        );
        const rest = [...pending];
        rest.splice(rest.indexOf(move.value), 1);
        let value: number;
        if (after.every((p) => p.side !== side || p.point === DONE)) value = 0;
        else if (captured > 0) {
          value = 0;
          for (const bag of bags)
            value +=
              bag.chance *
              best(
                after,
                [...rest, ...bag.values].sort((a, b) => a - b),
              );
        } else value = best(after, rest);
        if (value > result) result = value;
        if (result >= 1) break;
      }
    }
    memo.set(k, result);
    return result;
  };

  const start = state.pieces.map((p) => ({ ...p, trail: [...p.trail] }));
  let chance = 0;
  for (const bag of bags) chance += bag.chance * best(start, bag.values);
  return chance;
}

/**
 * 내 편(`side`)이 지금 판에서 다음 상대 차례에 말을 하나라도 잡힐 확률. 상대가 여럿이면 그 가운데 가장 큰 값.
 * 상대마다 한 차례씩이라 두 사람 판에서는 바로 다음 차례다
 */
export function captureRisk(
  state: { pieces: readonly Piece[]; rules: YutRules },
  side: number,
): number {
  const mine = state.pieces
    .filter((p) => p.side === side && p.point >= 0)
    .map((p) => p.point);
  let risk = 0;
  const sides = new Set(state.pieces.map((p) => p.side));
  for (const other of sides) {
    if (other === side) continue;
    const r = landChance(state, other, mine);
    if (r > risk) risk = r;
  }
  return risk;
}
