// @vitest-environment node
/** 언제 했는지가 결과를 가르는 행동(`GameKit.timedChoice`). 기기는 이런 행동을 사람 대신 다시 보내지 않는다 */
import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY } from "@game/galaxy-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { expect, it } from "vitest";

import { badukKit } from "@/baduk/kit";
import { baseballKit } from "@/baseball/kit";
import { chessKit } from "@/chess/kit";
import { galaxyKit } from "@/galaxy/kit";
import { janggiKit } from "@/janggi/kit";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { omokKit } from "@/omok/kit";
import { onecardKit } from "@/onecard/kit";
import { yutKit } from "@/yut/kit";

import type { GameKit } from "./kit";

type AnyKit = GameKit<never, never, object, object, never, never>;

const kits = Object.values(
  import.meta.glob<Record<string, unknown>>("../*/kit.ts", { eager: true }),
)
  .flatMap((module) => Object.values(module))
  .filter(
    (value): value is AnyKit =>
      typeof value === "object" && value !== null && "createMatch" in value,
  );

it("시간을 재는 게임은 모두 언제 했는지가 결과를 가르는 행동을 정해 둔다", () => {
  const timed = kits.filter((kit) => kit.timing ?? kit.timers);
  expect(timed.map((kit) => kit.id).sort()).toEqual([
    "baduk",
    "baseball",
    "chess",
    "galaxy",
    "janggi",
    "nyrongppong",
    "omok",
    "onecard",
    "yut",
  ]);
  expect(timed.filter((kit) => !kit.timedChoice)).toEqual([]);
});

/** 첫 화면에 `over`를 덮은 화면에서 이 행동의 때가 결과를 가르나 */
const asks = (kit: unknown, rules: object, over = {}, action = {}) => {
  const game = kit as AnyKit;
  const { state } = game.createMatch(rules as never, 1);
  return game.timedChoice?.({ ...game.viewOf(state, 0), ...over }, action);
};

it.each([
  { name: "바둑", kit: badukKit, rules: BADUK },
  { name: "숫자야구", kit: baseballKit, rules: BASEBALL },
  { name: "체스", kit: chessKit, rules: CHESS },
  { name: "은하", kit: galaxyKit, rules: GALAXY },
  { name: "장기", kit: janggiKit, rules: JANGGI },
  { name: "오목", kit: omokKit, rules: OMOK },
  { name: "윷놀이", kit: yutKit, rules: YUT },
])("$name: 개인 시간이 있을 때만 때가 결과를 가른다", ({ kit, rules }) => {
  expect([
    asks(kit, { ...rules, time: "none" }),
    asks(kit, { ...rules, time: "fast" }),
  ]).toEqual([false, true]);
});

it("윷놀이: 개인 시간이 없어도 몸짓을 여는 때는 결과를 가른다", () => {
  const rules = { ...YUT, time: "none" };
  expect([
    asks(yutKit, rules, { phase: "throw" }),
    asks(yutKit, rules, { phase: "open" }),
  ]).toEqual([false, true]);
});

it("나이롱뽕: 뽕에 답하는 때만 결과를 가른다", () => {
  expect([
    asks(nyrongppongKit, NYRONGPPONG, { phase: "discard" }),
    asks(nyrongppongKit, NYRONGPPONG, { phase: "call" }),
  ]).toEqual([false, true]);
});

it("원카드: 한 장을 남기는 카드를 내는 때만 결과를 가른다", () => {
  const choice = (mine: number, type: string) =>
    asks(
      onecardKit,
      STANDARD_ONECARD_RULES,
      { mySeat: 0, handCounts: [mine, 2] },
      { type },
    );
  expect([choice(3, "play"), choice(2, "play"), choice(2, "draw")]).toEqual([
    false,
    true,
    false,
  ]);
});
