// @vitest-environment node
/** 진행을 만들기 전에 온 멘탈 포커 메시지를 모아 두는 양 */
import { expect, it } from "vitest";

import { HELD_FAIR, HELD_FAIR_CHARS, HeldFairs } from "./held-fair";
import type { FairMessage } from "./protocol";

const chain = (index: number, value = "ab"): FairMessage => ({
  t: "fp",
  k: "chain",
  deal: 1,
  round: 0,
  stage: "shuffle",
  index,
  deck: [value],
});

/** [보낸 사람, 방장이 다시 보냈나, 차례] */
const listed = (held: HeldFairs) =>
  held
    .take()
    .map(({ from, relayed, message }) => [
      from,
      relayed,
      (message as { index: number }).index,
    ]);

it("받은 차례대로 꺼내고 비운다", () => {
  const held = new HeldFairs();
  held.add({ message: chain(0), from: 2, relayed: false });
  held.add({ message: chain(1), from: 1, relayed: true });
  expect(listed(held)).toEqual([
    [2, false, 0],
    [1, true, 1],
  ]);
  expect(listed(held)).toEqual([]);
});

it("한 사람이 직접 보낸 수가 넘치면 그 사람의 새 메시지만 받지 않고, 비우면 다시 받는다", () => {
  const held = new HeldFairs();
  for (let i = 0; i < HELD_FAIR + 2; i++)
    held.add({ message: chain(i), from: 1, relayed: false });
  held.add({ message: chain(0), from: 2, relayed: false });
  held.add({ message: chain(0), from: 1, relayed: true });
  const items = listed(held);
  expect(items.slice(-3)).toEqual([
    [1, false, HELD_FAIR - 1],
    [2, false, 0],
    [1, true, 0],
  ]);
  held.add({ message: chain(7), from: 1, relayed: false });
  expect(listed(held)).toEqual([[1, false, 7]]);
});

it("한 사람이 직접 보낸 글자 수가 넘치면 그 사람의 새 메시지를 받지 않는다", () => {
  const held = new HeldFairs();
  const value = "a".repeat(HELD_FAIR_CHARS / 2);
  for (const from of [1, 1, 2])
    held.add({ message: chain(from, value), from, relayed: false });
  expect(listed(held)).toEqual([
    [1, false, 1],
    [2, false, 2],
  ]);
});

it("방장이 다시 보낸 것은 정한 수까지 받고, 비우면 다시 받는다", () => {
  const held = new HeldFairs(2);
  for (const i of [0, 1, 2])
    held.add({ message: chain(i), from: 1, relayed: true });
  expect(listed(held)).toEqual([
    [1, true, 0],
    [1, true, 1],
  ]);
  held.add({ message: chain(3), from: 1, relayed: true });
  expect(listed(held)).toEqual([[1, true, 3]]);
});
