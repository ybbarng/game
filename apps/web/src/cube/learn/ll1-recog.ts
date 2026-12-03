// 1LLL 3,422경우의 알아보는 조건(docs/59 4절, docs/47 16-70). 1LLL 알아보기 체계를 정리한 자료가 없어(docs/59 8절) ZBLL에서
// 고른 Tran 꼴(3-5절)처럼 「기준 스티커와 같은 색·맞은편 색」만으로 닫히는 조건을 엔진으로 찾는다.
//
// 1. OLL 모양으로 그 OLL 강처럼 쥔다(노란 스티커 자리가 정해진다).
// 2. 기준 스티커: 정한 차례(`SCAN`, 앞면·오른쪽 면 윗줄 끝 → 가운데 → 윗면 → 왼쪽 면·뒷면) 가운데 노랗지 않은 첫 스티커.
//    OLL 모양마다 같다.
// 3. 조건: 「이 스티커가 기준과 같은 색」·「이 스티커가 기준과 맞은편 색」 몇 개. 같은 OLL 모양의 다른 경우는 어느 방향으로
//    쥐어도(방향 무늬가 대칭이면 쥐는 방향이 여럿) 조건 가운데 하나가 맞지 않는다. 조건은 차례대로 가장 많이 가르는 것을
//    고르고, 하나라도 빼면 다른 경우와 헷갈리는 것만 남긴다.
// 이렇게 늘 닫힌다: 기준 색·맞은편 색 스티커(기준 말고 다섯)의 자리를 모두 알면 코너 블럭 넷은 어느 스티커가 기준 색인지로,
// 엣지 블럭은 두 색과 짝·홀로 모두 정해진다. 시험(`ll1-recog.test.ts`)이 3,422경우 모두를 엔진으로 본다.
import { cubieToFacelets } from "@game/cube-solver";
import { subj, wa } from "@/lib/josa";
import { LL_SOLVED, type Ll, llMul, llOfAlg } from "./ll-cases";
import { type Ll1Case, ll1Catalog, orientOf } from "./ll1-cases";

/** 위 층 스티커 번호(면 U R F D L B 차례) → 이름 */
export const STICKER_NAME: Record<number, string> = {
  0: "윗면 뒤-왼쪽 스티커",
  1: "윗면 뒤 스티커",
  2: "윗면 뒤-오른쪽 스티커",
  3: "윗면 왼쪽 스티커",
  5: "윗면 오른쪽 스티커",
  6: "윗면 앞-왼쪽 스티커",
  7: "윗면 앞 스티커",
  8: "윗면 앞-오른쪽 스티커",
  9: "오른쪽 면 앞쪽 끝",
  10: "오른쪽 면 가운데",
  11: "오른쪽 면 뒤쪽 끝",
  18: "앞면 왼쪽 끝",
  19: "앞면 가운데",
  20: "앞면 오른쪽 끝",
  36: "왼쪽 면 뒤쪽 끝",
  37: "왼쪽 면 가운데",
  38: "왼쪽 면 앞쪽 끝",
  45: "뒷면 오른쪽 끝",
  46: "뒷면 가운데",
  47: "뒷면 왼쪽 끝",
};
/** 기준을 고르고 조건이 같은 값으로 가를 때 앞에 두는 차례(보기 쉬운 곳 먼저) */
export const SCAN = [
  20, 18, 9, 11, 19, 10, 8, 6, 2, 0, 7, 5, 3, 1, 38, 36, 37, 45, 47, 46,
];
/** 앞에서 비스듬히 보면 보이는 스티커(윗면·앞면·오른쪽 면) */
export const FRONT_VIEW = new Set([
  0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20,
]);
const OPP: Record<string, string> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};

