// 전체 OLL 57·PLL 21의 묶음 강(docs/57 2-2)과 ZZ(COLL·EPLL) COLL 42의 모양 묶음(docs/47 16-60)을 화면 장치가 쓰는 꼴로:
// 묶음마다 경우 id와 이름표. 묶음 열람 표(LlSheet)·훈련 주소 `group` 인자·다 익혔는지 확인·묶음 섞기(해 보기
// `setup.cases`)가 같은 묶음을 본다. 이름표는 새로 짓지 않고 사이트 자료의 모양 묶음 이름(`OLL_GROUPS`·`PLL_GROUPS`·
// `COLL_GROUPS`)을 이어 쓴다. 강 제목(`LL_LESSONS`의 title)은 사용자가 강 짜임을 정할 때까지 화면에 쓰지 않는다(docs/57 6절
// 물을 것 2번).
//
// 「2단계 OLL·PLL」 강의의 네 걸음 강(노란 십자·노란 면·코너 자리·엣지 자리, docs/47 16-69)도 같은 장치를 쓴다. 키는 CFOP
// 묶음 강 키 꼴(`<묶음>-<자료의 모양 묶음 값>`, 예 `pll-edges`)을 따라 `2look-oll-edges`처럼 짓고, 이름표는 해법 카드 띠 칸
// 이름(「노란 십자」 등) 그대로다.
import { LL1_GROUPS, LL1_OLLS, ll1AlgCases, ll1GroupKey } from "./algs-1lll";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { COLL_CASES, COLL_GROUPS } from "./algs-coll";
import { OLL_CASES, OLL_GROUPS } from "./algs-oll";
import { PLL_CASES, PLL_GROUPS } from "./algs-pll";
import { ZBLL_CASES, ZBLL_GROUPS } from "./algs-zbll";
import { COLL_PICKS, COLL_SHAPES, type CollKey } from "./coll-picks";
import { F2L_TEACH_GROUPS } from "./f2l-teach";
import { LL_CASES, LL_LESSONS, type LlLessonKey } from "./full-ll-picks";
import { zbllCatalog } from "./ll-cases";
import type { AlgCase, LessonStep } from "./types";

export type LlSet =
  | "oll"
  | "pll"
  | "coll"
  | "zbll"
  | "1lll"
  | "2look-oll"
  | "2look-pll";

/** 1LLL 묶음 키(OLL 하나 = 묶음 하나, 「1lll-o33」, algs-1lll.ts) */
export type Ll1GroupKey = `1lll-o${string}`;

/** ZBLL 묶음 키(「zbll-t3」, ll-cases.ts `zbllCatalog`) */
export type ZbllGroupKey = `zbll-${string}`;

/** 2단계 OLL·PLL 걸음 강 키(걸음 차례) */
export type TwoLookKey =
  | "2look-oll-edges"
  | "2look-oll-corners"
  | "2look-pll-corners"
  | "2look-pll-edges";

/** 묶음 강 키(전체 OLL·PLL 묶음, COLL 모양, ZBLL 묶음, 2단계 걸음) */
export type LlGroupKey =
  | LlLessonKey
  | CollKey
  | ZbllGroupKey
  | Ll1GroupKey
  | TwoLookKey;

/** 2단계 걸음마다 경우(그 강이 가르치는 차례, lessons-2look.ts `CROSS_CASES`·`FACE_CASES`·`CORNER_CASES`·`EDGE_CASES`) */
export const TWO_LOOK_STEP_CASES: {
  key: TwoLookKey;
  set: "2look-oll" | "2look-pll";
  caseIds: string[];
}[] = [
  {
    key: "2look-oll-edges",
    set: "2look-oll",
    caseIds: ["2look-oll-line", "2look-oll-l", "2look-oll-dot"],
  },
  {
    key: "2look-oll-corners",
    set: "2look-oll",
    caseIds: [
      "2look-oll-27",
      "2look-oll-26",
      "2look-oll-21",
      "2look-oll-22",
      "2look-oll-23",
      "2look-oll-24",
      "2look-oll-25",
    ],
  },
  {
    key: "2look-pll-corners",
    set: "2look-pll",
    caseIds: ["2look-pll-headlights", "2look-pll-diagonal"],
  },
  {
    key: "2look-pll-edges",
    set: "2look-pll",
    caseIds: ["2look-pll-ua", "2look-pll-ub", "2look-pll-h", "2look-pll-z"],
  },
];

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
  "1lll": LL1_GROUPS,
  // 해법 카드 띠 칸 이름(lessons-2look.ts 강 제목의 앞부분)
  "2look-oll": { edges: "노란 십자", corners: "노란 면" },
  "2look-pll": { corners: "코너 자리", edges: "엣지 자리" },
};

export const LL_SET_CASES: Record<LlSet, AlgCase[]> = {
  oll: OLL_CASES,
  pll: PLL_CASES,
  coll: COLL_CASES,
  zbll: ZBLL_CASES,
  // 1LLL 공식은 열 때 불러온다(그 전에는 빈 목록)
  get "1lll"() {
    return ll1AlgCases();
  },
  "2look-oll": TWO_LOOK_OLL,
  "2look-pll": TWO_LOOK_PLL,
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
  // 1LLL 묶음 50(OLL 하나 = 묶음 하나, 묶음 차례 → OLL 강 차례, docs/47 16-73)
  ...LL1_OLLS.map(
    (o): LlGroup => ({
      key: ll1GroupKey(o.oll),
      set: "1lll",
      caseIds: o.caseIds,
      label: `OLL ${o.num}`,
    }),
  ),
  ...TWO_LOOK_STEP_CASES.map(
    ({ key, set, caseIds }): LlGroup => ({
      key,
      set,
      caseIds,
      label: groupLabel(set, caseIds),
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
  // F2L 갈래 강 키(docs/47 16-87)
  const f2l =
    set === "f2l" ? F2L_TEACH_GROUPS.find((g) => g.key === key) : undefined;
  if (f2l) return f2l.label;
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
