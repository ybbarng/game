// 전체 OLL 57·PLL 21 묶음 열람 표(docs/57 3절 2, 고정 규칙 1절 「공식이 많은 단계는 윗면 평면도와 공식을 나란히 열람,
// 누르면 훈련, 다 익혔는지 확인」). 화면은 components/LlSheet.tsx가 그린다. 강(docs/57 6절 3·4번)은 쪽의 `sheet`에
// 이 이름을 적어 쓴다. 글은 `sheetText`가 읽어 용어 순서 시험이 강 글과 함께 본다.
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { copula } from "@/lib/josa";
import { solvedBySetup } from "../practice/turn-back";
import {
  ll1Alg,
  ll1AlgsReady,
  ll1Name,
  ll1OllInfo,
  ll1Parse,
  loadLl1Algs,
} from "./algs-1lll";
import { COLL_PICKS, type CollPick, collGrip, collLook } from "./coll-picks";
import { LL_CASES, type LlCase } from "./full-ll-picks";
import { zbllCatalog } from "./ll-cases";
import {
  LL_GROUPS,
  LL_SET_CASES,
  type LlGroup,
  type LlSet,
  llGroupsOf,
} from "./ll-groups";
import type { Ll1BundleKey } from "./ll1-cases";
import { ll1PicksNow, loadLl1Picks } from "./ll1-picks-load";
import type { Ll1SheetForm } from "./ll1-shown";
import { LL1_SYNC } from "./ll1-sync";
import {
  TWO_LOOK_DONE,
  TWO_LOOK_SHOWN,
  twoLookCaseName,
} from "./two-look-shown";
import type { MaskName, SheetName } from "./types";
import { ZBLL_SYNC } from "./zbll-sync";

export type LlSheetName = Exclude<
  Extract<SheetName, `ll-${string}`>,
  "ll-compare"
>;

export const isLlSheet = (name: SheetName): name is LlSheetName =>
  name.startsWith("ll-") && name !== "ll-compare";

/** 「-all」 표인가(묶음별 평면도만) */
export const isLlOverview = (name: LlSheetName) => name.endsWith("-all");

/** 표가 보이는 묶음과 그 묶음 이름(PLL·OLL·COLL) */
export function llSheetGroups(name: LlSheetName): {
  set: LlSet;
  groups: LlGroup[];
} {
  if (name === "ll-pll-all") return { set: "pll", groups: llGroupsOf("pll") };
  if (name === "ll-oll-all") return { set: "oll", groups: llGroupsOf("oll") };
  if (name === "ll-coll-all")
    return { set: "coll", groups: llGroupsOf("coll") };
  if (name === "ll-zbll-all")
    return { set: "zbll", groups: llGroupsOf("zbll") };
  if (name === "ll-1lll-all")
    return { set: "1lll", groups: llGroupsOf("1lll") };
  const g = LL_GROUPS.find((x) => `ll-${x.key}` === name);
  if (!g) throw new Error(`묶음 표 없음: ${name}`);
  return { set: g.set, groups: [g] };
}

/**
 * 표에 보이는 경우 하나: 그림을 만드는 공식, 공식(덩어리), 알아보는 법·쥐는 법. `head`·`rowLook`은 열람 표에서만 쓴다:
 * 줄마다 되풀이되던 앞말(「옆 스티커가 앞면 오른쪽 끝과 같은 색인…」)을 묶음 머리 한 문장(`head`)으로 올리고 줄에는
 * 다른 점만(`rowLook`) 둔다(docs/47 16-82). 경우 하나만 보이는 곳(다 익혔는지 확인 등)은 `look` 그대로다
 */
export type LlShown = Pick<
  LlCase,
  "id" | "picture" | "auf" | "alg" | "chunks" | "look" | "grip"
> & { head?: string; rowLook?: string };

/**
 * COLL 경우를 표의 꼴로: 그림은 알아보는 쥔 모양(공식 앞 윗면 돌리기 `pre`까지 거꾸로 친 것)이고, 공식은 `pre`를 첫
 * 덩어리로 붙인 것이다(그림 그대로 쥐고 차례대로 치면 코너 블럭이 맞는다)
 */
function collShown(p: CollPick): LlShown {
  const alg = `${p.pre} ${p.alg}`.trim();
  return {
    id: p.id,
    picture: alg,
    auf: "",
    alg,
    chunks: p.pre ? [{ moves: p.pre }, ...p.chunks] : p.chunks,
    look: collLook(p),
    grip: collGrip(p),
  };
}

