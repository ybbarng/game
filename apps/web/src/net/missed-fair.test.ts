// @vitest-environment node
/** 다른 참가자가 받지 못했을 수 있는 메시지를 무엇을 얼마나 남겼다가 다시 보내나 */
import { ManualClock } from "@game/fair-play";
import { expect, it } from "vitest";

import { MISSED_FAIR, MissedFair, UNNOTICED_MS } from "./missed-fair";
import type { FairMessage } from "./protocol";

/** `slot`번 카드를 여는 값 */
const opens = (slot: number): FairMessage => ({
  t: "fp",
  k: "keys",
  deal: 1,
  from: 1,
  reason: "play",
  keys: [[slot, "5b8e21c07d9f4a36"]],
});
/** `deal`번째 섞기의 증명 가운데 하나 */
const proof = (deal: number): FairMessage => ({
  t: "fp",
  k: "sproof",
  deal,
  from: 1,
  round: 0,
  stage: "shuffle",
  nonce: "c41d7e9058ab26f3",
});
const LINKED: number[] = [];

const setup = () => {
  const clock = new ManualClock();
  return { clock, missed: new MissedFair(clock) };
};

it("이어져 있지 않은 자리에 보낼 것만 남기고, 한 번 꺼내면 비운다", () => {
  const { missed } = setup();
  missed.sent(opens(3), [2]);
  expect(missed.take(1)).toEqual([]);
  expect(missed.take(2)).toEqual([opens(3)]);
  expect(missed.take(2)).toEqual([]);
});

it("연결이 끊기면 알아채기까지 걸리는 시간 안에 보낸 것만 받지 못한 것으로 본다", () => {
  const { clock, missed } = setup();
  missed.sent(opens(3), LINKED);
  clock.advance(UNNOTICED_MS);
  missed.sent(opens(4), LINKED);
  missed.unlinked(2);
  expect(missed.take(2)).toEqual([opens(4)]);
});

it(`한 자리에 가장 나중 것 ${MISSED_FAIR}개까지만 남긴다`, () => {
  const { missed } = setup();
  for (let slot = 0; slot <= MISSED_FAIR; slot++) missed.sent(opens(slot), [2]);
  const kept = missed.take(2);
  expect(kept).toHaveLength(MISSED_FAIR);
  expect(kept[0]).toEqual(opens(1));
});

it("앞 판의 섞기 증명도 보낸 차례대로 남긴다", () => {
  const { missed } = setup();
  missed.sent(proof(1), [2]);
  missed.sent(opens(3), [2]);
  missed.sent(proof(2), [2]);
  missed.unlinked(3);
  expect(missed.take(2)).toEqual([proof(1), opens(3), proof(2)]);
  expect(missed.take(3)).toEqual([proof(1), opens(3), proof(2)]);
});

it("새 게임에는 앞 게임 것을 하나도 가져가지 않는다", () => {
  const { missed } = setup();
  missed.sent(opens(3), [2]);
  missed.clear();
  missed.unlinked(2);
  expect(missed.take(2)).toEqual([]);
});
