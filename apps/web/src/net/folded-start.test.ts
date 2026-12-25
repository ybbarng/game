import { expect, it } from "vitest";

import { foldedText, type Missing, noticeOf } from "./folded-start";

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

const lost = { seat: 1, name: "민준", token: "a", why: "lost" } as const;
const late = { seat: 2, name: "지우", token: "b", why: "late" } as const;
const left = { seat: 3, name: "서연", token: "c", why: "left" } as const;
const others = { seat: 2, name: "지우", token: "b" };

it.each([
  [[lost], "민준이 돌아오지 않아 게임을 시작하지 못했어요."],
  [[late], "지우가 아직 준비되지 않아 게임을 시작하지 못했어요."],
  [
    [lost, { ...others, why: "lost" }],
    "친구가 모두 돌아오지 않아 게임을 시작하지 못했어요.",
  ],
  [
    [late, { ...lost, why: "late" }],
    "친구가 모두 아직 준비되지 않아 게임을 시작하지 못했어요.",
  ],
  [
    [left, { ...others, why: "left" }],
    "친구가 모두 나가 게임을 시작하지 못했어요.",
  ],
  [
    [
      { ...lost, why: "kicked" },
      { ...others, why: "kicked" },
    ],
    "친구를 모두 내보내 게임을 시작하지 못했어요.",
  ],
  [[lost, late, left], "함께할 친구가 없어 게임을 시작하지 못했어요."],
] as [Missing["friends"], string][])("빠진 친구 %j: %s", (friends, text) => {
  expect(foldedText(noticeOf(friends))).toBe(text);
});

it("다른 화면이 보낸 모르는 까닭은 보이지 않는다", () => {
  expect(foldedText({ why: "toString" as never, name: null })).toBeNull();
});
