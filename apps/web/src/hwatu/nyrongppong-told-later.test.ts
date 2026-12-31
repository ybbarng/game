// @vitest-environment node
/** 화면은 모두 앞서 본 것과 같지만, 돌아온 방장이 창이 닫힌 때를 다르게 말한 게임의 끝 */
import { expect, it } from "vitest";

import { SCREENS_DIFFER } from "@/net/fair-verify";

import { closedThenBack } from "./nyrongppong-pressed-later-fixture";

interface Queue {
  enqueue(
    seat: number,
    action: { spent?: number },
    ...rest: unknown[]
  ): Promise<void>;
}

it("받은 화면이 모두 같아도 확인하지 못한 게임이다", async () => {
  const end = await closedThenBack(1000, (host) => {
    const match = host.match as unknown as Queue;
    const enqueue = match.enqueue.bind(match);
    match.enqueue = (seat, action, ...rest) => {
      // 방장이 1초에 넘긴 창은 2001ms 뒤에 닫힌다
      const closed = rest[0] === "clock" && action.spent === 2001;
      return enqueue(
        seat,
        closed ? { ...action, spent: 2301 } : action,
        ...rest,
      );
    };
  });
  expect(end).toEqual({
    spent: [1000, 2301],
    incidents: [],
    audits: [{ ok: true, unchecked: SCREENS_DIFFER }],
  });
});
