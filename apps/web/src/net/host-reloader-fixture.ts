/** 시험 도우미: 방장이 탭을 새로고침해 남긴 방으로 다시 연다 */
import type { SeededTestRandom } from "@game/fair-play";

import { closeWhenDone } from "./close-when-done";
import { HostRoom } from "./host-room";
import type { HostStore } from "./host-store";
import { reloadTab } from "./reload-tab";
import type { MemoryNetwork } from "./transport";

/** 방장이 새로고침하는 함수를 만든다. 여러 번 새로고침할 수 있게 연결 아이디와 난수가 부를 때마다 다르다 */
export function hostReloader({
  net,
  random,
  store,
  tab,
  host,
  options,
}: {
  net: MemoryNetwork;
  random: SeededTestRandom;
  store: HostStore;
  /** 처음 방장의 탭 */
  tab: Pick<ReturnType<typeof reloadTab>, "reload">;
  host: unknown;
  options(store: HostStore, random: SeededTestRandom): object;
}): () => Promise<HostRoom> {
  let now = { host: host as HostRoom, tab };
  let count = 1;
  return async () => {
    // 진행은 한 차례 뒤에 남는다
    await new Promise((resolve) => setTimeout(resolve, 0));
    // 새로고침한 탭은 방을 닫는다고 말하지 못하고 끊긴다
    net.disconnect(now.host.transport.selfId);
    now.tab.reload(now.host);
    const next = reloadTab(store);
    count++;
    const fresh = new HostRoom({
      transport: net.join(`host-${count}`),
      ...options(next.store, random.child(`reloaded-${count}`)),
      restore: store.load(),
    } as never) as unknown as HostRoom;
    closeWhenDone(fresh);
    now = { host: fresh, tab: next };
    return fresh;
  };
}
