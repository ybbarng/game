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
 * 게임 화면(마이티·하트)은 받은 걸음을 줄 세워 사건마다 머물며 차례로 보인다(프렌드 선언 3초 등).
 * 앞 걸음을 다 보이기 전에 또 누르면 화면이 걸음 수보다 뒤처져, 걸음 수·상황판은 카드 내기인데
 * 판 가운데 글은 「프렌드를 정하는 중…」으로 남는다. 그래서 화면이 쉬고 있을 때만 그 걸음 사건을 연출로 흘려보내고,
 * 아직 보이는 중이면 다음 걸음을 바로 붙인다
 */
export function stepForward(
  table: Pick<ReplayTable, "kit" | "attach" | "isIdle">,
  host: AnyReplayHost,
  replayed: Replayed<unknown, unknown>,
  seatNames: string[] | null,
): AnyReplayHost | null {
  if (host.index >= host.last) return null;
  if (table.isIdle()) {
    host.forward();
    return host;
  }
  return showStep(table, replayed, host.seat, seatNames, host.index + 1);
}
