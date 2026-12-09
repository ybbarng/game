/*
 * 화투 문제 장면이 실제 판에서 나올 수 있는지 보는 공용 판정(고스톱·민화투. 나이롱뽕은 먹는 규칙이 달라 쓰지 않는다).
 *
 * 바닥에서 카드를 먹을 때는 늘 같은 달 둘(짝 하나, 둘 가운데 하나 고르기)이나 넷(석 장 다 먹기·따닥·폭탄)을
 * 한 사람이 가져간다. 그래서
 * - 달마다 모든 자리의 먹은 패를 합치면 0·2·4장이다.
 * - 다른 사람에게 옮겨 갈 수 없는 카드(고스톱은 피가 아닌 카드, 민화투는 모든 카드)는 처음 먹은 자리에 남는다.
 *   한 달에서 둘이 먹혔으면 그런 카드는 모두 한 자리에 있고, 넷이 먹혔으면 한 자리에 모이거나 두 자리에 둘 이하씩 있다.
 *   (고스톱의 피 받기는 피만 옮긴다. 받은 피는 받은 쪽에서 센다.)
 * - 판의 마지막 차례 장면이면 남은 카드(바닥·낼 카드·뒤집을 카드)도 달마다 짝수다.
 * - 판 전체를 주면 48장을 모두 쓰고 겹친 카드가 없다.
 * 이 판정은 장면의 카드 배치만 본다. 차례 수·점수 흐름 같은 게임마다 다른 조건은 각 게임 시험이 따로 본다.
 */
import { cardOf, HWATU_DECK } from "@game/hwatu";

export interface BoardScene {
  /** 자리마다 먹은 패 */
  captured: readonly (readonly string[])[];
  /** 먹은 패 밖의 카드(바닥·손패·더미). 주면 판 전체로 보고 48장을 모두 쓰는지 본다 */
  others?: readonly string[];
  /** 피 받기처럼 다른 자리로 옮겨 갈 수 있는 카드. 없으면 아무 카드도 옮겨 가지 않는다 */
  movable?: (id: string) => boolean;
  /**
   * 장면이 판의 일부 자리 먹은 패만 보인다(점수 세기처럼 한 사람 먹은 패만). 그러면 보이지 않는 자리가
   * 남은 카드를 먹어 달마다 짝을 맞출 수 있는지 본다
   */
  partial?: boolean;
}

/** 고스톱: 피 받기로 옮겨 가는 카드는 피(쌍피 포함)뿐이다 */
export const gostopMovable = (id: string) => cardOf(id).kind === "pi";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** 한 달의 먹은 패(자리마다)가 짝이 맞는가: 합이 0·2·4장, 옮겨 갈 수 없는 카드는 한 자리나 두 자리에 둘 이하씩 */
function monthOk(
  piles: readonly (readonly string[])[],
  movable: (id: string) => boolean,
): boolean {
  const total = piles.flat().length;
  if (![0, 2, 4].includes(total)) return false;
  const fixed = piles
    .map((pile) => pile.filter((id) => !movable(id)).length)
    .filter((n) => n > 0);
  return (
    fixed.length <= 1 ||
    (total === 4 && fixed.length === 2 && fixed.every((n) => n <= 2))
  );
}

/** 보이지 않는 자리 하나가 남은 카드 가운데 몇 장을 더 먹었다고 보면 짝이 맞는가 */
function completable(
  piles: readonly (readonly string[])[],
  rest: readonly string[],
  movable: (id: string) => boolean,
): boolean {
  for (let mask = 0; mask < 1 << rest.length; mask++) {
    const extra = rest.filter((_, i) => mask & (1 << i));
    if (monthOk([...piles, extra], movable)) return true;
  }
  return false;
}

