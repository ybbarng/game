// 1LLL 가운데 ZBLL을 알면 남는 3,422경우의 고른 공식(docs/59 4-2절, docs/47 16-72). 고르기는 scripts/ll1-picks.mjs가 하고
// (입력은 공식 후보 ll1-candidates/*.json), 여기는 그 결과(ll1-picks/<묶음>.json)를 묶음 강·열람 표를 열 때만 불러온다
// (묶음 일곱이 따로 쪼개져 번들에 한꺼번에 들지 않는다).
//
// kind
// - combo: 앞에서 배운 공식(2단계 OLL·PLL, COLL, CFOP 전체 OLL·PLL, ZBLL 고른 공식)과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로 이은 것.
//   `refs`가 근거(이름 풀이는 zbll-known.ts `refAlg`·`refName`). 1LLL은 CFOP 학습자라 전체 OLL·PLL도 쓴다(HQ 결정 2026-12-03).
// - pair: 무리 안 다른 경우(`from`)의 공식을 거꾸로·거울로 친 것.
// - new: 새로 외울 공식(엔진 탐색 후보를 사람이 치는 꼴로 옮겨 적은 것, 앞에서 배운 공식을 감싼 것 가운데 외우기 좋은 것).
// 모든 공식은 모든 면 돌리기 최단(탐색 예산을 넘은 무리는 하한) + 4수 안이고 B·D 면을 쓰지 않는다(시험 `ll1-picks.test.ts`).
//
// 미리 읽기 대안(`ll1Preview`): 그 OLL 공식을 치기 전에 뒤에 올 PLL을 알아보고 「OLL 공식 → 윗면 돌리기 → PLL 공식」으로
// 친다. 경우 이름(`ll1-cases.ts`)이 곧 이 차례다.
import { obj } from "@/lib/josa";
import { LL_PICKS, type UpTurn } from "./full-ll-picks";
import { keepsCenters } from "./ll-cases";
import type { Ll1BundleKey, Ll1Case } from "./ll1-cases";
import { ollName, pllName } from "./ll1-cases";
import { LL1_DATA_SYNC } from "./ll1-data-sync";
import stats from "./ll1-picks/stats.json" with { type: "json" };
import { type AlgChunk, chunkAlg } from "./zbll-chunks";
import { htm, refAlg, refName } from "./zbll-known";
import type { PairRelation } from "./zbll-picks";

export type Ll1PickKind = "combo" | "pair" | "new";

export interface Ll1Pick {
  kind: Ll1PickKind;
  alg: string;
  /** OLL 강 쥔 모양에서 공식 앞에 칠 윗면 돌리기 */
  pre: "" | "U" | "U2" | "U'";
  /** 수(반 바퀴·두 층 돌리기 한 수, M 두 수) */
  len: number;
  /** 모든 면 돌리기 최단(탐색 예산을 넘은 무리는 null) */
  opt: number | null;
  /** opt가 null일 때 하한 */
  lb?: number;
  refs?: string;
  from?: [string, PairRelation];
  /** new: 어디서 왔나(탐색한 수 묶음, 「+」는 후보 늘리기, wrap은 감싼 꼴, combo는 무리 일부에만 있던 이어 치기) */
  source?: string;
}

interface BundleFile {
  cases: Record<string, Ll1Pick>;
}

const LOADERS: Record<Ll1BundleKey, () => Promise<{ default: unknown }>> = {
  "oll-dot": () => import("./ll1-picks/dot.json"),
  "oll-tscw": () => import("./ll1-picks/tscw.json"),
  "oll-ccp": () => import("./ll1-picks/ccp.json"),
  "oll-ifish": () => import("./ll1-picks/ifish.json"),
  "oll-knight": () => import("./ll1-picks/knight.json"),
  "oll-l": () => import("./ll1-picks/l.json"),
  "oll-bolt": () => import("./ll1-picks/bolt.json"),
};

