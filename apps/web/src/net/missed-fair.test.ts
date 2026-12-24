// @vitest-environment node
/** 다른 참가자가 받지 못했을 수 있는 메시지를 무엇을 얼마나 남겼다가 다시 보내나 */
import { ManualClock } from "@game/fair-play";
import { expect, it } from "vitest";

import {
  CLOSING_FAIR,
  MISSED_FAIR,
  MissedFair,
  UNNOTICED_MS,
} from "./missed-fair";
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
const deck: FairMessage = {
  t: "fp",
  k: "chain",
  deal: 2,
  round: 0,
  stage: "shuffle",
  index: 1,
  deck: ["1f7ac3", "88d02e"],
};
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

it("섞기 증명은 지금 판 것만 남긴다", () => {
  const { missed } = setup();
  missed.sent(proof(1), [2]);
  missed.sent(opens(3), [2]);
  missed.sent(proof(2), [2]);
  missed.unlinked(3);
  expect(missed.take(2)).toEqual([opens(3), proof(2)]);
  expect(missed.take(3)).toEqual([opens(3), proof(2)]);
});

it("탭에는 막 보낸 것 몇 개를 남기고, 섞은 덱과 섞기 증명은 남기지 않는다", () => {
  const { missed } = setup();
  for (let slot = 0; slot <= CLOSING_FAIR; slot++)
    missed.sent(opens(slot), LINKED);
  missed.sent(deck, LINKED);
  missed.sent(proof(2), LINKED);
  expect(missed.toKeep()).toEqual(
    Array.from({ length: CLOSING_FAIR }, (_, i) => opens(i + 1)),
  );
});

it("탭에 남긴 것을 이어받으면 모든 자리에 다시 보내고, 또 새로고침해도 남아 있다", () => {
  const { missed } = setup();
  missed.restore([opens(3)], [1, 2]);
  expect([missed.take(1), missed.take(2)]).toEqual([[opens(3)], [opens(3)]]);
  expect(missed.toKeep()).toEqual([opens(3)]);
});

it("새 게임에는 앞 게임 것을 하나도 가져가지 않는다", () => {
  const { missed } = setup();
  missed.sent(opens(3), [2]);
  missed.clear();
  missed.unlinked(2);
  expect(missed.take(2)).toEqual([]);
  expect(missed.toKeep()).toEqual([]);
});
