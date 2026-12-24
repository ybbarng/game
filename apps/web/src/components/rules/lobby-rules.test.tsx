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
import { MIGHTY_RULE_TEXTS, mightyRuleDiffs } from "./mighty-rule-diffs";
import { BOOL_GROUPS, DEAL_MISS_FIELDS } from "./rule-fields";
import { roomRuleName, ruleListOf } from "./rule-list";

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
  (
    document.querySelector("[data-rule-list] > p")?.textContent ?? ""
  ).replaceAll("\xa0", " ");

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

  /*
   * 숨기는 조건마다 한 쌍: `hide`를 켠 규칙에서는 빠지고 표준에서는 나온다.
   * 빠뜨린 조건이 없는지는 `mighty-rule-effect.test.ts`가 엔진과 견준다
   */
  it.each<[string, Partial<RuleSet>, Partial<RuleSet>]>([
    ["25까지 부르기: 켬", { highGoal: true }, { playerCount: 2 }],
    ["판마다 자리 섞기: 켬", { randomSeat: true }, { playerCount: 2 }],
    ["조커 프렌드 허용: 끔", { jokerFriend: false }, { friend: false }],
    [
      "프렌드가 득점하면 바로 공개: 켬",
      { revealFriendOnScore: true },
      { friend: false },
    ],
    [
      "다음 판 딜러는 프렌드: 켬",
      { friendLeadsNextRound: true },
      { friend: false },
    ],
    ["노프렌드 승리 2배: 켬", { doubleForNoFriend: true }, { friend: false }],
    [
      "마지막 턴 마이티의 힘: 끔",
      { mightyEffectInLastTrick: false },
      { mightyInLastTrick: false },
    ],
    [
      "첫 턴 선(주공)도 기루다 내기: 켬",
      { leaderKirudaInFirstTrick: true },
      { kirudaInFirstTrick: false },
    ],
    ["런(20장) 2배: 끔", { doubleForRun: false }, { staticRun: true }],
    [
      "런(20장) 2배: 끔",
      { doubleForRun: false },
      { doubleForDeclaredRunOnly: true },
    ],
    [
      "20을 선언한 런만 2배: 켬",
      { doubleForDeclaredRunOnly: true },
      { staticRun: true },
    ],
  ])("「%s」은 효과가 있을 때만 나온다", (line, change, hide) => {
    expect(lines({ ...standard(), ...change })).toContain(line);
    expect(lines({ ...standard(), ...change, ...hide })).not.toContain(line);
  });

  it.each<[string, Partial<RuleSet["dealMiss"]>, Partial<RuleSet["dealMiss"]>]>(
    [
      ["점수 카드가 10 한 장뿐: 끔", { only10: false }, { oneOrLess: true }],
      [
        "점수 카드가 애꾸눈 J(♥J·♠J) 한 장뿐: 켬",
        { oneEyedJack: true },
        { oneOrLess: true },
      ],
      [
        "조커는 점수 카드 −1장으로 세요: 켬",
        { jokerCountsMinusOne: true },
        { noPoint: false },
      ],
      [
        "마이티는 점수 카드로 세지 않음: 켬",
        { mightyCountsZero: true },
        { noPoint: false },
      ],
      [
        "조커·마이티로 장수를 줄인 뒤에도 10·J 조건을 다시 보기: 켬",
        { duplicate: true, jokerCountsMinusOne: true },
        { jokerCountsMinusOne: false },
      ],
    ],
  )("「딜미스: %s」은 효과가 있을 때만 나온다", (line, change, hide) => {
    const withDealMiss = (dealMiss: Partial<RuleSet["dealMiss"]>) =>
      lines({
        ...standard(),
        dealMiss: { ...standard().dealMiss, ...dealMiss },
      });
    expect(withDealMiss(change)).toContain(`딜미스: ${line}`);
    expect(withDealMiss({ ...change, ...hide })).not.toContain(
      `딜미스: ${line}`,
    );
  });

  it("마이티·조커콜 카드를 바꾸면 무슨 카드인지 나온다", () => {
    expect(
      lines({
        ...standard(),
        mighty: "HA",
        alterMighty: "CA",
        jokerCall: "D3",
        alterJokerCall: "H3",
      }),
    ).toEqual([
      "마이티: ♥A",
      "기루다가 마이티 무늬일 때: ♣A",
      "조커콜: ◆3",
      "기루다가 조커콜 무늬일 때: ♥3",
    ]);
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

  it("카드를 넘기지 않으면 넘기는 장수는, 하트 깨기가 없으면 ♠Q로 깨는 규칙은 빠진다", () => {
    const labels = (change: Partial<HeartsRules>) =>
      heartsRuleDiffs({ ...WINDOWS_RULES, ...change }).map((d) => d.label);
    const labelOf = (key: string) =>
      HEARTS_OPTION_FIELDS.find((f) => f.key === key)?.label;
    expect(labels({ passing: "none", passCount: 2 })).toEqual([
      labelOf("passing"),
    ]);
    const queen = { queenBreaksHearts: !WINDOWS_RULES.queenBreaksHearts };
    expect(labels(queen)).toEqual([labelOf("queenBreaksHearts")]);
    expect(labels({ ...queen, heartsBreak: false })).toEqual([
      labelOf("heartsBreak"),
    ]);
  });
});

