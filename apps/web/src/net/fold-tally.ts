import { copula } from "@/lib/josa";

/** 접은 게임 하나.`gone`은 스스로 빠진 사람이고, 내 기기도 그 사람과 끊긴 것을 봤을 때만 있다 */
export interface FoldSeen {
  gone?: { seat: number; name: string };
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
    const who = gone.seat === 0 ? "방장" : `${gone.name}님`;
    times.set(who, (times.get(who) ?? 0) + 1);
  }
  const told = `이 게임 전에 ${folds.length}번 시작하지 못했어요.`;
  const who = [...times]
    .map(([name, count]) => `${name} ${count}번`)
    .join(", ");
  return who ? `${told} 빠진 사람은 ${copula(who)}.` : told;
}
