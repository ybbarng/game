// 전체 OLL 57·PLL 21의 묶음 강(docs/57 2-2)과 ZZ(COLL·EPLL) COLL 42의 모양 묶음(docs/47 16-60)을 화면 장치가 쓰는 꼴로:
// 묶음마다 경우 id와 이름표. 묶음 열람 표(LlSheet)·훈련 주소 `group` 인자·다 익혔는지 확인·묶음 섞기(해 보기
// `setup.cases`)가 같은 묶음을 본다. 이름표는 새로 짓지 않고 사이트 자료의 모양 묶음 이름(`OLL_GROUPS`·`PLL_GROUPS`·
// `COLL_GROUPS`)을 이어 쓴다. 강 제목(`LL_LESSONS`의 title)은 사용자가 강 짜임을 정할 때까지 화면에 쓰지 않는다(docs/57 6절
// 물을 것 2번).
import { COLL_CASES, COLL_GROUPS } from "./algs-coll";
import { OLL_CASES, OLL_GROUPS } from "./algs-oll";
import { PLL_CASES, PLL_GROUPS } from "./algs-pll";
import { ZBLL_CASES, ZBLL_GROUPS } from "./algs-zbll";
import { COLL_PICKS, COLL_SHAPES, type CollKey } from "./coll-picks";
import { LL_CASES, LL_LESSONS, type LlLessonKey } from "./full-ll-picks";
import { zbllCatalog } from "./ll-cases";
import type { AlgCase, LessonStep } from "./types";

export type LlSet = "oll" | "pll" | "coll" | "zbll";

/** ZBLL 묶음 키(「zbll-t3」, ll-cases.ts `zbllCatalog`) */
export type ZbllGroupKey = `zbll-${string}`;

/** 묶음 강 키(전체 OLL·PLL 묶음, COLL 모양, ZBLL 묶음) */
export type LlGroupKey = LlLessonKey | CollKey | ZbllGroupKey;

export interface LlGroup {
  key: LlGroupKey;
  set: LlSet;
  /** 강에서 보이는 차례(full-ll-picks.ts `LL_PICKS`·coll-picks.ts `COLL_PICKS` 차례) */
  caseIds: string[];
  /** 사이트 모양 묶음 이름을 이은 것(「T 모양 · 네모 · C 모양 · W 모양」) */
  label: string;
}

const GROUP_NAMES: Record<LlSet, Record<string, string>> = {
  oll: OLL_GROUPS,
  pll: PLL_GROUPS,
  coll: COLL_GROUPS,
  zbll: ZBLL_GROUPS,
};

export const LL_SET_CASES: Record<LlSet, AlgCase[]> = {
  oll: OLL_CASES,
  pll: PLL_CASES,
  coll: COLL_CASES,
  zbll: ZBLL_CASES,
};

/** 묶음 이름의 짧은 꼴(「점: 윗면 엣지가 …」 → 「점」) */
const shortName = (name: string) => name.split(":")[0]?.trim() ?? name;

function groupLabel(set: LlSet, ids: readonly string[]): string {
  const names: string[] = [];
  for (const id of ids) {
    const c = LL_SET_CASES[set].find((x) => x.id === id);
    const g = c?.group ? GROUP_NAMES[set][c.group] : undefined;
    if (g && !names.includes(shortName(g))) names.push(shortName(g));
  }
  return names.join(" · ");
}

export const LL_GROUPS: LlGroup[] = [
  ...LL_LESSONS.map(({ key }): LlGroup => {
    const set: LlSet = key.startsWith("pll") ? "pll" : "oll";
    const caseIds = LL_CASES.filter((c) => c.lesson === key).map((c) => c.id);
    return { key, set, caseIds, label: groupLabel(set, caseIds) };
  }),
  ...COLL_SHAPES.map(({ key }): LlGroup => {
    const caseIds = COLL_PICKS.filter((c) => c.lesson === key).map((c) => c.id);
    return { key, set: "coll", caseIds, label: groupLabel("coll", caseIds) };
  }),
  // ZBLL 묶음 40(배우는 차례: T·U → 나비넥타이 → H·파이 → 수네·안티수네, 모양 안에서 코너 제자리 → 대각선 → 이웃)
  ...zbllCatalog().groups.map(
    ({ key, caseIds }): LlGroup => ({
      key: key as ZbllGroupKey,
      set: "zbll",
      caseIds,
      label: ZBLL_GROUPS[key] as string,
    }),
  ),
];

export function llGroup(key: string): LlGroup | undefined {
  return LL_GROUPS.find((g) => g.key === key);
}

/** 묶음 키(강 키나 자료의 모양 묶음 값)의 이름표. 모르는 키는 null */
export function groupLabelOf(set: string, key: string): string | null {
  const ll = llGroup(key);
  if (ll && ll.set === set) return ll.label;
  const names = GROUP_NAMES[set as LlSet];
  const name = names?.[key];
  return name ? shortName(name) : null;
}

/** 그 묶음(PLL·OLL·COLL) 강들의 차례 */
export function llGroupsOf(set: LlSet): LlGroup[] {
  return LL_GROUPS.filter((g) => g.set === set);
}

/** 강 해 보기의 섞기(쪽의 `cases`): F2L이 맞고 윗층이 이 묶음 경우 가운데 하나(앞뒤 윗면 돌리기 무작위, `step-start.ts`) */
export function llGroupSetup(
  key: LlGroupKey,
): NonNullable<LessonStep["cases"]> {
  const g = llGroup(key);
  if (!g) throw new Error(`묶음 없음: ${key}`);
  return { set: g.set, ids: g.caseIds };
}
