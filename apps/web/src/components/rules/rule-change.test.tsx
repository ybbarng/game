// @vitest-environment jsdom
import { ManualClock } from "@game/fair-play/clock";
import {
  encodeRuleString,
  presetRules,
  type RuleSet,
} from "@game/mighty-engine";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CHANGE_SHOWN_MS } from "../lobby-change";
import { mightyRoom } from "../mighty-room";
import { LobbyRuleList } from "../RoomScreen";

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

/** 밝혀 둔 것(규칙 이름 줄은 「이름」, 이름과 목록 한 덩이는 「전체」) */
const lit = () =>
  [...document.querySelectorAll("[data-rule-changed]")].map((e) => {
    if (e.matches("[data-rule-list]")) return "전체";
    return e.tagName === "P" ? "이름" : e.querySelector("dt")?.textContent;
  });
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

  it("이름이 그대로면 여럿을 고쳐도 바뀐 줄을 짚는다", () => {
    const room = lobby({ ...STANDARD, minGoal: 14 });
    room.change({
      ...STANDARD,
      minGoal: 15,
      jokerInFirstTrick: true,
      highGoal: true,
      leaderKirudaInFirstTrick: true,
    });
    expect(lit()).toEqual([
      "최소 공약",
      "25까지 부르기",
      "첫 턴에 조커 내기",
      "첫 턴 선(주공)도 기루다 내기",
    ]);
  });

  it("값은 그대로인데 쓰이지 않게 되어 빠진 줄을, 기본값으로 되돌렸다고 하지 않는다", () => {
    const gyeonggi = presetRules("gyeonggi5");
    const room = lobby(gyeonggi);
    room.change({ ...gyeonggi, friend: false });
    expect(spoken()).toBe(
      "방장이 규칙을 직접 정한 5마로 바꿨어요. 프렌드 제도: 끔. 목록에서 빠진 규칙: 프렌드가 득점하면 바로 공개, 노프렌드 승리 2배.",
    );
  });

  it("인원에 따라 이름만 달라진 옵션은 바뀐 것으로 치지 않는다", () => {
    const declared = { ...STANDARD, doubleForDeclaredRunOnly: true };
    const room = lobby(declared);
    room.change({ ...declared, playerCount: 2 });
    expect(spoken()).toBe("방장이 규칙을 직접 정한 2마로 바꿨어요.");
    expect(lit()).toEqual(["이름"]);
  });

  it("줄이 빠지기만 하면 규칙 이름 줄을 밝히고, 무엇이 빠졌는지 읽어 준다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...STANDARD, minGoal: 14 });
    expect(lit()).toEqual(["이름"]);
    expect(spoken()).toBe(
      "방장이 규칙을 바꿨어요. 목록에서 빠진 규칙: 마지막 턴에 조커 내기.",
    );
  });

  it("바뀐 줄의 이름과 값을 읽어 준다", () => {
    const room = lobby({ ...JOKER, minGoal: 14 });
    room.change({ ...JOKER, minGoal: 15 });
    expect(spoken()).toBe("방장이 규칙을 바꿨어요. 최소 공약: 15.");
  });

  it("다른 이름의 규칙으로 바꾸면 이름과 목록을 한 덩이로 밝히고, 이름과 다른 규칙 수만 읽어 준다", () => {
    const room = lobby(STANDARD);
    room.change(presetRules("sinchon5"));
    expect(lit()).toEqual(["전체"]);
    const { length } = document.querySelectorAll("dt");
    expect(spoken()).toBe(
      `방장이 규칙을 신촌 5마로 바꿨어요. 표준 5마와 다른 규칙은 ${length}개예요.`,
    );
    room.change(STANDARD);
    expect(lit()).toEqual(["전체"]);
    expect(spoken()).toBe("방장이 규칙을 표준 5마로 바꿨어요.");
  });

  it("기본 규칙에서 세 가지까지만 고치면 이름이 바뀌어도 바뀐 줄을 짚는다", () => {
    const sinchon = presetRules("sinchon5");
    const room = lobby(sinchon);
    const three = {
      ...sinchon,
      minGoal: 15,
      jokerInFirstTrick: true,
      passAgain: !sinchon.passAgain,
    };
    room.change(three);
    expect(lit()).toHaveLength(4);
    expect(lit()).toEqual(
      expect.arrayContaining([
        "이름",
        "최소 공약",
        "첫 턴에 조커 내기",
        "포기한 사람도 다시 부를 수 있어요",
      ]),
    );
    expect(spoken()).toMatch(
      /^방장이 규칙을 직접 정한 5마로 바꿨어요\. 최소 공약: 15\. /,
    );
    room.change(sinchon);
    room.change({ ...three, leaderKirudaInFirstTrick: true });
    expect(lit()).toEqual(["전체"]);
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
