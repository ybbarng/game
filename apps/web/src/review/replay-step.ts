import type { Replayed } from "./replay";
import { ReplayHost } from "./replay-host";
import type { AnyReplayHost, ReplayTable } from "./replay-table";

/** 그 걸음을 게임 화면에 바로 붙인다(앞 걸음의 남은 연출 없이 그 걸음 상태 그대로) */
export function showStep(
  table: Pick<ReplayTable, "kit" | "attach">,
  replayed: Replayed<unknown, unknown>,
  seat: number,
  seatNames: string[] | null,
  index: number,
): AnyReplayHost {
  const last = replayed.states.length - 1;
  const target = Math.max(0, Math.min(last, index));
  const host = new ReplayHost(table.kit, replayed, seat, target);
  table.attach(host, seatNames, replayed.events[target] ?? []);
  return host;
}

/**
 * 한 걸음 앞으로. 끝이면 null, 아니면 지금 화면에 붙은 다시 보기를 돌려준다.
 * 게임 화면은 걸음마다 연출 시간을 머물러, 앞 걸음 연출이 남았을 때 그 뒤에 줄 세우면 화면이 걸음 수보다 뒤처진다.
 * 그래서 앞 걸음은 끝난 상태로 붙이고(남은 연출 시간만 건너뜀) 새 걸음은 늘 연출로 보인다
 */
export function stepForward(
  table: Pick<ReplayTable, "kit" | "attach" | "isIdle">,
  host: AnyReplayHost,
  replayed: Replayed<unknown, unknown>,
  seatNames: string[] | null,
): AnyReplayHost | null {
  if (host.index >= host.last) return null;
  const shown = table.isIdle()
    ? host
    : showStep(table, replayed, host.seat, seatNames, host.index);
  shown.forward();
  return shown;
}