const loaded = new Map<Ll1BundleKey, Record<string, Ll1Pick>>();

/** 묶음 하나의 고른 공식(경우 id → 공식) */
export async function loadLl1Picks(
  bundle: Ll1BundleKey,
): Promise<Record<string, Ll1Pick>> {
  const hit = ll1PicksNow(bundle);
  if (hit) return hit;
  const m = await LOADERS[bundle]();
  const cases = (m.default as BundleFile).cases;
  loaded.set(bundle, cases);
  return cases;
}

/** 이미 불러온 묶음의 고른 공식(단위 시험은 늘 있다, `ll1-data-sync.ts`) */
export function ll1PicksNow(
  bundle: Ll1BundleKey,
): Record<string, Ll1Pick> | undefined {
  return loaded.get(bundle) ?? LL1_DATA_SYNC?.picks[bundle];
}

/** 불러온 묶음에서 경우 하나의 고른 공식 */
export function ll1Pick(bundle: Ll1BundleKey, id: string): Ll1Pick {
  const p = ll1PicksNow(bundle)?.[id];
  if (!p) throw new Error(`고른 공식 없음(불러오기 전이거나 모르는 id): ${id}`);
  return p;
}

export const LL1_PICK_STATS = stats;

/** 덩어리: 이어 치기는 근거 차례대로, 그 밖은 앞에서 배운 공식(CFOP 범위) 조각으로 나눈다 */
export function ll1PickChunks(p: Ll1Pick): AlgChunk[] {
  if (p.kind !== "combo" || !p.refs) return chunkAlg(p.alg, "ll1");
  return p.refs.split(" + ").map((r) =>
    r === "U" || r === "U'" || r === "U2"
      ? { moves: r, kind: "auf", say: "윗면을 돌려요." }
      : {
          moves: refAlg(r),
          kind: "known",
          ref: r,
          say: `앞에서 배운 ${obj(refName(r))} 쳐요.`,
        },
  );
}

/** 강에서 가르치는 갈래: 이어 치기 / 외우는 공식(무리에서 배우는 차례가 가장 앞선 경우) / 그 짝(앞에서 익힌 공식의 거꾸로·거울) */
export type Ll1Role =
  | { role: "combo" }
  | { role: "new" }
  | { role: "pair"; src: string; rel: PairRelation };

const BITS: Record<PairRelation, number> = {
  inverse: 1,
  mirror: 2,
  "inverse-mirror": 3,
};
const REL_OF: PairRelation[] = [
  "inverse",
  "inverse",
  "mirror",
  "inverse-mirror",
];

/**
 * 고른 공식의 무리(새 공식 하나 + 그 거꾸로·거울 짝)에서 배우는 차례(`order`, 강 차례 = 경우 목록 차례)가 가장 앞선 경우를 외우는
 * 공식으로, 나머지를 그 공식의 짝으로 다시 정한다. 자료의 새 공식이 배우는 차례에서 뒤에 오면 짝이 먼저 나오기 때문이다
 * (ZBLL은 이런 짝을 새 공식으로 가르쳤다, docs/47 16-70). 거꾸로·거울은 서로 바꿔도 같고 두 번 하면 처음으로 돌아오니, 짝 사이
 * 관계는 두 관계를 겹친 것이다
 */
export function ll1TeachRoles(
  order: readonly string[],
  picks: Record<string, Ll1Pick>,
): Map<string, Ll1Role> {
  const at = new Map(order.map((id, i) => [id, i]));
  const fam = new Map<string, { id: string; bits: number }[]>();
  for (const id of order) {
    const p = picks[id];
    if (!p) throw new Error(`고른 공식 없음: ${id}`);
    if (p.kind === "combo") continue;
    const root = p.kind === "pair" ? (p.from as [string, PairRelation])[0] : id;
    const bits =
      p.kind === "pair" ? BITS[(p.from as [string, PairRelation])[1]] : 0;
    const list = fam.get(root) ?? [];
    list.push({ id, bits });
    fam.set(root, list);
  }
  const out = new Map<string, Ll1Role>();
  for (const id of order)
    if (picks[id]?.kind === "combo") out.set(id, { role: "combo" });
  for (const members of fam.values()) {
    const first = [...members].sort(
      (a, b) => (at.get(a.id) as number) - (at.get(b.id) as number),
    )[0] as { id: string; bits: number };
    for (const m of members)
      out.set(
        m.id,
        m === first
          ? { role: "new" }
          : {
              role: "pair",
              src: first.id,
              rel: REL_OF[first.bits ^ m.bits] as PairRelation,
            },
      );
  }
  return out;
}

