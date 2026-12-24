// @vitest-environment jsdom
import type { Goal } from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useSettings } from "@/game/settings";
import { setSlangTerms } from "@/game/terms";

import { GoalText } from "./GoalText";

const EIGHT: Goal = { kiruda: "H", score: 8 };
const THIRTEEN: Goal = { kiruda: "H", score: 13 };

// 은어는 기본으로 켜 있다
beforeEach(() => {
  useSettings.setState(useSettings.getInitialState());
  setSlangTerms(false);
});
afterEach(cleanup);

/** 단추 안에 두었을 때 화면 읽기 도구가 읽는 이름 */
const heard = (props: Parameters<typeof GoalText>[0]) => {
  render(
    <button type="button">
      <GoalText {...props} />
    </button>,
  );
  return screen.getByRole("button").textContent;
};

describe("홀로 놓이는 공약", () => {
  it("둘이 하는 판은 「8턴」으로 들려주고, 「턴」은 화면에 보이지 않는다", () => {
    expect(heard({ goal: EIGHT, playerCount: 2 })).toBe("♥\u00a08턴");
    expect(screen.getByText("턴").className).toBe("sr-only");
  });

  it("셋 이상이 하는 판은 전처럼 붙여 쓰고 턴을 붙이지 않는다", () => {
    expect(heard({ goal: THIRTEEN, playerCount: 5 })).toBe("♥13");
  });

  it("은어는 턴 뒤에 붙고, 빼라고 하면 빠진다", () => {
    setSlangTerms(true);
    expect(heard({ goal: EIGHT, playerCount: 2 })).toBe("♥\u00a08턴 (덜트)");
    cleanup();
    expect(heard({ goal: EIGHT, playerCount: 2, slang: false })).toBe(
      "♥\u00a08턴",
    );
  });

  it("좁은 자리는 은어를 빼고 무늬 이름을 첫 글자로 줄인다", () => {
    useSettings.setState({ suitStyle: "name", slangTerms: true });
    expect(heard({ goal: EIGHT, playerCount: 2, short: true })).toBe(
      "하\u00a08턴",
    );
  });
});
