// @vitest-environment node
/**
 * 화투 암호화방(고스톱·나이롱뽕): 둘째 판에서 새로고침한 참가자에게 방장이 첫 판의 섞은 덱을 빼고 보내면 방장을 짚는다. 턴
 * 게임은 net/omitted-chains.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import { UNNOTICED_MS } from "@/net/missed-fair";
import { omitsRelayedChains } from "@/net/unopened-round-fixture";

import { ofFirstRound, openTable, TABLES } from "./two-round-fixture";

const OMITTED = {
  ok: false,
  reason: "방장 기기가 1판의 카드를 다시 보내 주지 않았어요.",
};

async function verdictWithout(
  table: (typeof TABLES)[number],
  people: number,
  shuffler: number,
) {
  const room = await openTable(table, people);
  await room.play(() => room.viewOf(room.host)?.roundNumber === 2);
  // 끊기기 바로 앞에 보낸 것은 보낸 참가자가 스스로 다시 보내므로, 섞은 뒤 시간이 지나야 방장만 채워 줄 수 있다
  room.clock.advance(UNNOTICED_MS);
  omitsRelayedChains(room.host as never, shuffler, ofFirstRound);
  await room.reload();
  return room.verdict();
}

describe.each(TABLES)("$name 암호화방", (table) => {
  it.each([
    ["참가자가", 1],
    ["방장이", 0],
  ])(
    "새로고침한 참가자에게 첫 판의 %s 섞은 덱을 빼고 보내면 짚는다",
    async (_name, shuffler) => {
      expect(await verdictWithout(table, 1, shuffler)).toEqual([OMITTED]);
    },
  );
});

it("고스톱 암호화방: 첫 판에서 다른 참가자가 섞은 덱을 빼고 보내면 그 사람이 아니라 방장을 짚는다", async () => {
  const [gostop] = TABLES as [(typeof TABLES)[number]];
  expect(await verdictWithout(gostop, 2, 2)).toEqual([OMITTED]);
});
