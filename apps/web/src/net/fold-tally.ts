import { subj } from "@/lib/josa";

import type { StartFacts } from "./start-facts";

/** 접은 게임 하나. `gone`은 스스로 빠진 사람이고, 내 기기도 그 사람과 끊긴 것을 봤을 때만 있다. `me`는 나다 */
export interface FoldSeen {
  gone?: { name: string } | { me: true };
}

/** 접은 게임이 시작할 때부터 내 기기가 본 것 */
export interface FoldWitness {
  seats: StartFacts["seats"];
  mySeat: number;
  /** 시작할 때 이어져 있다가 끊긴 자리 */
  dropped: ReadonlySet<number>;
  /** 모두와 끊긴 적이 있다. 내 인터넷이 끊긴 것일 수 있어 누가 빠졌는지 모른다 */
  cutOff: boolean;
}

const HOST_NAME = "방장";

/** 방장이 `seat`의 사람이 스스로 빠졌다고 알린 게임을 어떻게 셀지. 새로고침한 방장은 0이고, 누군지 모르면 null */
export function foldSeen(
  seat: number | null,
  { seats, mySeat, dropped, cutOff }: FoldWitness,
): FoldSeen {
  if (seat === null) return {};
  if (seat === mySeat) return dropped.has(0) ? { gone: { me: true } } : {};
  if (!dropped.has(seat)) return {};
  // 방장은 스스로 새로고침했다고 알린 것이라, 모두와 끊겼어도 방장이다.
  if (seat === 0) return { gone: { name: HOST_NAME } };
  const people = seats.filter((s) => s.kind !== "bot");
  const name = people.find((s) => s.seat === seat)?.name;
  const same = [HOST_NAME, ...people.map((s) => s.name)].filter(
    (other) => other === name,
  );
  return cutOff || !name || same.length > 1 ? {} : { gone: { name } };
}

/** 한 번은 흔해서 두 번부터 보인다 */
const SHOWN_FROM = 2;

/** 이 게임 전에 시작하지 못하고 접은 횟수와 빠진 사람. 보일 만큼 되풀이되지 않았으면 null */
export function foldTally(folds: readonly FoldSeen[]): string | null {
  if (folds.length < SHOWN_FROM) return null;
  const times = new Map<string, number>();
  for (const { gone } of folds) {
    if (!gone) continue;
    // 나갔다 다른 자리에 다시 앉을 수 있어 자리가 아니라 이름으로 센다.
    const who = "me" in gone ? "내가" : subj(gone.name);
    times.set(who, (times.get(who) ?? 0) + 1);
  }
  const told = `이 게임 전에 ${folds.length}번 시작하지 못했어요.`;
  const who = [...times].map(([name, count]) => `${name} ${count}번`);
  return who.length > 0 ? `${told} ${who.join(", ")} 빠졌어요.` : told;
}
