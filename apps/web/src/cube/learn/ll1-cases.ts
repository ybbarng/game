// 1LLL 가운데 ZBLL을 알면 남는 3,422경우(엣지 블럭이 하나라도 뒤집힌 경우)의 묶음·이름(docs/59 4절, docs/47 16-72).
//
// 묶음 = CFOP 전체 OLL 강 묶음(`LL_LESSONS`의 OLL 강, 엣지가 다 위를 보는 강은 ZBLL이라 뺀다) 일곱. 묶음 안은 OLL 경우마다
// 나누고, 경우는 「그 OLL 강 쥔 모양에서 사이트 OLL 공식을 쳤다면 남았을 PLL」로 부른다(ZBLL이 「COLL 공식을 쳤다면 남았을
// 엣지 꼴」로 부르는 것과 같은 규칙). 같은 PLL이 윗면 돌리기만 다르게 남는 경우는 PLL 공식 앞 윗면 돌리기로 가른다:
// 「OLL 33 + U' + Ua퍼뮤」 = OLL 33 공식 → U' → Ua퍼뮤 공식(→ 끝 윗면 돌리기). 이 이름이 곧 미리 읽기 대안이다.
// OLL 공식만으로 다 맞는 경우(윗면 돌리기만 남음)는 「OLL 33 + PLL 없음」.
// 이름 꼴은 HQ가 정할 후보다(docs/59 5절).
//
// 쥔 모양(`held`): 그 OLL 강 쥐는 법대로 쥔 상태(그림 모양 + `auf`와 같은 방향 무늬). 이 상태에서 OLL 공식을 바로 친다.
// 방향 무늬가 대칭인 OLL(1·20·55·56·57)은 쥐는 방향이 둘·넷이라, 공식 앞 윗면 돌리기 「없음·U·U'·U2」 차례로 첫 것을 쓴다.
import { LL_HOLDS, LL_LESSONS, LL_PICKS, type UpTurn } from "./full-ll-picks";
import {
  allLlCases,
  edgesOriented,
  LL_SOLVED,
  type Ll,
  llInverse,
  llKey,
  llMul,
  llOfAlg,
} from "./ll-cases";

/** 1LLL 묶음 일곱(docs/59 4-1 차례) */
export const LL1_BUNDLES = [
  { key: "oll-dot", short: "dot" },
  { key: "oll-tscw", short: "tscw" },
  { key: "oll-ccp", short: "ccp" },
  { key: "oll-ifish", short: "ifish" },
  { key: "oll-knight", short: "knight" },
  { key: "oll-l", short: "l" },
  { key: "oll-bolt", short: "bolt" },
] as const;
export type Ll1BundleKey = (typeof LL1_BUNDLES)[number]["key"];

export const bundleTitle = (key: Ll1BundleKey): string =>
  (LL_LESSONS.find((l) => l.key === key)?.title ?? key).replace(/^OLL: /, "");

export const TURNS: UpTurn[] = ["", "U", "U'", "U2"];
const U1 = llOfAlg("U");
const turnLl = (t: UpTurn): Ll =>
  t === ""
    ? LL_SOLVED
    : t === "U"
      ? U1
      : t === "U2"
        ? llMul(U1, U1)
        : llMul(llMul(U1, U1), U1);
const TURN_LL = TURNS.map(turnLl);
const TURN_ID: Record<UpTurn, string> = {
  "": "0",
  U: "u",
  "U'": "ui",
  U2: "u2",
};

export const orientOf = (a: Ll): string => `${a.co.join("")}${a.eo.join("")}`;
const isSolved = (a: Ll) => llKey(a) === llKey(LL_SOLVED);

/** 「pll-ua」 → 「Ua퍼뮤」 */
export const pllName = (id: string): string => {
  const s = id.replace(/^pll-/, "");
  return `${s[0]?.toUpperCase()}${s.slice(1)}퍼뮤`;
};
/** 「oll-33」 → 「OLL 33」 */
export const ollName = (id: string): string => id.replace("oll-", "OLL ");

export interface Ll1Oll {
  id: string;
  bundle: Ll1BundleKey;
  /** 쥔 모양의 방향 무늬(코너 넷·엣지 넷) */
  orient: string;
  /** 쥐는 방향이 여럿인가(방향 무늬가 윗면 돌리기로 겹침) */
  views: number;
  caseIds: string[];
}

export interface Ll1Case {
  /** 「ll1-o33-ua-ui」: OLL 번호 + 남는 PLL + 그 PLL 공식 앞 윗면 돌리기(0·u·ui·u2) */
  id: string;
  oll: string;
  bundle: Ll1BundleKey;
  /** 「OLL 33 + U' + Ua퍼뮤」 */
  name: string;
  /** OLL 공식을 친 뒤 남는 PLL(없으면 null) */
  pll: string | null;
  /** 그 PLL 공식 앞 윗면 돌리기 */
  pllPre: UpTurn;
  /** PLL 공식 뒤 윗면 돌리기(PLL이 없으면 OLL 공식 뒤) */
  after: UpTurn;
  /** OLL 강 쥔 모양에서의 상태 */
  held: Ll;
  /** 경우 열쇠(ll-cases `caseKey`) */
  key: string;
}

