/** 새로고침한 방장이 앞서 본 화면으로 돌아온 한 번. 저장이 뒤처진 방장에게는 그 화면 뒤의 것이 없을 수 있다 */
export interface HostReturn {
  /** 그대로 남은 화면 수 */
  readonly kept: number;
  /** 그때까지 받은 화면 수 */
  readonly seen: number;
}

/**
 * 보낸 행동이 기록 속 내 행동과 차례대로 같은가. 돌아온 방장에게 없을 수 있는 것(`mayLack`, 보낸 차례)은 기록에 없어도 된다
 */
export function sentInLog(
  sent: readonly string[],
  logged: readonly string[],
  mayLack: (index: number) => boolean,
): boolean {
  /** 여기까지 보낸 것이 기록의 몇 개와 맞는지. 없어도 되는 것이 있으면 여럿이다 */
  let ends = new Set([0]);
  for (const [i, action] of sent.entries()) {
    const next = new Set<number>();
    for (const at of ends) {
      if (logged[at] === action) next.add(at + 1);
      if (mayLack(i)) next.add(at);
    }
    ends = next;
  }
  return ends.has(logged.length);
}

/**
 * 받은 화면을 다시 돌린 화면에서 차례대로 찾아, 찾지 못한 첫 화면의 자리를 돌려준다(다 찾으면 null). 돌아온 방장의 화면은
 * 그대로 남은 화면부터 다시 이어진다
 */
export function firstUnmatched(
  seen: readonly string[],
  replayed: readonly string[],
  returns: readonly HostReturn[] = [],
): number | null {
  const places: number[] = [];
  let cursor = 0;
  for (const [i, view] of seen.entries()) {
    const back = returns.findLast((r) => r.seen === i);
    if (back) cursor = places[back.kept - 1] ?? 0;
    const at = replayed.indexOf(view, cursor);
    if (at >= 0) cursor = at;
    else if (!returns.some((r) => r.kept <= i && i < r.seen)) return i;
    places.push(cursor);
  }
  return null;
}
