// 공식 연습 주소의 「무엇을 연습하나」 인자(docs/57 3절 5·6): `/cube/train?set=pll&case=pll-t`(경우 하나·여럿, 쉼표),
// `&group=pll-adjacent`(전체 OLL·PLL 묶음 강 키 `ll-groups.ts`, 또는 자료의 모양 묶음 값 `adjacent`, 쉼표로 여럿),
// `&mode=check`(다 익혔는지 확인). 묶음 열람 표가 링크를 만들고 공식 연습·자유 훈련·확인 화면이 읽는다.
// F2L은 갈래 강 키(`f2l-side` 등, f2l-teach.ts F2L_TEACH_GROUPS)도 묶음으로 읽는다(docs/47 16-87).
import { F2L_TEACH_GROUPS } from "./f2l-teach";
import { groupLabelOf, llGroup } from "./ll-groups";
import type { AlgCase } from "./types";

export interface TrainTarget {
  /** 연습할 경우 id(묶음 차례). null이면 그 묶음 전부 */
  cases: string[] | null;
  /** 주소가 고른 묶음 키(이름표용, 알아본 것만) */
  groups: string[];
  /** 다 익혔는지 확인 */
  check: boolean;
}

const list = (v: string | null) =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);

/** 주소 인자를 그 묶음(`set`)의 경우 목록으로 푼다. 모르는 id·묶음은 버리고, 남는 것이 없으면 전부 */
export function parseTrainTarget(
  search: string,
  setCases: readonly Pick<AlgCase, "id" | "group">[],
  set: string,
): TrainTarget {
  const q = new URLSearchParams(search);
  const check = q.get("mode") === "check";
  const known = new Set(setCases.map((c) => c.id));
  const wantCases = list(q.get("case")).filter((id) => known.has(id));
  if (wantCases.length > 0) {
    const pickedSet = new Set(wantCases);
    return {
      cases: setCases.map((c) => c.id).filter((id) => pickedSet.has(id)),
      groups: [],
      check,
    };
  }
  const ids = new Set<string>();
  const groups: string[] = [];
  for (const g of list(q.get("group"))) {
    const ll = llGroup(g);
    const f2l =
      set === "f2l" ? F2L_TEACH_GROUPS.find((x) => x.key === g) : undefined;
    const hit =
      ll && ll.set === set
        ? ll.caseIds
        : f2l
          ? f2l.ids
          : setCases.filter((c) => c.group === g).map((c) => c.id);
    if (hit.length === 0) continue;
    groups.push(g);
    for (const id of hit) ids.add(id);
  }
  if (ids.size === 0) return { cases: null, groups: [], check };
  return {
    cases: setCases.map((c) => c.id).filter((id) => ids.has(id)),
    groups,
    check,
  };
}

/** 고른 범위의 이름표(경우 하나면 그 이름, 묶음이면 묶음 이름, 경우 여럿이면 「경우 n개」). 전부면 null */
export function targetLabel(
  target: TrainTarget,
  setCases: readonly Pick<AlgCase, "id" | "name">[],
  set: string,
): string | null {
  if (!target.cases) return null;
  if (target.groups.length > 0)
    return target.groups
      .map((g) => groupLabelOf(set, g))
      .filter((x): x is string => x !== null)
      .join(" · ");
  if (target.cases.length === 1)
    return setCases.find((c) => c.id === target.cases?.[0])?.name ?? null;
  return `경우 ${target.cases.length}개`;
}

/** 공식 연습 주소. 경우를 주면 경우, 아니면 묶음, 둘 다 없으면 그 묶음 전부 */
export function trainHref(opts: {
  set: string;
  cases?: readonly string[];
  group?: string;
  check?: boolean;
}): string {
  const q = new URLSearchParams({ set: opts.set });
  if (opts.cases && opts.cases.length > 0) q.set("case", opts.cases.join(","));
  else if (opts.group) q.set("group", opts.group);
  if (opts.check) q.set("mode", "check");
  // 쉼표는 그대로 둔다(주소가 읽기 쉽게)
  return `/cube/train?${q.toString().replace(/%2C/g, ",")}`;
}
