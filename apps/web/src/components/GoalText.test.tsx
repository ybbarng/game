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

const button = (props: Parameters<typeof GoalText>[0]) =>
  render(
    <button type="button">
      <GoalText {...props} />
    </button>,
  );
/** 화면 읽기 도구가 읽는 이름이 이 글인 단추. 브라우저는 안 보이는 「턴」 앞에 빈칸을 넣어 「8 턴」으로 읽는데, 소리는 같다 */
const heard = (name: string) => screen.queryByRole("button", { name });

describe("홀로 놓이는 공약", () => {
  it("둘이 하는 판은 「8턴」으로 들려주고, 「턴」은 화면에 보이지 않는다", () => {
    button({ goal: EIGHT, playerCount: 2 });
    expect(heard("♥\u00a08턴")).not.toBeNull();
    expect(screen.getByText("턴").className).toBe("sr-only");
  });

  it("셋 이상이 하는 판은 전처럼 붙여 쓰고 턴을 붙이지 않는다", () => {
    button({ goal: THIRTEEN, playerCount: 5 });
    expect(heard("♥13")).not.toBeNull();
  });

  it("은어는 턴 뒤에 붙고, 빼라고 하면 빠진다", () => {
    setSlangTerms(true);
    button({ goal: EIGHT, playerCount: 2 });
    expect(heard("♥\u00a08턴 (덜트)")).not.toBeNull();
    cleanup();
    button({ goal: EIGHT, playerCount: 2, slang: false });
    expect(heard("♥\u00a08턴")).not.toBeNull();
  });

  it("좁은 자리는 은어를 빼고 무늬 이름을 첫 글자로 줄인다", () => {
    useSettings.setState({ suitStyle: "name", slangTerms: true });
    button({ goal: EIGHT, playerCount: 2, short: true });
    expect(heard("하\u00a08턴")).not.toBeNull();
  });
});
