import { ro, wa } from "@/lib/josa";

import type { RuleDiff } from "./RuleDiffList";
import type { RuleList } from "./rule-list";

/** 규칙 이름이 바뀌고 이보다 많이 달라지면, 줄마다 짚지 않고 규칙 전체가 바뀐 것으로 알린다 */
const FEW_CHANGES = 3;

/** 앞 목록에서 바뀐 것 */
export interface RuleChange {
  /** 이름과 목록을 한 덩이로 밝힌다. 이때 `title`과 `labels`는 비어 있다 */
  whole: boolean;
  /** 규칙 이름 줄을 밝힌다. 이름이 바뀌었거나, 목록에서 빠진 줄이 있다(빠진 줄은 밝힐 자리가 없다) */
  title: boolean;
  /** 새로 생겼거나 값이 바뀐 줄의 이름 */
  labels: ReadonlySet<string>;
  /** 새 규칙 이름(인원은 뺀다). 이름이 그대로면 null */
  renamed: string | null;
  /** 새로 생겼거나 값이 바뀐 것 */
  changed: readonly RuleDiff[];
  /** 목록에서 빠진 것 */
  gone: readonly RuleDiff[];
  /** 화면 낭독기가 읽을 글 */
  spoken: string;
}

const keyOf = (diff: RuleDiff) => diff.key ?? diff.label;

/** 두 규칙 목록을 견준다. 같으면 null */
export function ruleChange(before: RuleList, now: RuleList): RuleChange | null {
  const old = new Map(before.diffs.map((d) => [keyOf(d), d.value]));
  const changed = now.diffs.filter((d) => old.get(keyOf(d)) !== d.value);
  const kept = new Set(now.diffs.map(keyOf));
  // 줄이 빠진 까닭은 여럿이다: 기본값으로 되돌렸거나, 값은 그대로인데 다른 옵션 때문에 쓰이지 않는다
  const gone = before.diffs.filter((d) => !kept.has(keyOf(d)));
  // 이름 줄 끝의 인원(「 · 5명」)은 읽지 않는다
  const renamed =
    before.title === now.title ? null : now.title.replace(/ · \d+명$/, "");
  if (renamed === null && changed.length === 0 && gone.length === 0)
    return null;
  const told =
    renamed === null
      ? "방장이 규칙을 바꿨어요."
      : `방장이 규칙을 ${ro(renamed)} 바꿨어요.`;
  const what = { renamed, changed, gone };
  if (renamed !== null && changed.length + gone.length > FEW_CHANGES)
    return {
      ...what,
      whole: true,
      title: false,
      labels: new Set(),
      spoken:
        now.base && now.diffs.length > 0
          ? `${told} ${wa(now.base)} 다른 규칙은 ${now.diffs.length}개예요.`
          : told,
    };
  return {
    ...what,
    whole: false,
    title: renamed !== null || gone.length > 0,
    labels: new Set(changed.map((d) => d.label)),
    spoken: [
      told,
      ...changed.map((d) => `${d.label}: ${d.value}.`),
      ...(gone.length > 0
        ? [`목록에서 빠진 규칙: ${gone.map((d) => d.label).join(", ")}.`]
        : []),
    ].join(" "),
  };
}