/** 쥔 모양의 스티커 글자(맞춘 큐브에서 그 색이 있던 면, 위 층 색은 「U」) */
export function facelets(held: Ll): string {
  return cubieToFacelets({
    cp: [...held.cp, 4, 5, 6, 7],
    co: [...held.co, 0, 0, 0, 0],
    ep: [...held.ep, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [...held.eo, 0, 0, 0, 0, 0, 0, 0, 0],
  });
}

export interface Ll1Look {
  /** 기준 스티커 */
  ref: number;
  /** 기준과 같은 색인 스티커 */
  same: number[];
  /** 기준과 맞은편 색인 스티커 */
  opp: number[];
}

/** 조건이 이 보기(스티커 글자)에서 맞나 */
export function lookHolds(look: Ll1Look, f: string): boolean {
  const c = f[look.ref] as string;
  if (c === "U") return false;
  return (
    look.same.every((s) => f[s] === c) && look.opp.every((s) => f[s] === OPP[c])
  );
}

const U1 = llOfAlg("U");
const TURN_LL: Ll[] = [LL_SOLVED, U1, llMul(U1, U1), llMul(llMul(U1, U1), U1)];
/** 그 OLL 강처럼 쥘 수 있는 보기(방향 무늬가 대칭이면 둘·넷) */
export function gripViews(c: Ll1Case): Ll[] {
  const o = orientOf(c.held);
  return TURN_LL.map((u) => llMul(c.held, u)).filter((v) => orientOf(v) === o);
}

let rules: Map<string, Ll1Look> | null = null;

/** OLL 모양 하나의 경우마다 조건(쥔 모양 `held` 기준) */
function rulesForOll(cases: Ll1Case[]): Map<string, Ll1Look> {
  const views = cases.map((c) => ({
    c,
    f: facelets(c.held),
    others: gripViews(c).map(facelets),
  }));
  const f0 = views[0]?.f as string;
  const ref = SCAN.find((s) => f0[s] !== "U");
  if (ref === undefined) throw new Error("기준 스티커 없음");
  const out = new Map<string, Ll1Look>();
  for (const me of views) {
    if (me.f[ref] === "U") throw new Error(`기준 자리가 노랑: ${me.c.id}`);
    const rc = me.f[ref] as string;
    const facts = SCAN.filter(
      (s) => s !== ref && (me.f[s] === rc || me.f[s] === OPP[rc]),
    );
    const factHolds = (s: number, f: string) => {
      const c = f[ref] as string;
      return me.f[s] === rc ? f[s] === c : f[s] === OPP[c];
    };
    // 가려야 할 보기: 다른 경우의 모든 쥔 보기
    let left = views
      .filter((v) => v !== me)
      .flatMap((v) => v.others)
      .filter((f) => f[ref] !== "U");
    const chosen: number[] = [];
    while (left.length > 0) {
      let best = -1;
      let bestCut = 0;
      for (const s of facts) {
        if (chosen.includes(s)) continue;
        const cut = left.filter((f) => !factHolds(s, f)).length;
        if (cut > bestCut) {
          best = s;
          bestCut = cut;
        }
      }
      if (best < 0) throw new Error(`조건으로 닫히지 않음: ${me.c.id}`);
      chosen.push(best);
      left = left.filter((f) => factHolds(best, f));
    }
    // 빼도 되는 조건은 뺀다(늦게 고른 것부터 본다)
    const all = views
      .filter((v) => v !== me)
      .flatMap((v) => v.others)
      .filter((f) => f[ref] !== "U");
    for (const s of [...chosen].reverse()) {
      const rest = chosen.filter((x) => x !== s);
      if (all.every((f) => rest.some((x) => !factHolds(x, f))))
        chosen.splice(chosen.indexOf(s), 1);
    }
    const sorted = SCAN.filter((s) => chosen.includes(s));
    out.set(me.c.id, {
      ref,
      same: sorted.filter((s) => me.f[s] === rc),
      opp: sorted.filter((s) => me.f[s] === OPP[rc]),
    });
  }
  return out;
}

/** 3,422경우의 알아보는 조건 */
export function ll1Looks(): Map<string, Ll1Look> {
  if (rules) return rules;
  const { olls, cases } = ll1Catalog();
  const byId = new Map(cases.map((c) => [c.id, c]));
  const m = new Map<string, Ll1Look>();
  for (const o of olls)
    for (const [id, r] of rulesForOll(
      o.caseIds.map((id) => byId.get(id) as Ll1Case),
    ))
      m.set(id, r);
  rules = m;
  return m;
}

/** 「A」, 「A와 B」, 「A, B와 C」 */
const list = (xs: string[]): string =>
  xs.length <= 1
    ? (xs[0] ?? "")
    : `${xs
        .slice(0, -2)
        .map((x) => `${x}, `)
        .join("")}${wa(xs[xs.length - 2] as string)} ${xs[xs.length - 1]}`;

/** 알아보는 글(OLL 강 쥔 모양에서) */
export function lookText(look: Ll1Look): string {
  const ref = STICKER_NAME[look.ref] as string;
  const name = (s: number) => STICKER_NAME[s] as string;
  const out: string[] = [];
  if (look.same.length > 0)
    out.push(`${subj(list(look.same.map(name)))} ${wa(ref)} 같은 색이에요.`);
  if (look.opp.length > 0)
    out.push(`${subj(list(look.opp.map(name)))} ${wa(ref)} 맞은편 색이에요.`);
  if (out.length === 0) out.push("이 OLL 모양에서는 이 경우뿐이에요.");
  return out.join(" ");
}
