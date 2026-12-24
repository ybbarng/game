"use client";

import type { Goal } from "@game/mighty-engine";

import { goalName, goalSlangNote } from "@/game/terms";

import { ShortSuitText, SuitText } from "./SuitText";

/**
 * 홀로 놓이는 공약(위쪽 막대, 자리 말풍선, 출마 단추). 둘이 하는 판의 「♥ 8」은 귀로는 카드 ♥8과 같게 들려,
 * 화면 읽기 도구에는 「하트 8턴」으로 들려준다
 */
export function GoalText({
  goal,
  playerCount,
  slang = true,
  short = false,
}: {
  goal: Goal;
  playerCount: number;
  /** 은어를 켰을 때 뒤에 붙일지 */
  slang?: boolean;
  /** 좁은 자리: 은어를 빼고, 무늬 이름 방식이면 첫 글자로 줄인다 */
  short?: boolean;
}) {
  const Text = short ? ShortSuitText : SuitText;
  return (
    <>
      <Text text={goalName(goal, playerCount)} />
      {playerCount === 2 && <span className="sr-only">턴</span>}
      {slang && !short && goalSlangNote(goal, playerCount)}
    </>
  );
}
