// ZBLL 묶음 안 12경우를 가르는 두 체계를 엔진으로 만들어 견준다(docs/59 3-2절 2번, docs/47 16-66).
//
// 둘 다 COLL 강 쥔 모양(묶음마다 코너 블럭이 같은 자리)에서 엣지 블럭 둘의 자리를 알아내면 나머지 둘은 저절로 정해진다
// (코너 자리가 정해지면 엣지 자리의 짝·홀도 정해지니 12 = 4 × 3).
// - BH 꼴(Baum-Harris, [Z2]·[R1]): 위-앞 엣지 블럭의 앞 스티커(「앞면 가운데」)와 위-오른쪽 엣지 블럭의 오른쪽 스티커(「오른쪽
//   면 가운데」)를 위-앞-오른쪽 코너 블럭의 옆 스티커와 견준다. 보는 스티커가 늘 앞면·오른쪽 면 윗줄에 있다.
// - Tran 꼴([R1]): 기준 스티커(여기서는 앞면·오른쪽 면 윗줄 끝 가운데 노랗지 않은 첫 스티커)와 같은 색인 엣지 블럭과 맞은편
//   색인 엣지 블럭이 어느 옆(앞·오른쪽·뒤·왼쪽)에 있는지 본다. 찾는 엣지 블럭이 뒤·왼쪽에 있으면 거울 판이나 기울여 봐야 한다.
import { cubieToFacelets, faceletsToCubie } from "@game/cube-solver";
import type { End } from "./coll-picks";
import { type Ll, zbllCatalog } from "./ll-cases";

export type EdgeSide = "f" | "r" | "b" | "l";
/** 옆면 윗줄 끝 스티커 번호(면 U R F D L B 차례, coll-picks `ENDS`와 같은 자리). 가운데는 앞 19·오른쪽 10·뒤 46·왼쪽 37 */
const END_AT: Record<End, number> = {
  앞왼: 18,
  앞오: 20,
  오앞: 9,
  오뒤: 11,
  뒤오: 45,
  뒤왼: 47,
  왼뒤: 36,
  왼앞: 38,
};
/** 기본 보기(앞면·오른쪽 면)에서 보이는 윗줄 끝 */
export const FRONT_ENDS: End[] = ["앞왼", "앞오", "오앞", "오뒤"];
const OPP: Record<string, string> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};