let catalog: { olls: Ll1Oll[]; cases: Ll1Case[] } | null = null;

/** 3,422경우(묶음 차례 → OLL 강 차례 → PLL 강 차례 → 윗면 돌리기 차례) */
export function ll1Catalog(): { olls: Ll1Oll[]; cases: Ll1Case[] } {
  if (catalog) return catalog;
  const pllPicks = LL_PICKS.filter((p) => p.id.startsWith("pll-")).map((p) => ({
    id: p.id,
    eff: llOfAlg(p.alg),
  }));
  // 쥔 방향 무늬 → OLL
  const ollOf = new Map<string, { id: string; bundle: Ll1BundleKey }>();
  const olls: Ll1Oll[] = [];
  for (const b of LL1_BUNDLES)
    for (const p of LL_PICKS.filter((x) => x.lesson === b.key)) {
      const hold = LL_HOLDS[p.id];
      if (!hold) throw new Error(`쥐는 법 없음: ${p.id}`);
      const pic = llInverse(llOfAlg(p.picture));
      const grip = llMul(pic, turnLl(hold.auf));
      const orient = orientOf(grip);
      const views = TURN_LL.filter(
        (u) => orientOf(llMul(grip, u)) === orient,
      ).length;
      ollOf.set(orient, { id: p.id, bundle: b.key });
      olls.push({ id: p.id, bundle: b.key, orient, views, caseIds: [] });
    }
  const pllOrder = (id: string | null) =>
    id === null ? -1 : pllPicks.findIndex((p) => p.id === id);
  const cases: Ll1Case[] = [];
  for (const [key, x] of allLlCases()) {
    if (edgesOriented(x)) continue;
    // 쥐는 법대로 쥘 윗면 돌리기
    let held: Ll | null = null;
    let o: { id: string; bundle: Ll1BundleKey } | undefined;
    for (const u of TURN_LL) {
      const s = llMul(x, u);
      o = ollOf.get(orientOf(s));
      if (o) {
        held = s;
        break;
      }
    }
    if (!held || !o) throw new Error(`OLL 강에 없는 방향 무늬: ${key}`);
    const pickAlg = LL_PICKS.find((p) => p.id === o.id)?.alg as string;
    const P = llMul(held, llOfAlg(pickAlg));
    let found: { pll: string | null; pre: UpTurn; after: UpTurn } | null = null;
    for (let d = 0; d < 4 && !found; d++)
      if (isSolved(llMul(P, TURN_LL[d] as Ll)))
        found = { pll: null, pre: "", after: TURNS[d] as UpTurn };
    for (const p of pllPicks) {
      if (found) break;
      for (let c = 0; c < 4 && !found; c++)
        for (let d = 0; d < 4 && !found; d++)
          if (
            isSolved(
              llMul(llMul(llMul(P, TURN_LL[c] as Ll), p.eff), TURN_LL[d] as Ll),
            )
          )
            found = {
              pll: p.id,
              pre: TURNS[c] as UpTurn,
              after: TURNS[d] as UpTurn,
            };
    }
    if (!found) throw new Error(`OLL 뒤 PLL을 못 찾음: ${key}`);
    const num = o.id.replace("oll-", "");
    const pllPart = found.pll ? pllName(found.pll) : "PLL 없음";
    cases.push({
      id: `ll1-o${num}-${found.pll ? found.pll.replace("pll-", "") : "skip"}${found.pll ? `-${TURN_ID[found.pre]}` : ""}`,
      oll: o.id,
      bundle: o.bundle,
      name: `${ollName(o.id)} + ${found.pre ? `${found.pre} + ` : ""}${pllPart}`,
      pll: found.pll,
      pllPre: found.pre,
      after: found.after,
      held,
      key,
    });
  }
  const ollIndex = new Map(olls.map((o, i) => [o.id, i]));
  cases.sort(
    (a, b) =>
      (ollIndex.get(a.oll) as number) - (ollIndex.get(b.oll) as number) ||
      pllOrder(a.pll) - pllOrder(b.pll) ||
      TURNS.indexOf(a.pllPre) - TURNS.indexOf(b.pllPre),
  );
  for (const c of cases) olls.find((o) => o.id === c.oll)?.caseIds.push(c.id);
  catalog = { olls, cases };
  return catalog;
}

/** 묶음 하나의 경우 */
export const ll1BundleCases = (bundle: Ll1BundleKey): Ll1Case[] =>
  ll1Catalog().cases.filter((c) => c.bundle === bundle);