const COLL_SHOWN = COLL_PICKS.map(collShown);

/**
 * ZBLL 경우의 표 꼴(`zbll-shown.ts`). 고른 공식 자료가 커서 ZBLL 열람 표·확인 화면을 열 때 `loadZbllShown`으로 불러온다
 * (docs/47 16-68). 불러오기 전에는 ZBLL 경우가 없다(단위 시험은 `zbll-sync.ts` 별칭으로 바로 만든다)
 */
let zbllShownFn: ((id: string) => LlShown | undefined) | null =
  ZBLL_SYNC?.shown ?? null;

/** ZBLL 경우의 표 꼴을 불러왔나 */
export const zbllShownReady = (): boolean => zbllShownFn !== null;

/** ZBLL 경우의 표 꼴을 불러온다(ZBLL 열람 표·확인 화면을 열 때) */
export async function loadZbllShown(): Promise<void> {
  if (zbllShownFn) return;
  const m = await import("./zbll-shown");
  zbllShownFn = m.zbllShown;
}

/**
 * 1LLL 경우의 표 꼴(`ll1-shown.ts`, 고른 공식 묶음·알아보기가 들어 OLL 표를 열 때 `loadLl1Shown`으로 불러온다, docs/47 16-73).
 * 단위 시험은 모든 묶음이 바로 있다(`ll1-sync.ts`)
 */
let ll1ShownFn: ((id: string) => LlShown) | null = null;
let ll1FormsFn: ((oll: string, ids: string[]) => Ll1SheetForm[]) | null = null;
let ll1ShownSync: Promise<void> | null = null;

/** 그 묶음의 1LLL 경우 표 꼴을 불러왔나(그림만 쓰는 「-all」 표는 1LLL 공식만 있으면 된다) */
export function ll1ShownReady(bundle: Ll1BundleKey | null): boolean {
  if (!ll1AlgsReady()) return false;
  if (bundle === null) return true;
  return ll1ShownFn !== null && ll1PicksNow(bundle) !== undefined;
}

/** 1LLL 경우의 표 꼴을 불러온다(묶음을 주면 그 묶음 고른 공식까지) */
export async function loadLl1Shown(bundle: Ll1BundleKey | null): Promise<void> {
  await loadLl1Algs();
  if (bundle === null) return;
  ll1ShownSync ??= import("./ll1-shown").then((m) => {
    ll1ShownFn = m.ll1Shown;
    ll1FormsFn = m.ll1SheetForms;
  });
  await Promise.all([ll1ShownSync, loadLl1Picks(bundle)]);
}

/**
 * 1LLL OLL 표를 코너 꼴로 나눈 칸(`ll1-shown.ts` `ll1SheetForms`, 표 꼴과 함께 불러온다). 첫 쪽에 72줄을 한 번에 펼치지 않고
 * 꼴 여섯만 보이다가 편 꼴의 줄만 그린다(docs/47 16-74)
 */
export function ll1SheetFormsOf(group: LlGroup): Ll1SheetForm[] {
  const oll = ll1Parse(group.caseIds[0] as string).oll;
  const fn = ll1FormsFn ?? LL1_SYNC?.forms;
  if (!fn) throw new Error("1LLL 표 꼴을 아직 불러오지 않음");
  return fn(oll, group.caseIds);
}

/** 1LLL 공식만으로 만든 그림 꼴(표 꼴을 불러오기 전 「-all」 표·확인 화면 결과 칸) */
function ll1Picture(id: string): LlShown | undefined {
  if (!ll1AlgsReady()) return undefined;
  const { pre, alg } = ll1Alg(id);
  const solve = `${pre} ${alg}`.trim();
  return {
    id,
    picture: solve,
    auf: "",
    alg: solve,
    chunks: [{ moves: solve }],
    look: "",
    grip: "",
  };
}

/** 표에 보이는 경우(전체 OLL·PLL 고른 것, COLL, ZBLL, 1LLL, 2단계 OLL·PLL). 없으면 undefined(ZBLL·1LLL은 불러오기 전에도) */
export function llShownById(id: string): LlShown | undefined {
  if (id.startsWith("zbll-")) return zbllShownFn?.(id);
  if (id.startsWith("ll1-")) {
    const bundle = ll1OllInfo(ll1Parse(id).oll).bundle;
    if (ll1ShownFn && ll1PicksNow(bundle)) return ll1ShownFn(id);
    if (LL1_SYNC) return LL1_SYNC.shown(id);
    return ll1Picture(id);
  }
  return (
    LL_CASES.find((x) => x.id === id) ??
    COLL_SHOWN.find((x) => x.id === id) ??
    TWO_LOOK_SHOWN.find((x) => x.id === id)
  );
}

