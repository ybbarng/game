// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play/clock";
import {
  encodeRuleString,
  presetRules,
  type RuleSet,
} from "@game/mighty-engine";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { mightyRoom } from "../mighty-room";
import { LobbyRuleList } from "../RoomScreen";
import { CHANGE_SHOWN_MS } from "./rule-change";

afterEach(cleanup);

const STANDARD = presetRules("standard5");
const JOKER = { ...STANDARD, jokerInLastTrick: true };

/** 참가자(또는 방장)의 대기실 규칙 목록. `change`로 방장이 규칙을 바꾼다 */
function lobby(first: RuleSet, tellChanges = true) {
  const clock = new ManualClock();
  const list = (rules: RuleSet) => (
    <LobbyRuleList
      game={mightyRoom}
      lobby={{ ruleCode: encodeRuleString(rules) }}
      tellChanges={tellChanges}
      clock={clock}
    />
  );
  const { rerender } = render(list(first));
  return {
    change: (rules: RuleSet) => rerender(list(rules)),
    wait: (ms: number) => act(() => clock.advance(ms)),
  };
}

/** 밝혀 둔 줄(규칙 이름 줄은 「이름」) */
const lit = () =>
  [...document.querySelectorAll("[data-rule-changed]")].map((e) =>
    e.tagName === "P" ? "이름" : e.querySelector("dt")?.textContent,
  );
const spoken = () => screen.getByRole("status").textContent;

describe("대기실: 방장이 규칙을 바꾸면", () => {
  it("값이 바뀐 줄만 밝히고 3초 뒤에 끈다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...JOKER, minGoal: 15 });
    expect(lit()).toEqual(["최소 공약"]);
    room.wait(CHANGE_SHOWN_MS - 1);
    expect(lit()).toEqual(["최소 공약"]);
    room.wait(1);
    expect(lit()).toEqual([]);
  });

  it("줄이 사라지기만 하면 규칙 이름 줄을 밝히고, 무엇을 되돌렸는지 읽어 준다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...STANDARD, minGoal: 14 });
    expect(lit()).toEqual(["이름"]);
    expect(spoken()).toBe(
      "방장이 규칙을 바꿨어요. 기본으로 되돌린 규칙: 마지막 턴에 조커 내기.",
    );
  });

  it("바뀐 줄의 이름과 값을 읽어 준다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...JOKER, minGoal: 15 });
    expect(spoken()).toBe("방장이 규칙을 바꿨어요. 최소 공약: 15.");
  });

  it("밝혀 둔 동안 또 바꾸면 그때부터 3초를 다시 센다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...JOKER, minGoal: 15 });
    room.wait(CHANGE_SHOWN_MS - 1);
    room.change({ ...JOKER, minGoal: 16 });
    room.wait(CHANGE_SHOWN_MS - 1);
    expect(lit()).toEqual(["최소 공약"]);
  });

  it("처음 들어왔을 때와 규칙이 그대로인 대기실 소식에는 알리지 않는다", () => {
    const room = lobby(JOKER);
    room.change({ ...JOKER });
    expect([lit(), spoken()]).toEqual([[], ""]);
  });

  it("방장 자신의 화면에는 알리지 않는다", () => {
    const room = lobby(STANDARD, false);
    room.change(JOKER);
    expect(lit()).toEqual([]);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
