import type { Snapshot } from "./host";

/**
 * 이미 받은 화면이 그대로 한 번 더 왔는가. 방장이 새로고침하거나 끊겼다 이어지면 지금 화면을 다시 보낸다. 새로 보일 것이
 * 없는데 줄에 세우면, 앞사람의 걸음을 보이는 동안 내 차례인데도 누른 것이 버려지거나 손패가 잠긴다
 */
export function isRepeatedScene<View, Event>(
  snapshot: Snapshot<View, Event>,
  shown: { queue: readonly Snapshot<View, Event>[]; view: View | null },
): boolean {
  if (snapshot.events.length > 0) return false;
  const last = shown.queue.at(-1)?.view ?? shown.view;
  return JSON.stringify(snapshot.view) === JSON.stringify(last);
}