const amount = (t: string) => (t.endsWith("2") ? 2 : t.endsWith("'") ? 3 : 1);
/** 이어 붙인 곳에서 같은 면 수를 합친다(R' R → 없음, R R → R2) */
export function joinMoves(parts: string[]): string {
  const out: string[] = [];
  const faceOf = (t: string) => t.replace(/['2]+$/, "");
  for (const t of parts.join(" ").split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (
      last &&
      faceOf(last) === faceOf(t) &&
      /^[URFDLBurfdlb]$/.test(faceOf(t))
    ) {
      const s = (amount(last) + amount(t)) % 4;
      out.pop();
      if (s !== 0) out.push(faceOf(t) + ["", "", "2", "'"][s]);
    } else out.push(t);
  }
  return out.join(" ");
}

export interface Ll1Preview {
  /** 차례(OLL 공식, 윗면 돌리기, PLL 공식) */
  steps: { moves: string; say: string }[];
  /** 이어 친 공식(공식 뒤 윗면 돌리기 빼고) */
  alg: string;
  len: number;
  /** 끝 윗면 돌리기 */
  after: UpTurn;
}

const pickAlg = (id: string) =>
  LL_PICKS.find((p) => p.id === id)?.alg as string;

const REGRIPS = ["y", "y'", "y2", "x", "x'", "x2", "z", "z'", "z2"].flatMap(
  (a) => [a, ...["y", "y'", "y2"].map((b) => `${a} ${b}`)],
);
/** 공식이 큐브를 통째로 돌린 채 끝나면 되돌릴 통째 돌리기(아니면 빈 글) */
function regripOf(alg: string): string {
  if (keepsCenters(alg)) return "";
  const r = REGRIPS.find((x) => keepsCenters(`${alg} ${x}`));
  if (!r) throw new Error(`다시 쥐는 법을 못 찾음: ${alg}`);
  return r;
}

/** 미리 읽기 대안: OLL 강 쥔 모양에서 그 OLL 공식 → 윗면 돌리기 → 남는 PLL 공식 */
export function ll1Preview(
  c: Pick<Ll1Case, "oll" | "pll" | "pllPre" | "after">,
): Ll1Preview {
  const steps: Ll1Preview["steps"] = [
    {
      moves: pickAlg(c.oll),
      say: `앞에서 배운 ${ollName(c.oll)} 공식을 쳐요.`,
    },
  ];
  // 두 층 돌리기로 큐브가 통째로 돌아간 채 끝나는 OLL 공식은 센터 블럭이 제자리에 오게 다시 쥔다
  const regrip = c.pll ? regripOf(pickAlg(c.oll)) : "";
  if (regrip)
    steps.push({
      moves: regrip,
      say: "센터 블럭이 처음 자리로 오게 큐브를 다시 쥐어요.",
    });
  if (c.pll) {
    if (c.pllPre)
      steps.push({ moves: c.pllPre, say: "남은 PLL에 맞게 윗면을 돌려요." });
    steps.push({
      moves: pickAlg(c.pll),
      say: `미리 읽어 둔 ${obj(pllName(c.pll))} 쳐요.`,
    });
  }
  const alg = joinMoves(steps.map((s) => s.moves));
  return { steps, alg, len: htm(alg), after: c.after };
}
