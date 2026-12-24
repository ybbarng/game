import {
  type HeartsRules,
  PLAYER_COUNT,
  WINDOWS_RULES,
} from "@game/hearts-engine";

import { onOff, type RuleDiff } from "@/components/rules/RuleDiffList";
import type { RuleTexts } from "@/components/rules/rule-list";

import { HEARTS_OPTION_CHOICES, HEARTS_OPTION_FIELDS } from "./option-choices";

const BASE = "윈도우 하트";

/** 하트 규칙 한 줄: 인원과 끝 점수. 다른 옵션이 모두 기본값이면 그 규칙의 이름도 적는다 */
export const heartsRuleTitle = (rules: HeartsRules) =>
  `${heartsRuleDiffs(rules).length === 0 ? `${BASE} · ` : ""}${PLAYER_COUNT}명 · 끝 점수 ${rules.endScore}점`;

/** 기본 규칙(윈도우 하트)과 다른 옵션을 옵션 화면과 같은 이름·차례로. 끝 점수는 위 한 줄에 늘 보여서 뺀다 */
export function heartsRuleDiffs(rules: HeartsRules): RuleDiff[] {
  const diffs: RuleDiff[] = [];
  // 넘기는 장수는 옵션 화면에서 고르지 않지만 규칙 문자열에는 담을 수 있다
  if (rules.passing !== "none" && rules.passCount !== WINDOWS_RULES.passCount)
    diffs.push({ label: "넘기는 카드", value: `${rules.passCount}장` });
  for (const { key, label } of HEARTS_OPTION_FIELDS) {
    const value = rules[key];
    if (key === "endScore" || value === WINDOWS_RULES[key]) continue;
    // 하트 깨기가 없으면 ♠Q로 깨질 것도 없다
    if (key === "queenBreaksHearts" && !rules.heartsBreak) continue;
    const choices: readonly { value: unknown; label: string }[] =
      HEARTS_OPTION_CHOICES[key];
    diffs.push({
      label,
      value:
        typeof value === "boolean"
          ? onOff(value)
          : (choices.find((c) => c.value === value)?.label ?? String(value)),
    });
  }
  return diffs;
}

/** 대기실과 판 중 설정이 함께 쓰는 하트 규칙 글 */
export const HEARTS_RULE_TEXTS: RuleTexts<HeartsRules> = {
  rulesSummary: heartsRuleTitle,
  ruleBase: BASE,
  ruleDiffs: heartsRuleDiffs,
};
