import {
  type AttackValues,
  type FinishRule,
  type OnecardRules,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";

import { onOff, type RuleDiff } from "@/components/rules/RuleDiffList";

const ATTACK_LABELS: readonly { key: keyof AttackValues; label: string }[] = [
  { key: "two", label: "2" },
  { key: "ace", label: "A" },
  { key: "spadeAce", label: "♠A" },
  { key: "blackJoker", label: "흑백 조커" },
  { key: "colorJoker", label: "컬러 조커" },
];

const FINISH_LABELS: Record<FinishRule, string> = {
  none: "없음",
  attack: "2·A·조커",
  special: "2·A·조커·7·J·Q·K",
};

const seconds = (ms: number) => (ms === 0 ? "없음" : `${ms / 1000}초`);
const cards = (n: number) => (n === 0 ? "없음" : `${n}장`);

/**
 * 기본 규칙과 다른 것. 인원·처음 장 수·판 끝은 옵션 화면에서 고르고 규칙 요약에 늘 보여서 뺀다.
 * 나머지는 옵션 화면에 없지만 규칙 문자열에는 담을 수 있어, 방장이 보낸 값이 기본과 다르면 알린다.
 * 이름은 규칙 화면(`rule-items.ts`)의 말을 쓴다
 */
export function onecardRuleDiffs(rules: OnecardRules): RuleDiff[] {
  const standard = STANDARD_ONECARD_RULES;
  const diffs: RuleDiff[] = [];
  for (const { key, label } of ATTACK_LABELS)
    if (rules.attack[key] !== standard.attack[key])
      diffs.push({ label: `${label} 공격`, value: cards(rules.attack[key]) });
  if (rules.jokerColor !== standard.jokerColor)
    diffs.push({
      label: "조커는 같은 색 뒤에만 내기",
      value: onOff(rules.jokerColor),
    });
  if (rules.finish !== standard.finish)
    diffs.push({
      label: "끝낼 수 없는 카드",
      value: FINISH_LABELS[rules.finish],
    });
  if (rules.bankruptAt !== standard.bankruptAt)
    diffs.push({
      label: "파산",
      value: rules.bankruptAt === 0 ? "없음" : `${rules.bankruptAt}장부터`,
    });
  if (rules.catchPenalty !== standard.catchPenalty)
    diffs.push({
      label: "잡히면 먹는 카드",
      value: cards(rules.catchPenalty),
    });
  if (rules.falseShoutPenalty !== standard.falseShoutPenalty)
    diffs.push({
      label: "헛외침에 먹는 카드",
      value: cards(rules.falseShoutPenalty),
    });
  if (rules.shoutReward !== standard.shoutReward)
    diffs.push({
      label: "본인이 먼저 외치면 남들이 한 장씩 먹기",
      value: onOff(rules.shoutReward),
    });
  if (!rules.race) {
    // 옛 규칙: 반응 속도로 겨루지 않고, 본인만 외칠 수 있는 시간이 먼저 지나간다
    diffs.push({ label: "반응 속도 겨루기", value: onOff(false) });
    diffs.push({
      label: "본인만 외칠 수 있는 시간",
      value: seconds(rules.selfWindowMs),
    });
    if (rules.shoutBoth === false)
      diffs.push({
        label: "한 번 외쳐 내 외침과 잡기를 함께 하기",
        value: onOff(false),
      });
  }
  if (rules.catchWindowMs !== standard.catchWindowMs)
    diffs.push({
      label: rules.race ? "겨루기 시간" : "남이 잡을 수 있는 시간",
      value: seconds(rules.catchWindowMs),
    });
  return diffs;
}
