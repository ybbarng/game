import {
  encodeRuleString,
  presetRules,
  RULE_PRESETS,
  type RuleSet,
} from "@game/mighty-engine";

import { type CustomRule, ruleLabel } from "@/game/settings";
import { cardLabel } from "@/game/terms";

import { onOff, type RuleDiff } from "./RuleDiffList";
import {
  BOOL_GROUPS,
  CARD_FIELDS,
  DEAL_MISS_FIELDS,
  LOSE_SCORING,
  LOSE_SCORING_TITLE,
  MIN_GOAL_LABEL,
  REVERSE_RUN,
  REVERSE_RUN_LABEL,
  WIN_SCORING,
  WIN_SCORING_TITLE,
} from "./rule-fields";

/** 다른 옵션 때문에 값을 바꿔도 아무것도 달라지지 않는 켜고 끄는 옵션 */
function hasNoEffect(rules: RuleSet, key: keyof RuleSet): boolean {
  switch (key) {
    // 프렌드가 없으면 프렌드를 정하거나 밝히거나 딜러로 세울 일이 없다
    case "jokerFriend":
    case "revealFriendOnScore":
    case "friendLeadsNextRound":
    case "doubleForNoFriend":
      return !rules.friend;
    // 막 턴에 못 내는 카드는 그 전에 내야 해서 막 턴에 힘을 쓸 일이 없다.
    // 첫 턴은 다르다: 조커콜을 당하거나 낼 카드가 그것뿐이면 못 내는 규칙에서도 나온다
    case "mightyEffectInLastTrick":
      return !rules.mightyInLastTrick;
    case "jokerEffectInLastTrick":
      return !rules.jokerInLastTrick;
    // 첫 턴에 아무도 기루다를 못 내면 선도 못 낸다
    case "leaderKirudaInFirstTrick":
      return !rules.kirudaInFirstTrick;
    // 런 점수는 「늘 20」이 먼저고, 그다음이 「20을 선언한 런만」이다
    case "doubleForRun":
      return rules.staticRun || rules.doubleForDeclaredRunOnly;
    case "doubleForDeclaredRunOnly":
      return rules.staticRun;
    default:
      return false;
  }
}

/** 다른 딜미스 조건이 꺼져 있어 값을 바꿔도 달라지지 않는 딜미스 옵션 */
function dealMissHasNoEffect(
  { dealMiss }: RuleSet,
  key: keyof RuleSet["dealMiss"],
): boolean {
  switch (key) {
    case "oneOrLess":
      return !dealMiss.noPoint;
    case "duplicate":
      return (
        !(dealMiss.only10 || dealMiss.oneEyedJack) ||
        !(dealMiss.jokerCountsMinusOne || dealMiss.mightyCountsZero)
      );
    default:
      return false;
  }
}

function labelOf<T>(options: readonly { value: T; label: string }[], value: T) {
  return options.find((o) => o.value === value)?.label ?? String(value);
}

/**
 * 표준 5마와 다른 옵션을 옵션 화면(`RuleEditor`)과 같은 이름·차례로. 인원은 규칙 이름 옆에 늘 보여서 뺀다.
 * 다른 옵션 때문에 효과가 없는 차이는 뺀다
 */
export function mightyRuleDiffs(rules: RuleSet): RuleDiff[] {
  const standard = presetRules("standard5");
  const diffs: RuleDiff[] = [];
  if (rules.minGoal !== standard.minGoal)
    diffs.push({ label: MIN_GOAL_LABEL, value: `${rules.minGoal}` });
  for (const { key, label } of CARD_FIELDS)
    if (rules[key] !== standard[key])
      diffs.push({ label, value: cardLabel(rules[key]) });
  for (const { fields } of BOOL_GROUPS)
    for (const { key, label } of fields)
      if (rules[key] !== standard[key] && !hasNoEffect(rules, key))
        diffs.push({ label, value: onOff(rules[key]) });
  // 백런 조건은 백런이 2배일 때만 쓰인다. 표준은 2배가 아니라서, 켜져 있으면 조건도 늘 알린다
  if (rules.doubleForReverseRun)
    diffs.push({
      label: REVERSE_RUN_LABEL,
      value: labelOf(REVERSE_RUN, rules.reverseRunCondition),
    });
  for (const { key, label } of DEAL_MISS_FIELDS)
    if (
      rules.dealMiss[key] !== standard.dealMiss[key] &&
      !dealMissHasNoEffect(rules, key)
    )
      diffs.push({
        label: `딜미스: ${label}`,
        value: onOff(rules.dealMiss[key]),
      });
  if (rules.winScoring !== standard.winScoring)
    diffs.push({
      label: WIN_SCORING_TITLE,
      value: labelOf(WIN_SCORING, rules.winScoring),
    });
  if (rules.loseScoring !== standard.loseScoring)
    diffs.push({
      label: LOSE_SCORING_TITLE,
      value: labelOf(LOSE_SCORING, rules.loseScoring),
    });
  return diffs;
}

/**
 * 규칙 이름과 인원. 방장이 보낸 이름(`hostName`)은 방장이 마음대로 적은 글이라, 기본 규칙이면 그 이름을 먼저 쓰고
 * 기본 규칙이 아닌데 기본 규칙 이름을 붙였으면 쓰지 않는다
 */
export function mightyRuleTitle(
  rules: RuleSet,
  custom: readonly CustomRule[],
  hostName?: string,
): string {
  const code = encodeRuleString(rules);
  const isPreset = RULE_PRESETS.some((p) => p.code === code);
  const borrowed = RULE_PRESETS.some((p) => p.name === hostName?.trim());
  const name =
    hostName && !isPreset && !borrowed ? hostName : ruleLabel(code, custom);
  return `${name} · ${rules.playerCount}명`;
}
