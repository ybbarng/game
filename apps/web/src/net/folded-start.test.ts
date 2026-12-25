import { expect, it } from "vitest";

import {
  foldedText,
  type Missing,
  noticeOf,
  waitingText,
} from "./folded-start";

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

const minjun = { name: "민준", connected: false };
const jiwoo = { name: "지우", connected: false };

it.each([
  ["끊긴 한 명", [minjun], "민준이 돌아오지 않으면 내보내"],
  [
    "끊긴 것을 모르는 한 명",
    [{ ...jiwoo, connected: true }],
    "지우가 답하지 않으면 내보내",
  ],
  [
    "이름이 「나」인 한 명",
    [{ ...minjun, name: "나" }],
    "친구가 돌아오지 않으면 내보내",
  ],
  ["끊긴 둘", [minjun, jiwoo], "친구들이 돌아오지 않으면 모두 내보내"],
  [
    "한 명만 끊긴 둘",
    [minjun, { ...jiwoo, connected: true }],
    "친구들이 답하지 않으면 모두 내보내",
  ],
])("기다리는 동안 방장에게 보일 글: %s", (_who, friends, start) => {
  expect(waitingText(friends, false)).toBe(`${start}고 다시 시작할 수 있어요.`);
  expect(waitingText(friends, true)).toBe(
    `${start} 주세요. 친구가 다시 들어오면 시작할 수 있어요.`,
  );
});

it("다른 화면이 보낸 모르는 까닭은 보이지 않는다", () => {
  expect(foldedText({ why: "toString" as never, name: null })).toBeNull();
});