describe("대기실 규칙 목록", () => {
  const sinchon = encodeRuleString(presetRules("sinchon5"));
  const mine = encodeRuleString({ ...standard(), minGoal: 15 });

  // 빈칸을 빼거나 보이지 않는 글자(폭 없는 빈칸, 한글 채움 문자, 빈 점자)를 끼우거나 전각으로 쓴 이름
  it.each([
    "표준 5마",
    "표준5마",
    " 표준\u00a0 5마 ",
    "표준\u200b 5마",
    "표준\u3164 5마\u2800",
    "표준 \uff15마",
    "\u200b\u3164",
  ])(
    "방장이 보낸 이름 %j가 기본 규칙 흉내거나 보이지 않으면 쓰지 않는다",
    (ruleName) => {
      render(
        <LobbyRuleList
          game={mightyRoom}
          lobby={{ ruleCode: mine, ruleName }}
        />,
      );
      expect(title()).toBe("직접 정한 5마 · 5명");
      expect(shown()).toEqual(["최소 공약: 15"]);
    },
  );

  it("다른 옵션이 있으면 무엇과 다른지 목록 제목이 나오고, 기본 규칙이면 없다", () => {
    const heading = () => screen.queryByRole("heading")?.textContent;
    const show = (ruleCode: string, game: "mighty" | "hearts" = "mighty") => {
      cleanup();
      if (game === "mighty")
        render(<LobbyRuleList game={mightyRoom} lobby={{ ruleCode }} />);
      else render(<LobbyRuleList game={heartsRoom} lobby={{ ruleCode }} />);
    };
    show(mine);
    expect(heading()).toBe("표준 5마와 다른 규칙");
    show(encodeRuleString(standard()));
    expect(heading()).toBeUndefined();
    show(encodeHeartsRules({ ...WINDOWS_RULES, moon: "self" }), "hearts");
    expect(heading()).toBe("윈도우 하트와 다른 규칙");
    show(encodeHeartsRules(WINDOWS_RULES), "hearts");
    expect(heading()).toBeUndefined();
    expect(title()).toBe("윈도우 하트 · 4명 · 끝 점수 100점");
  });

  it("온라인 게임 중 설정의 규칙은 대기실과 같다(방장·참가자)", () => {
    const rules = { ...standard(), minGoal: 15 };
    const lobby = { ruleName: "우리 학교 5마" };
    const inLobby = ruleListOf(mightyRoom, rules, lobby.ruleName);
    expect(inLobby.title).toBe("우리 학교 5마 · 5명");
    for (const session of [
      { host: { lobby: () => lobby }, guest: null },
      { host: null, guest: { lobby } },
    ])
      expect(
        ruleListOf(MIGHTY_RULE_TEXTS, rules, roomRuleName(session)),
      ).toEqual(inLobby);
    expect(roomRuleName({ host: null, guest: null })).toBeUndefined();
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
