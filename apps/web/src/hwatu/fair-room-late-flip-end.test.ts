// @vitest-environment node
/** 화투 암호화방: 뒤집을 카드의 열쇠가 늦게 온 게임도 끝까지 두면 검증을 통과한다 */
import { expect, it } from "vitest";

import { GOSTOP, MINHWATU, untilFlip, waitTooLong } from "./late-flip-fixture";

it.each([MINHWATU, GOSTOP])(
  "$game: 뒤집을 카드가 늦게 열려도 방장이 낸 카드 그대로 이어지고 검증을 통과한다",
  async (game) => {
    const room = await untilFlip(game, 0);
    await waitTooLong(room);
    room.late.release();
    await room.play(room.host, () => room.audits.length > 0);
    expect(room.errors).toEqual([]);
    expect(room.incidents).toEqual([]);
    expect(room.audits).toEqual([{ ok: true }]);
  },
);