/** PLL처럼 조각이 가는 화살표를 그리는 묶음 */
export const isPllSet = (set: string) => set === "pll" || set === "2look-pll";

/**
 * 묶음 표의 덧붙임(2단계 걸음 강): 그림 가리기(노란 십자 걸음은 엣지 블럭의 노랑만)와 표 끝 「건너뛰는 모양」 한 칸.
 * 그 걸음에서 만날 수 있는 모든 모양을 보이려고 둔다(docs/47 16-41)
 */
export function llGroupExtra(key: string): {
  mask?: MaskName;
  done?: { picture: string; name: string; note: string };
} {
  const done = TWO_LOOK_DONE[key];
  return {
    ...(key === "2look-oll-edges" ? { mask: "ll-cross" as const } : {}),
    ...(done ? { done } : {}),
  };
}

export function llCase(id: string): LlShown {
  const c = llShownById(id);
  if (!c) throw new Error(`경우 없음: ${id}`);
  return c;
}

/**
 * 경우 이름. 강 글과 같은 꼴: PLL은 「Ua퍼뮤」(사이트 자료 이름 「Ua 퍼뮤(엣지 셋 돌리기, …)」의 띄어쓰기와 괄호 풀이를 뺀
 * 것: 강 글은 공식 이름에 「퍼뮤」를 붙여 쓰고, 풀이의 「엣지 셋」은 블럭 낱말 규칙과 어긋난다), OLL은 「OLL 57」(사이트 자료
 * 이름 「H(엣지 둘 뒤집힘)」 등은 「모양」 없는 H와 블럭 없는 엣지를 써서 강 글의 번호로 부른다. 자료 이름은 Cubie 공식
 * 연습과 함께 쓰여 그대로 둔다)
 */
export function llCaseName(set: LlSet, id: string): string {
  if (set === "oll") return `OLL ${id.slice(4)}`;
  if (set === "coll") return COLL_PICKS.find((p) => p.id === id)?.name ?? id;
  if (set === "zbll")
    return zbllCatalog().cases.find((c) => c.id === id)?.name ?? id;
  if (set === "1lll") return ll1Name(id);
  if (set === "2look-oll" || set === "2look-pll") return twoLookCaseName(id);
  const name = LL_SET_CASES[set].find((c) => c.id === id)?.name ?? id;
  return name.replace(/\s*\(.*\)$/, "").replace(/ 퍼뮤$/, "퍼뮤");
}

/**
 * 표에 그리는 모양: 맞춘 큐브를 흰 면 아래로(z2) 쥐고 그림 공식의 거꾸로, 그다음 쥐는 법대로 윗면 돌리기. 그래서 그림
 * 그대로 쥐고 고른 공식을 치면 된다(PLL은 공식 뒤 윗면 돌리기가 남을 수 있다). 그림 공식 안 큐브 돌리기(PLL V의 y)는
 * 공식 모음 그림과 같이 상쇄한다(`solvedBySetup`, docs/47 16-85)
 */
export function llShownState(c: Pick<LlShown, "picture" | "auf">): PuzzleState {
  return applyMoves(3, solvedCube(3), [
    ...parseMoves(3, "z2"),
    ...solvedBySetup(3, c.picture),
    ...parseMoves(3, c.auf),
  ]);
}

function doneText(key: string): string[] {
  const done = llGroupExtra(key).done;
  return done ? [done.name, done.note] : [];
}

/** 표 한 줄에 보이는 글 */
export interface LlRow {
  id: string;
  look: string;
  grip: string;
}

/** 머리 글과 줄들: 모든 줄에 같은 문장은 머리에 한 번만 두고 줄에서 뺀다 */
export interface LlRowBlock {
  head: string;
  rows: LlRow[];
}

/** 문장으로 나누기(문장은 마침표로 끝난다, 고정 규칙 3절) */
const sentencesOf = (t: string): string[] =>
  t
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== "");

