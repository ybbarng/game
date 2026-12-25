import { expect, it } from "vitest";

import { foldedText } from "./folded-start";

it.each([
  ["left", "민준", "민준이 나가 게임을 시작하지 못했어요."],
  ["left", "지우", "지우가 나가 게임을 시작하지 못했어요."],
  ["left", null, "한 명이 나가 게임을 시작하지 못했어요."],
  ["left", "나", "한 명이 나가 게임을 시작하지 못했어요."],
  ["left", "내", "한 명이 나가 게임을 시작하지 못했어요."],
  ["kicked", "민준", "민준을 내보내 게임을 시작하지 못했어요."],
  ["lost", "지우", "지우가 돌아오지 않아 게임을 시작하지 못했어요."],
  ["reloaded", null, "방장이 새로고침해 게임을 시작하지 못했어요."],
  ["halted", null, "카드를 나누다 문제를 찾아 게임을 시작하지 못했어요."],
] as const)("접은 까닭 %s, 이름 %s: %s", (why, name, text) => {
  expect(foldedText({ why, name })).toBe(text);
});

it("다른 화면이 보낸 모르는 까닭은 보이지 않는다", () => {
  expect(foldedText({ why: "toString" as never, name: null })).toBeNull();
});