/** 실제 판에서 나올 수 없는 곳(없으면 빈 배열) */
export function boardProblems(scene: BoardScene): string[] {
  const out: string[] = [];
  const captured = scene.captured.flat();
  const all = [...captured, ...(scene.others ?? [])];
  if (new Set(all).size !== all.length) out.push("겹친 카드");
  if (scene.others && all.length !== HWATU_DECK.length)
    out.push(`판 전체 ${all.length}장`);
  const movable = scene.movable ?? (() => false);
  for (const m of MONTHS) {
    const of = (ids: readonly string[]) =>
      ids.filter((id) => cardOf(id).month === m);
    const piles = scene.captured.map(of);
    if (scene.partial) {
      const rest = HWATU_DECK.map((c) => c.id).filter(
        (id) => cardOf(id).month === m && !captured.includes(id),
      );
      if (!completable(piles, rest, movable))
        out.push(`${m}월 먹은 패를 다른 자리가 채워도 짝이 맞지 않는다`);
      continue;
    }
    const total = piles.flat().length;
    if (![0, 2, 4].includes(total)) {
      out.push(`${m}월 먹은 패 ${total}장`);
      continue;
    }
    if (!monthOk(piles, movable)) {
      const fixed = piles
        .map((pile) => pile.filter((id) => !movable(id)).length)
        .filter((n) => n > 0);
      out.push(
        `${m}월 ${total}장을 먹었는데 옮겨 갈 수 없는 카드가 ${fixed.length}자리에 ${fixed.join("·")}장`,
      );
    }
  }
  return out;
}

const isPlainPi = (id: string) => {
  const c = cardOf(id);
  return c.kind === "pi" && (c.piValue ?? 1) === 1;
};

/**
 * 고스톱 장면의 보통 피를 달마다 짝이 맞게 다시 나눈다. 자리마다 보통 피 장수와 피가 아닌 카드·쌍피는 그대로 두고,
 * 어느 달의 보통 피를 가졌는지만 바꾼다(피 받기로 옮겨 간 피는 어느 자리에 있어도 된다).
 * 점수·박은 종류별 장수로만 정해지므로 바뀌지 않는다. 바꿀 것이 적은 쪽을 고르고, 지금 가진 피는 되도록 그 자리에 남긴다.
 * 짝을 맞출 수 없으면(보통 피가 모자라거나 남음) 오류를 낸다
 */
export function pairGostopPlainPi(
  captured: readonly (readonly string[])[],
): string[][] {
  const kept = captured.map((pile) => pile.filter((id) => !isPlainPi(id)));
  const quota = captured.map((pile) => pile.filter(isPlainPi).length);
  const need = quota.reduce((a, b) => a + b, 0);
  const plainOf = (m: number) =>
    HWATU_DECK.filter((c) => c.month === m && isPlainPi(c.id)).map((c) => c.id);
  const current = new Set(captured.flat().filter(isPlainPi));
  // 달마다 고를 수 있는 보통 피 장수와 그때 바뀌는 장수
  const choices = MONTHS.map((m) => {
    const fixed = kept.map(
      (pile) =>
        pile.filter((id) => cardOf(id).month === m && !gostopMovable(id))
          .length,
    );
    const seats = fixed.filter((n) => n > 0);
    const others = kept.flat().filter((id) => cardOf(id).month === m).length;
    const plain = plainOf(m);
    const cur = plain.filter((id) => current.has(id)).length;
    // 한 자리가 그 달을 석 장 넘게 가졌으면(흔들기·폭탄으로 모은 달) 그 달 피는 되도록 빼지 않는다
    const bunched = captured.some(
      (pile) => pile.filter((id) => cardOf(id).month === m).length >= 3,
    );
    return Array.from({ length: plain.length + 1 }, (_, x) => x).flatMap(
      (x) => {
        const total = others + x;
        const ok =
          [0, 2, 4].includes(total) &&
          (seats.length <= 1 ||
            (total === 4 && seats.length === 2 && seats.every((n) => n <= 2)));
        const cost = Math.abs(x - cur) + (bunched && x < cur ? 100 : 0);
        return ok ? [{ x, cost }] : [];
      },
    );
  });
  // 달마다 장수를 골라 합이 `need`가 되는 가장 싼 조합(동적 계획)
  let best = new Map<number, { cost: number; xs: number[] }>([
    [0, { cost: 0, xs: [] }],
  ]);
  for (const opts of choices) {
    const next = new Map<number, { cost: number; xs: number[] }>();
    for (const [sum, v] of best)
      for (const o of opts) {
        const s = sum + o.x;
        if (s > need) continue;
        const c = v.cost + o.cost;
        const old = next.get(s);
        if (!old || c < old.cost) next.set(s, { cost: c, xs: [...v.xs, o.x] });
      }
    best = next;
  }
  const pick = best.get(need);
  if (!pick)
    throw new Error(
      `보통 피를 달마다 짝이 맞게 나눌 수 없다: ${JSON.stringify(captured)}`,
    );
  // 고른 보통 피: 지금 가진 것을 먼저
  const chosen = MONTHS.flatMap((m, i) => {
    const plain = plainOf(m);
    const order = [
      ...plain.filter((id) => current.has(id)),
      ...plain.filter((id) => !current.has(id)),
    ];
    return order.slice(0, pick.xs[i] ?? 0);
  });
  const out = kept.map((pile) => [...pile]);
  const left = [...quota];
  const rest: string[] = [];
  // 지금 가진 자리에 남긴다
  for (const id of chosen) {
    const seat = captured.findIndex((pile) => pile.includes(id));
    if (seat >= 0 && (left[seat] ?? 0) > 0) {
      out[seat]?.push(id);
      left[seat] = (left[seat] ?? 0) - 1;
    } else rest.push(id);
  }
  // 나머지는 그 달 카드를 가진 자리부터 채운다
  for (const id of rest) {
    const m = cardOf(id).month;
    const holders = out
      .map((pile, seat) => ({
        seat,
        has: pile.some((x) => cardOf(x).month === m),
      }))
      .sort((a, b) => Number(b.has) - Number(a.has));
    const seat = holders.find((h) => (left[h.seat] ?? 0) > 0)?.seat;
    if (seat === undefined) throw new Error("보통 피 자리가 모자란다");
    out[seat]?.push(id);
    left[seat] = (left[seat] ?? 0) - 1;
  }
  return out;
}