/**
 * 표 줄 묶음의 머리와 줄(docs/47 16-82). 쥐는 법(COLL 모양·1LLL OLL·G퍼뮤 넷)과 코너 꼴 글(1LLL)처럼 묶음의 모든 줄에
 * 같은 문장은 머리에 한 번 두고 줄에는 다른 점만 남긴다. 경우 자료가 준 머리 문장(`head`, 기준 스티커 이름)도 머리로
 * 올린다. `known`은 바깥 머리에 이미 있는 문장이라 이 머리와 줄 모두에서 뺀다. 줄이 하나뿐이면 그대로다
 */
export function llRowBlock(ids: string[], known: string[] = []): LlRowBlock {
  const cases = ids.map(llCase);
  const split = cases.map((c) => ({
    look: sentencesOf(c.rowLook ?? c.look),
    grip: sentencesOf(c.grip),
  }));
  const heads = [...new Set(cases.map((c) => c.head ?? ""))];
  const own = heads.length === 1 && heads[0] !== "" ? [heads[0] as string] : [];
  const common =
    ids.length < 2
      ? []
      : [
          ...new Set(
            (split[0] ? [...split[0].look, ...split[0].grip] : []).filter((s) =>
              split.every((r) => [...r.look, ...r.grip].includes(s)),
            ),
          ),
        ];
  // 머리로 올린 문장이 없으면 경우 자료의 앞말을 줄에서 빼지 않는다(줄 하나만 봐도 뜻을 알게)
  const shortRows = own.length > 0;
  const drop = new Set([...common, ...known]);
  const keep = (ss: string[]) => ss.filter((s) => !drop.has(s)).join(" ");
  return {
    head: [...own, ...common].filter((s) => !known.includes(s)).join(" "),
    rows: cases.map((c, i) => ({
      id: c.id,
      look: shortRows ? keep(split[i]?.look ?? []) : keep(sentencesOf(c.look)),
      grip: keep(split[i]?.grip ?? []),
    })),
  };
}

/** 1LLL OLL 표의 코너 꼴 칸 하나: 꼴 이름·꼴 머리(그 꼴의 코너 블럭 스티커 글)·줄 */
export interface Ll1FormBlock extends LlRowBlock {
  name: string;
}

/**
 * 묶음 표 하나의 배치: 묶음 머리(쥐는 법·기준 스티커 등 모든 줄에 같은 것)와 줄. 1LLL은 코너 꼴 칸마다 꼴 머리를 한 번
 * 더 둔다(꼴 이름은 칸 제목에 있어 「코너 꼴은 「…」이에요.」는 뺀다)
 */
export function llSheetBlock(g: LlGroup): {
  head: string;
  rows: LlRow[];
  forms?: Ll1FormBlock[];
} {
  const top = llRowBlock(g.caseIds);
  if (g.set !== "1lll") return top;
  // 기준 스티커 문장(경우 자료의 `head`)은 묶음 머리가 아니라 꼴 칸 머리에 둔다: 칸 머리는 표를 내려도 위에 붙어 있어
  // 줄의 「기준과 같은 색…」을 한 줄만 보는 사람도 읽는다(코너 꼴 글도 기준으로 말한다)
  const ref = llCase(g.caseIds[0] as string).head ?? "";
  const known = sentencesOf(top.head).filter((s) => s !== ref);
  return {
    head: known.join(" "),
    rows: [],
    forms: ll1SheetFormsOf(g).map((f) => {
      const b = llRowBlock(f.ids, [
        ...known,
        `코너 꼴은 ${copula(`「${f.name}」`)}.`,
      ]);
      return { name: f.name, ...b };
    }),
  };
}

/** 표의 글(용어 순서 시험용): 화면에 보이는 차례대로 묶음 이름·머리, 경우마다 이름·알아보는 법·쥐는 법 */
export function llSheetText(name: LlSheetName): string {
  const { set, groups } = llSheetGroups(name);
  const rows = (rs: LlRow[]) =>
    rs.flatMap((r) => [llCaseName(set, r.id), r.look, r.grip]);
  return groups
    .flatMap((g) => {
      if (isLlOverview(name)) return [g.label];
      const b = llSheetBlock(g);
      return [
        g.label,
        b.head,
        ...(b.forms ?? []).flatMap((f) => [f.name, f.head, ...rows(f.rows)]),
        ...rows(b.rows),
        ...(set === "1lll" ? [] : doneText(g.key)),
      ];
    })
    .filter((t) => t !== "")
    .join("\n");
}
