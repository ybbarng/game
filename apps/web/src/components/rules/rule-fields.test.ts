// @vitest-environment node
import { presetRules, type RuleSet, scoreRound } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { goalName } from "@/game/terms";

import { mightyRuleDiffs } from "./mighty-rule-diffs";
import {
  BOOL_GROUPS,
  DEAL_MISS_FIELDS,
  fieldText,
  isShownInEditor,
  reverseRunOptions,
  scoringTerms,
} from "./rule-fields";

describe("규칙 설정 화면", () => {
  it("켜고 끄는 옵션을 빠짐없이 보여 준다", () => {
    const rules = presetRules("standard5");
    const booleanKeys = Object.entries(rules)
      .filter(([, v]) => typeof v === "boolean")
      .map(([k]) => k);
    const shown = BOOL_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    expect(new Set(shown)).toEqual(new Set(booleanKeys));
    expect(shown).toHaveLength(new Set(shown).size);
  });

  it("딜미스 옵션 8개를 모두 보여 준다", () => {
    const keys = Object.keys(presetRules("standard5").dealMiss);
    expect(new Set(DEAL_MISS_FIELDS.map((f) => f.key))).toEqual(new Set(keys));
  });

  it("둘이 하는 규칙에서는 득점을 점수 카드 장수로 말하지 않는다", () => {
    const read = (playerCount: number) =>
      [
        ...BOOL_GROUPS.flatMap((g) => g.fields)
          // 둘이 하면 프렌드는 없다
          .filter((f) => f.key !== "revealFriendOnScore")
          .flatMap((f) => {
            const { label, hint } = fieldText(f, playerCount);
            return [label, hint ?? ""];
          }),
        ...reverseRunOptions(playerCount).map((o) => o.label),
        scoringTerms(playerCount),
      ].filter((t) => /점수 카드|장수|\d장/.test(t));
    expect(read(5).length).toBeGreaterThan(0);
    // 묻은 카드는 둘이 해도 장수로 센다(사실인지는 아래 시험이 엔진과 견준다)
    expect(read(2)).toEqual([
      "묻은 점수 카드는 야당 몫",
      "켜면 백런인지 따질 때, 주공이 바닥에 묻은 점수 카드의 장수를 야당이 이긴 턴 수에 더해요.",
    ]);
  });

  it("둘이 할 때 보이는 옵션은 없는 프렌드나 부를 수 없는 공약을 말하지 않는다", () => {
    const wrong = (rules: RuleSet) =>
      BOOL_GROUPS.flatMap((g) => g.fields)
        .filter((f) => isShownInEditor(f.key, rules, rules))
        .filter((f) => {
          const { label, hint } = fieldText(f, rules.playerCount);
          // 둘이 하는 판의 공약은 13까지다
          return /프렌드|(?:[♠♥◆♣]\u00a0?|노기루다 |공약으로 )(?:1[4-9]|20)/.test(
            `${label} ${hint ?? ""}`,
          );
        })
        .map((f) => f.key);
    expect(wrong(presetRules("standard5"))).toEqual(
      expect.arrayContaining(["friend", "noKirudaAlways", "staticRun"]),
    );
    expect(wrong(presetRules("standard2"))).toEqual([]);
  });

  it("둘이 하는 규칙의 글은 공약을 카드 이름과 다르게 「♠ 8」로 띄운다", () => {
    const goals = BOOL_GROUPS.flatMap((g) => g.fields).flatMap((f) => {
      const { label, hint } = fieldText(f, 2);
      return `${label} ${hint ?? ""}`.match(/[♠♥◆♣]\s?\d+/g) ?? [];
    });
    expect(goals).toEqual([goalName({ kiruda: "S", score: 8 }, 2)]);
  });

  it("둘이 할 때 상대가 프렌드면 이긴 턴이 몇이든 오가는 돈이 없다", () => {
    const money = (friend: number | null) =>
      [3, 7, 13].map(
        (tricks) =>
          scoreRound({
            rules: { ...presetRules("standard2"), friend: true },
            goal: { kiruda: "S", score: 8 },
            players: [0, 1],
            declarer: 0,
            friend,
            noFriendDeclared: friend === null,
            scoredBySeat: [tricks, 13 - tricks],
            discardedPoints: 0,
            money: [100, 100],
          }).money[0],
      );
    expect(money(1)).toEqual([100, 100, 100]);
    expect(new Set(money(null)).size).toBe(3);
  });

  it("둘이 하는 규칙에서 묻은 점수 카드는 켰을 때 백런에만 쓰인다", () => {
    const score = (on: boolean, discardedPoints: number, tricks = 6) => {
      const { rulingWon, multipliers, money } = scoreRound({
        rules: {
          ...presetRules("standard2"),
          discardedPointsToOpposition: on,
          doubleForReverseRun: true,
          reverseRunCondition: "goal",
        },
        goal: { kiruda: "S", score: 8 },
        players: [0, 1],
        declarer: 0,
        friend: null,
        noFriendDeclared: false,
        scoredBySeat: [tricks, 13 - tricks],
        discardedPoints,
        money: [100, 100],
      });
      return { rulingWon, multipliers, money };
    };
    // 야당이 7턴을 이겨 공약 8에 하나 모자란다. 묻은 점수 카드 한 장이 백런을 만든다
    expect(score(true, 0).multipliers).toEqual([]);
    expect(score(true, 1).multipliers).toEqual(["reverseRun"]);
    // 끄면 묻은 카드가 아무것도 바꾸지 않고, 켜도 공약을 지켰는지는 그대로다
    expect(score(false, 1)).toEqual(score(false, 0));
    expect(score(true, 1, 7).rulingWon).toBe(false);
    expect(score(true, 1, 8)).toEqual(score(true, 0, 8));
  });

  it("바뀐 규칙 목록의 백런 조건도 둘이 하면 턴 수로 적는다", () => {
    const value = (preset: "standard2" | "standard5") =>
      mightyRuleDiffs({
        ...presetRules(preset),
        doubleForReverseRun: true,
        reverseRunCondition: "eleven",
      }).at(-1)?.value;
    expect(value("standard5")).toBe("야당이 11장 이상");
    expect(value("standard2")).toBe("야당이 11턴 이상");
  });
});