/**
 * 한 자리가 가진 달 수: 한 번 먹으면 한 달만 가져오고, 먹을 기회는 제 차례마다 낸 카드·뒤집은 카드 두 번이다.
 * 그래서 옮겨 갈 수 없는 카드(`movable` 밖)의 달 수는 그 자리가 먹을 기회 수(`chances[seat]`)를 넘지 못한다.
 * 피 받기처럼 옮겨 온 카드의 달은 세지 않는다
 */
export function monthCountProblems(
  captured: readonly (readonly string[])[],
  chances: readonly number[],
  movable: (id: string) => boolean = () => false,
): string[] {
  return captured.flatMap((pile, seat) => {
    const months = new Set(
      pile.filter((id) => !movable(id)).map((id) => cardOf(id).month),
    ).size;
    const limit = chances[seat] ?? 0;
    return months > limit
      ? [`${seat}번 자리가 먹을 기회 ${limit}번에 ${months}달`]
      : [];
  });
}

/**
 * 판 흐름(카드가 판 밖에서 더해지지 않는 게임): 처음 깐 바닥 장수에, 지난 차례마다 낸 카드·뒤집은 카드(`played`장)가
 * 바닥에 놓이거나 먹은 패로 간다. 그래서 바닥 장수 + 먹은 패 장수 = 처음 바닥 장수 + `played`
 */
export function flowProblems(scene: {
  floor: number;
  captured: number;
  firstFloor: number;
  played: number;
}): string[] {
  const want = scene.firstFloor + scene.played;
  return scene.floor + scene.captured === want
    ? []
    : [
        `바닥 ${scene.floor}장 + 먹은 패 ${scene.captured}장 ≠ 처음 바닥 ${scene.firstFloor}장 + 낸·뒤집은 카드 ${scene.played}장`,
      ];
}

/** 판의 마지막 차례 장면: 남은 카드(바닥·낼 카드·뒤집을 카드)가 달마다 짝수인가 */
export function lastTurnProblems(left: readonly string[]): string[] {
  return MONTHS.flatMap((m) => {
    const n = left.filter((id) => cardOf(id).month === m).length;
    return n % 2 === 0 ? [] : [`마지막 차례에 남은 ${m}월 ${n}장`];
  });
}