/** 쥔 모양의 옆면 윗줄 스티커 색(글자는 맞춘 큐브에서 그 색이 있던 면, 위 층 색은 「U」) */
export function topRowColors(held: Ll): {
  edge: Record<EdgeSide, string>;
  end: Record<End, string>;
} {
  const f = cubieToFacelets({
    cp: [...held.cp, 4, 5, 6, 7],
    co: [...held.co, 0, 0, 0, 0],
    ep: [...held.ep, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [...held.eo, 0, 0, 0, 0, 0, 0, 0, 0],
  });
  // 되읽어 같은 상태인지(스티커 자리 표가 맞는지) 확인한다
  const back = faceletsToCubie(f);
  if (back.cp.slice(0, 4).join() !== held.cp.join())
    throw new Error("스티커 자리 표가 맞지 않음");
  const at = (i: number) => f[i] as string;
  return {
    edge: { f: at(19), r: at(10), b: at(46), l: at(37) },
    end: Object.fromEntries(
      Object.entries(END_AT).map(([k, i]) => [k, at(i)]),
    ) as Record<End, string>,
  };
}

/** BH 꼴 열쇠: 앞면 가운데·오른쪽 면 가운데 색 */
export const bhKey = (held: Ll): string => {
  const { edge } = topRowColors(held);
  return `${edge.f}${edge.r}`;
};

/** Tran 꼴 기준 스티커: 앞면·오른쪽 면 윗줄 끝 가운데 노랗지 않은 첫 스티커(묶음 안에서 같다) */
export const tranRef = (held: Ll): End => {
  const { end } = topRowColors(held);
  const r = FRONT_ENDS.find((e) => end[e] !== "U");
  if (!r) throw new Error("기준 스티커 없음");
  return r;
};
/** Tran 꼴 열쇠: 기준 색 엣지 블럭의 옆과 맞은편 색 엣지 블럭의 옆 */
export function tranFind(
  held: Ll,
  ref: End,
): { same: EdgeSide; opp: EdgeSide } {
  const { edge, end } = topRowColors(held);
  const c = end[ref];
  const sides: EdgeSide[] = ["f", "r", "b", "l"];
  const same = sides.find((s) => edge[s] === c) as EdgeSide;
  const opp = sides.find((s) => edge[s] === OPP[c as string]) as EdgeSide;
  return { same, opp };
}

/** 앞면·오른쪽 면 윗줄 끝 가운데 이 색(이나 맞은편 색)인 노랗지 않은 스티커가 있나: 글로 「○○ 끝과 같은 색」이라 부를 수 있나 */
function nameable(color: string, end: Record<End, string>): boolean {
  return FRONT_ENDS.some(
    (e) => end[e] !== "U" && (end[e] === color || OPP[end[e]] === color),
  );
}

/**
 * BH 꼴을 글로 닫을 수 있나: 앞면·오른쪽 면 윗줄의 보이는 스티커끼리 「같은 색·맞은편 색·둘 다 아님」 세 갈래만으로
 * 묶음 안 다른 경우와 갈리는지(엣지 스티커 둘을 노랗지 않은 끝 스티커와 서로에 견준다)
 */
export function bhPattern(held: Ll): string {
  const { edge, end } = topRowColors(held);
  const refs = FRONT_ENDS.filter((e) => end[e] !== "U").map((e) => end[e]);
  const rel = (a: string, b: string) =>
    a === b ? "s" : OPP[a] === b ? "o" : "x";
  return [
    ...[edge.f, edge.r].flatMap((c) => refs.map((r) => rel(c, r))),
    rel(edge.f, edge.r),
  ].join("");
}

export interface RecogStats {
  /** 묶음 안 12(8)를 모두 가르는 묶음 수(40이면 모두) */
  groupsSeparated: number;
  /** 보이는 스티커끼리 「같은 색·맞은편 색·둘 다 아님」만으로 글을 닫을 수 있는 묶음 수 */
  closedGroups: number;
  /** 경우마다 보는 스티커 수(기준 포함) 평균 */
  stickersAverage: number;
  /** 앞면·오른쪽 면 윗줄만 보고 끝나는 경우 수(거울 판·기울여 보기 없이) */
  frontOnly: number;
  /** 보는 엣지 스티커를 앞면·오른쪽 면 윗줄 끝 스티커와 견줘 「○○ 끝과 같은(맞은편) 색」으로 부를 수 있는 경우 수 */
  nameable: number;
  cases: number;
}

/** 두 체계를 ZBLL 472경우에 견준 숫자 */
export function compareRecog(): { bh: RecogStats; tran: RecogStats } {
  const { groups, cases } = zbllCatalog();
  const byId = new Map(cases.map((c) => [c.id, c]));
  const bh: RecogStats = {
    groupsSeparated: 0,
    closedGroups: 0,
    stickersAverage: 0,
    frontOnly: 0,
    nameable: 0,
    cases: cases.length,
  };
  const tran: RecogStats = { ...bh };
  let bhStickers = 0;
  let tranStickers = 0;
  for (const g of groups) {
    const held = g.caseIds.map((id) => byId.get(id)?.held as Ll);
    if (new Set(held.map(bhKey)).size === held.length) bh.groupsSeparated++;
    if (new Set(held.map(bhPattern)).size === held.length) bh.closedGroups++;
    const ref = tranRef(held[0] as Ll);
    const keys = held.map((h) => {
      const t = tranFind(h, ref);
      return `${t.same}${t.opp}`;
    });
    if (new Set(keys).size === held.length) {
      tran.groupsSeparated++;
      // Tran은 기준 색과 「같은 색·맞은편 색」인 엣지 블럭 자리로 말하니 가르면 글도 닫힌다
      tran.closedGroups++;
    }
    for (const h of held) {
      const { edge, end } = topRowColors(h);
      // BH: 엣지 스티커 둘 + 그와 견줄 코너 스티커 둘, 늘 앞·오른쪽
      bhStickers += 4;
      bh.frontOnly++;
      if (nameable(edge.f, end) && nameable(edge.r, end)) bh.nameable++;
      // Tran: 기준 하나 + 앞·오른쪽·뒤·왼쪽 차례로 훑어 둘을 찾을 때까지
      const t = tranFind(h, ref);
      const order: EdgeSide[] = ["f", "r", "b", "l"];
      const last = Math.max(order.indexOf(t.same), order.indexOf(t.opp));
      tranStickers += 1 + Math.min(last + 1, 3);
      const front = (s: EdgeSide) => s === "f" || s === "r";
      if (front(t.same) && front(t.opp)) tran.frontOnly++;
      tran.nameable++;
    }
  }
  bh.stickersAverage = +(bhStickers / cases.length).toFixed(2);
  tran.stickersAverage = +(tranStickers / cases.length).toFixed(2);
  return { bh, tran };
}
