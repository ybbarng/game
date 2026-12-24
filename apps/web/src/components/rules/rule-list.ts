import type { RuleDiff } from "./RuleDiffList";

/** 규칙 이름 한 줄과, 기본 규칙과 다른 옵션 */
export interface RuleList {
  title: string;
  /** 견준 기본 규칙의 이름. 목록 제목 「○○와 다른 규칙」에 쓴다 */
  base?: string | undefined;
  diffs: readonly RuleDiff[];
}

/** 게임마다 규칙을 글로 바꾸는 법(`RoomGame`의 규칙 부분) */
export interface RuleTexts<Rules> {
  /** 방장이 방을 만들 때와 대기실에서 모두에게 보이는 규칙 요약(꼬리표) */
  rulesSummary(rules: Rules): string;
  /** 대기실 규칙 이름 줄. 없으면 `rulesSummary`. `hostName`은 방장이 마음대로 적은 이름이다 */
  ruleTitle?(rules: Rules, hostName?: string): string;
  /** 기본 규칙과 다른 옵션 가운데 요약에 없는 것. 규칙 문자열을 읽은 실제 값으로 만든다 */
  ruleDiffs?(rules: Rules): RuleDiff[];
  /** `ruleDiffs`가 견주는 기본 규칙의 이름. 예: "표준 5마" */
  ruleBase?: string;
}

/** 대기실과 게임 중 설정 메뉴에 보일 규칙. 두 곳이 같은 글을 보인다 */
export function ruleListOf<Rules>(
  game: RuleTexts<Rules>,
  rules: Rules,
  hostName?: string,
): RuleList {
  return {
    title: game.ruleTitle?.(rules, hostName) ?? game.rulesSummary(rules),
    base: game.ruleBase,
    diffs: game.ruleDiffs?.(rules) ?? [],
  };
}

/** 지금 들어가 있는 방에서 방장이 보낸 규칙 이름. 방이 없으면(혼자 하기) 없다 */
export function roomRuleName(session: {
  host: { lobby(): { ruleName?: string } } | null;
  guest: { lobby: { ruleName?: string } | null } | null;
}): string | undefined {
  return (session.host?.lobby() ?? session.guest?.lobby)?.ruleName;
}
