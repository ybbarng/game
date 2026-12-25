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
  /** 모두와 한꺼번에 끊긴 적이 있다. 내 인터넷이 끊긴 것일 수 있어 다른 누가 빠졌는지 모른다 */
  cutOff: boolean;
}

const HOST_NAME = "방장";
/** 한 사람을 가리키지 못하는 이름. 「나」·「내」는 나로 읽히고, 「손님」은 이름을 비운 사람 모두의 이름이다 */
const NOBODY = [HOST_NAME, "손님", "나", "내"];

/** 방장이 `seat`의 사람이 스스로 빠졌다고 알린 게임을 어떻게 셀지. 새로고침한 방장은 0이고, 누군지 모르면 null */
export function foldSeen(
  seat: number | null,
  { seats, mySeat, dropped, cutOff }: FoldWitness,
): FoldSeen {
  if (seat === null) return {};
  const people = seats.filter((s) => s.kind !== "bot");
  if (seat === mySeat) {
    // 방장과만 끊겼으면 방장 쪽이 끊긴 것일 수 있다. 다른 사람과도 모두 끊겼을 때만 내가 빠진 것으로 본다.
    const others = people.filter((s) => s.seat !== mySeat);
    const mine =
      cutOff && others.length > 1 && others.every((s) => dropped.has(s.seat));
    return mine ? { gone: { me: true } } : {};
  }
  if (!dropped.has(seat)) return {};
  // 방장은 스스로 새로고침했다고 알린 것이라, 모두와 끊겼어도 방장이다.
  if (seat === 0) return { gone: { name: HOST_NAME } };
  const name = people.find((s) => s.seat === seat)?.name;
  if (cutOff || !name || NOBODY.includes(name)) return {};
  const same = people.filter((s) => s.name === name);
  return same.length > 1 ? {} : { gone: { name } };
}

/** 한 번은 흔해서 두 번부터 보인다 */
const SHOWN_FROM = 2;

/** 이 게임 전에 시작하지 못하고 접은 횟수와 빠진 사람. 보일 만큼 되풀이되지 않았으면 null */
export function foldTally(folds: readonly FoldSeen[]): string | null {
  if (folds.length < SHOWN_FROM) return null;
  // 사람마다 센다. 나갔다 다른 자리에 다시 앉을 수 있어 자리가 아니라 이름으로 가르고, 나는 null이다.
  const times = new Map<string | null, number>();
  for (const { gone } of folds) {
    if (!gone) continue;
    const who = "me" in gone ? null : gone.name;
    times.set(who, (times.get(who) ?? 0) + 1);
  }
  const told = `이 게임 전에 ${folds.length}번 시작하지 못했어요.`;
  const who = [...times].map(
    ([name, count]) => `${name === null ? "내가" : subj(name)} ${count}번`,
  );
  return who.length > 0 ? `${told} ${who.join(", ")} 빠졌어요.` : told;
}
