// @vitest-environment jsdom
import { expect, it, vi } from "vitest";

import { joinBroadcast } from "./transport";

it("한 기기의 여러 탭을 잇는 연결도 이어졌다고 먼저 알리고 메시지를 전한다", async () => {
  const old = joinBroadcast("order-test");
  const heard: string[] = [];
  old.onPeerJoin((id) => heard.push(`이어짐 ${id}`));
  old.onMessage((m, from) => heard.push(`${String(m)} ${from}`));
  // 새 탭의 메시지가 인사보다 먼저 나간다
  const fresh = joinBroadcast("order-test");
  const met: string[] = [];
  fresh.onPeerJoin((id) => met.push(id));
  fresh.send("안녕");
  try {
    await vi.waitFor(() => expect(met).toEqual([old.selfId]));
    expect(heard).toEqual([`이어짐 ${fresh.selfId}`, `안녕 ${fresh.selfId}`]);
  } finally {
    fresh.leave();
    old.leave();
  }
});
