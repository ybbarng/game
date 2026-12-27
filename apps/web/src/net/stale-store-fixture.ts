/** 시험 도우미: 브라우저가 통째로 꺼져, 마지막에 저장한 것까지는 남지 않은 방장 탭 */
import type { HostStore } from "./host-store";

/** 부른 때의 저장본을 붙잡는다. 그 뒤에 되살아나는 방장은 이것을 읽는다. 거기에 든 행동 수를 돌려준다 */
export function keepStore(store: HostStore): number {
  const kept = store.load();
  store.load = () => structuredClone(kept);
  const match = kept?.saved.match as
    | { resume?: { log: unknown[] } }
    | null
    | undefined;
  return match?.resume?.log.length ?? 0;
}
