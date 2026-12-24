// @vitest-environment jsdom
import { STANDARD_RULES } from "@game/nyrongppong-engine";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { nyrongppongRoom } from "@/nyrongppong/online";
import { onlineRules } from "@/nyrongppong/settings";

import { RoomScreen } from "./RoomScreen";

afterEach(cleanup);

it("방을 만들기 전 이름 화면도 혼자 하기 설정이 아니라 실제로 열 방의 규칙을 보인다", () => {
  render(
    <RoomScreen
      game={nyrongppongRoom}
      rules={STANDARD_RULES}
      roomFromUrl={null}
      onBack={() => {}}
      onPlaying={() => {}}
    />,
  );
  // 혼자 하기에서 고른 값과 방의 값이 다르다
  expect(STANDARD_RULES.callSeconds).not.toBe(
    onlineRules(STANDARD_RULES).callSeconds,
  );
  const shown = document
    .querySelector("[data-rule-list]")
    ?.textContent?.replaceAll("\xa0", " ");
  expect(shown).toBe(nyrongppongRoom.rulesSummary(onlineRules(STANDARD_RULES)));
});
