// @vitest-environment jsdom
import {
  encodeHeartsRules,
  type HeartsRules,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import {
  encodeRuleString,
  presetRules,
  type RuleSet,
} from "@game/mighty-engine";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { heartsRoom } from "@/hearts/online";
import {
  HEARTS_OPTION_CHOICES,
  HEARTS_OPTION_FIELDS,
} from "@/hearts/option-choices";
import { heartsRuleDiffs } from "@/hearts/rule-diffs";

import { mightyRoom } from "../mighty-room";
import { LobbyRuleList } from "../RoomScreen";
import { mightyRuleDiffs } from "./mighty-rule-diffs";
import { BOOL_GROUPS, DEAL_MISS_FIELDS } from "./rule-fields";

afterEach(cleanup);

const standard = () => presetRules("standard5");
const lines = (rules: RuleSet) =>
  mightyRuleDiffs(rules).map((d) => `${d.label}: ${d.value}`);

/** 목록이 화면에 그린 줄 */
const shown = () =>
  screen
    .queryAllByRole("term")
    .map(
      (dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent ?? ""}`,
    );

/** 목록 위 규칙 이름 줄 */
const title = () =>
  document.querySelector("[data-rule-list] > p")?.textContent ?? "";

describe("마이티: 표준 5마와 다른 옵션 목록", () => {
  it("표준 5마는 목록이 비어 있다", () => {
    expect(mightyRuleDiffs(standard())).toEqual([]);
  });

  it("신촌 5마는 옵션 화면의 이름과 차례대로 나온다", () => {
    expect(lines(presetRules("sinchon5"))).toEqual([
      "최소 공약: 14",
      "딴 점수 카드 숨기기: 켬",
      "묻은 점수 카드는 야당 몫: 켬",
      "다음 판 딜러는 프렌드: 켬",
      "25까지 부르기: 켬",
      "딜러도 포기할 수 있어요: 끔",
      "노기루다는 1 적게 부를 수 있어요: 켬",
      "조커콜을 당하면 마이티로 대신 내기: 켬",
      "첫 턴 조커콜의 힘: 끔",
      "백런 2배: 켬",
      "노프렌드 승리 2배: 켬",
      "백런 조건: 야당이 공약 장수 이상",
      "딜미스: 점수 카드가 애꾸눈 J(♥J·♠J) 한 장뿐: 켬",
      "딜미스: 모두 점수 카드: 켬",
      "딜미스: 조커는 점수 카드 −1장으로 세요: 켬",
      "딜미스: 마이티는 점수 카드로 세지 않음: 켬",
    ]);
  });

  it("고르는 옵션(카드·점수 계산)도 고른 값으로 나온다", () => {
    expect(
      lines({
        ...standard(),
        alterJokerCall: "H3",
        winScoring: "eyeForEye",
        loseScoring: "toothForTooth",
      }),
    ).toEqual([
      "기루다가 조커콜 무늬일 때: ♥3",
      "여당이 이겼을 때 점수: 눈에는 눈 — 득점−공약",
      "야당이 이겼을 때 점수: 최소 공약에 못 미치면 2배로 — (공약−최소)+(최소−득점)×2",
    ]);
  });

  it("표준에서 하나만 바꾸면 그 옵션이 나오고, 바꿔도 효과가 없는 것만 빠진다", () => {
    const rules = standard();
    const hidden: string[] = [];
    for (const { key, label } of BOOL_GROUPS.flatMap((g) => g.fields))
      if (
        !mightyRuleDiffs({ ...rules, [key]: !rules[key] }).some(
          (d) => d.label === label,
        )
      )
        hidden.push(key);
    for (const { key, label } of DEAL_MISS_FIELDS)
      if (
        !mightyRuleDiffs({
          ...rules,
          dealMiss: { ...rules.dealMiss, [key]: !rules.dealMiss[key] },
        }).some((d) => d.label === `딜미스: ${label}`)
      )
        hidden.push(key);
    // 표준은 막 턴에 조커를 못 내고, 딜미스에서 조커·마이티로 장수를 줄이지 않는다
    expect(hidden).toEqual(["jokerEffectInLastTrick", "duplicate"]);
  });

  it("막 턴에 조커를 낼 수 있으면 막 턴 조커의 힘도 나온다", () => {
    const rules = { ...standard(), jokerInLastTrick: true };
    expect(lines({ ...rules, jokerEffectInLastTrick: false })).toEqual([
      "마지막 턴에 조커 내기: 켬",
      "마지막 턴 조커의 힘: 끔",
    ]);
  });

  it("프렌드가 없으면 프렌드에 딸린 옵션은 빠진다", () => {
    expect(
      lines({
        ...standard(),
        friend: false,
        jokerFriend: false,
        revealFriendOnScore: true,
        friendLeadsNextRound: true,
        doubleForNoFriend: true,
      }),
    ).toEqual(["프렌드 제도: 끔"]);
  });
});

describe("하트: 윈도우 하트와 다른 옵션 목록", () => {
  it("윈도우 하트는 목록이 비어 있다", () => {
    expect(heartsRuleDiffs(WINDOWS_RULES)).toEqual([]);
  });

  it("옵션 화면에서 고를 수 있는 다른 값은 모두 나오고, 끝 점수는 요약에 나온다", () => {
    for (const { key, label } of HEARTS_OPTION_FIELDS)
      for (const { value } of HEARTS_OPTION_CHOICES[key]) {
        if (value === WINDOWS_RULES[key]) continue;
        const rules = { ...WINDOWS_RULES, [key]: value } as HeartsRules;
        if (key === "endScore")
          expect(heartsRoom.rulesSummary(rules)).toContain(`${value}점`);
        else
          expect(heartsRuleDiffs(rules).map((d) => d.label)).toEqual([label]);
      }
  });

  it("규칙 문자열로만 바꿀 수 있는 넘기는 장수도 나온다", () => {
    expect(heartsRuleDiffs({ ...WINDOWS_RULES, passCount: 2 })).toEqual([
      { label: "넘기는 카드", value: "2장" },
    ]);
  });
});

describe("대기실 규칙 목록", () => {
  const sinchon = encodeRuleString(presetRules("sinchon5"));
  const mine = encodeRuleString({ ...standard(), minGoal: 15 });

  it("방장이 다른 이름을 보내도 규칙 문자열의 실제 값을 보인다", () => {
    render(
      <LobbyRuleList
        game={mightyRoom}
        lobby={{ ruleCode: mine, ruleName: "표준 5마" }}
      />,
    );
    expect(title()).toBe("직접 정한 5마 · 5명");
    expect(shown()).toEqual(["최소 공약: 15"]);
  });

  it("기본 규칙이면 방장이 보낸 이름 대신 그 규칙의 이름을 보인다", () => {
    render(
      <LobbyRuleList
        game={mightyRoom}
        lobby={{ ruleCode: sinchon, ruleName: "우리 동네 표준" }}
      />,
    );
    expect(title()).toBe("신촌 5마 · 5명");
    expect(shown()).toContain("최소 공약: 14");
  });

  it("방장이 저장한 내 규칙은 그 이름을 보인다", () => {
    render(
      <LobbyRuleList
        game={mightyRoom}
        lobby={{ ruleCode: mine, ruleName: "우리 학교 5마" }}
      />,
    );
    expect(title()).toBe("우리 학교 5마 · 5명");
    expect(shown()).toEqual(["최소 공약: 15"]);
  });

  it("방장이 규칙을 바꾸면 목록도 바뀌고, 표준이면 이름만 남는다", () => {
    const { rerender } = render(
      <LobbyRuleList game={mightyRoom} lobby={{ ruleCode: mine }} />,
    );
    expect(shown()).toEqual(["최소 공약: 15"]);
    rerender(
      <LobbyRuleList
        game={mightyRoom}
        lobby={{ ruleCode: encodeRuleString(standard()) }}
      />,
    );
    expect(title()).toBe("표준 5마 · 5명");
    expect(shown()).toEqual([]);
  });

  it("하트도 규칙 문자열을 읽어 보인다", () => {
    render(
      <LobbyRuleList
        game={heartsRoom}
        lobby={{
          ruleCode: encodeHeartsRules({ ...WINDOWS_RULES, moon: "self" }),
          ruleName: "윈도우 하트",
        }}
      />,
    );
    expect(title()).toBe("4명 · 끝 점수 100점");
    expect(shown()).toEqual(["문 슛(하트 13장과 ♠Q 독차지): 내 점수 −26"]);
  });
});
