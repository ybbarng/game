import { emptyWinners, type RoundRecord } from "@game/stardraw-core";

import { drawOrder } from "./results";

/** 시험용 1회 관측 기록: drand 서명에서 뽑힌 순서와 번호를 그대로 싣는다 */
export function observed(): RoundRecord {
  const base = {
    v: 1,
    round: 1,
    void: false,
    drandRound: 1,
    drandSignature: new Uint8Array(48).fill(7),
    winners: emptyWinners(),
  } as unknown as RoundRecord;
  const order = drawOrder(base);
  return {
    ...base,
    numbers: order.slice(0, 6).sort((a, b) => a - b),
    bonus: order[6] as number,
  };
}
