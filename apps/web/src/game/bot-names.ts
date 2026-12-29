/**
 * 컴퓨터 기본 이름(내 다음 차례가 1번). 원작(Option.cpp `s_sPlayerName`)은 역대 대통령 이름을 썼지만,
 * 공개하는 게임이라 같은 결의 흔한 두 글자 이름으로 바꿨다.
 */
export const DEFAULT_BOT_NAMES = [
  "민준",
  "서연",
  "지호",
  "하린",
  "도윤",
  "수아",
] as const;

/** 「컴퓨터 n」 가운데 `n`부터 아무도 쓰지 않는 이름 */
export function freeBotName(used: ReadonlySet<string>, n: number): string {
  let free = n;
  while (used.has(`컴퓨터 ${free}`)) free++;
  return `컴퓨터 ${free}`;
}

/**
 * n번째 컴퓨터의 이름(1부터). 정해 두지 않았으면 기본 이름이고, 그 이름을 다른 컴퓨터에 정해 두었거나 기본 이름이 없으면
 * 「컴퓨터 n」이다
 */
export function botName(names: readonly string[], index: number): string {
  const own = names.map((name) => name.trim());
  const used = new Set(own);
  let name = own[index - 1] ?? "";
  // 앞 컴퓨터가 「컴퓨터 n」을 쓰면 그 이름도 피한다.
  for (let i = 1; !name && i <= index; i++) {
    if (own[i - 1]) continue;
    const first = DEFAULT_BOT_NAMES[i - 1];
    const given = first && !used.has(first) ? first : freeBotName(used, i);
    used.add(given);
    if (i === index) name = given;
  }
  return name || `컴퓨터 ${index}`;
}

/**
 * 사람과 함께 앉은 방에서 컴퓨터 자리(0번은 방장)마다의 이름. 사람이나 앞자리 컴퓨터와 겹치는 컴퓨터만 「컴퓨터 n」으로
 * 바꾼다. `kept`는 이미 알려 바꾸지 않을 자리의 이름
 */
export function roomBotNames(
  names: readonly string[],
  people: ReadonlyMap<number, string>,
  seats: number,
  kept: ReadonlyMap<number, string> = new Map(),
): Map<number, string> {
  const bots = new Map<number, string>();
  for (let seat = 1; seat < seats; seat++)
    if (!people.has(seat))
      bots.set(seat, kept.get(seat) ?? botName(names, seat));
  const taken = new Set([...people.values()].map((name) => name.trim()));
  for (const seat of bots.keys()) {
    const name = kept.get(seat);
    if (name) taken.add(name);
  }
  for (const [seat, name] of bots) {
    if (kept.has(seat)) continue;
    const given = taken.has(name)
      ? freeBotName(new Set([...taken, ...bots.values()]), seat)
      : name;
    bots.set(seat, given);
    taken.add(given);
  }
  return bots;
}
