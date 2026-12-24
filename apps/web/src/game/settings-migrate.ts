import { decodeRuleString, encodeRuleString } from "@game/mighty-engine";

/**
 * 둘이 하는 규칙에 남은 프렌드 제도와 묻은 점수 카드 옵션을 끈 규칙 문자열. 예전 옵션 화면은 인원만 둘로 바꾸면 이 둘을
 * 켜진 채 두었다. 상대가 프렌드면 야당이 없어 늘 이기고 오가는 돈이 없다. 나머지는 그대로 돌려준다
 */
function withoutTwoSeatLeftovers(code: string): string {
  const decoded = decodeRuleString(code);
  if (!decoded.ok) return code;
  const { rules } = decoded;
  if (rules.playerCount !== 2) return code;
  if (!rules.friend && !rules.discardedPointsToOpposition) return code;
  return encodeRuleString({
    ...rules,
    friend: false,
    discardedPointsToOpposition: false,
  });
}

interface Saved {
  slangTerms?: boolean;
  ruleCode?: string;
  customRules?: { name: string; code: string }[];
}

/** 저장해 둔 설정의 판. 판이 낮은 설정은 읽을 때 `migrateSettings`로 한 번 고친다 */
export const SETTINGS_VERSION = 2;

/**
 * 예전 설정을 지금 판에 맞춘다.
 * 1: 은어 기본값을 켜기로 바꿨다. 예전 기본값(끄기)이 저장된 사람도 한 번 켜 준다.
 * 2: 고른 규칙과 내 규칙에서 둘이 할 때 뜻이 없는 옵션을 끈다. 진행 중인 게임과 기록은 제 규칙을 따로 담고 있어 그대로다.
 */
export function migrateSettings<T extends Saved>(saved: T, version: number): T {
  const next = { ...saved };
  if (version < 1) next.slangTerms = true;
  if (version < 2) {
    if (saved.ruleCode) next.ruleCode = withoutTwoSeatLeftovers(saved.ruleCode);
    if (saved.customRules)
      next.customRules = saved.customRules.map((r) => ({
        ...r,
        code: withoutTwoSeatLeftovers(r.code),
      }));
  }
  return next;
}
