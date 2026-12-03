// ZBLL 공식을 「앞에서 배운 ○○ + △△」로 가르칠 때 쓰는 앞선 공식들(docs/47 16-66).
// 이름(ref)은 공식 id에 바꿈을 붙인 꼴이다: 「coll-t1」(그대로)·「coll-t1:거꾸로」·「coll-t1:거울」·「coll-t1:거울 거꾸로」.
// ZZ 해법으로 오는 사람이 배운 것은 2단계 OLL·PLL과 COLL이고(`basic`), 전체 OLL·PLL은 CFOP 강에서 배운다.
// ZBLL 강 고른 공식(`zbll`)은 1LLL 고르기에서만 근거로 쓴다(이름 「zbll-t3-ua-b」). 공식은 작은 색인 `zbll-algs.json`(경우마다
// [고른 공식, 갈래], gzip 4.7KB)에서 읽는다. 덩어리·근거가 든 큰 자료(`zbll-picks.json`, 447KB)를 1LLL 강·표가 함께 받지 않게.
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { COLL_PICKS } from "./coll-picks";
import { LL_PICKS } from "./full-ll-picks";
import { mirrorAlg, zbllCatalog } from "./ll-cases";
import { invertAlg } from "./notation";
// 화면 시험(Playwright)이 강 자료를 노드 ESM으로 불러와 JSON 표시가 있어야 한다
import slim from "./zbll-algs.json" with { type: "json" };

const ZBLL_ALGS = slim as unknown as Record<string, [string, string]>;

export interface KnownAlg {
  id: string;
  alg: string;
  /** ZZ 해법 강(2단계 마지막 층·COLL)에서 배운 공식 */
  basic: boolean;
  /** 글에서 부르는 이름(「수네 모양 공식」·「COLL 「T 모양 2」 공식」) */
  name: string;
  /** ZBLL 강 고른 공식(1LLL에서만 앞에서 배운 공식으로 쓴다) */
  zbll?: boolean;
}

/** 2단계 공식 이름 「코너: 수네 모양」·「엣지: Ua퍼뮤(셋 돌리기)」 → 「수네 모양」·「Ua퍼뮤」 */
const shortName = (s: string) =>
  s
    .replace(/^(코너|엣지): /, "")
    .replace(/\(.*\)$/, "")
    .trim();

export const KNOWN_ALGS: KnownAlg[] = [
  ...[...TWO_LOOK_OLL, ...TWO_LOOK_PLL].map((c) => ({
    id: c.id,
    alg: c.algs[0] as string,
    basic: true,
    name: `2단계 「${shortName(c.name)}」 공식`,
  })),
  ...COLL_PICKS.map((p) => ({
    id: p.id,
    alg: p.alg,
    basic: true,
    name: `COLL 「${p.name}」 공식`,
  })),
  ...LL_PICKS.map((p) => ({
    id: p.id,
    alg: p.alg,
    basic: false,
    name: `CFOP 「${p.id.replace("oll-", "OLL ").replace("pll-", "PLL ")}」 공식`,
  })),
  // ZBLL 강 고른 공식(1LLL 강이 ZBLL 강을 함께 쓰니 1LLL에서는 앞에서 배운 공식이다, docs/59 4절). 이름은 쓸 때 경우 목록에서 읽는다
  ...Object.entries(ZBLL_ALGS).map(([id, [alg]]) => ({
    id,
    alg,
    basic: false,
    zbll: true,
    get name() {
      const c = zbllCatalog().cases.find((x) => x.id === id);
      return `ZBLL 「${c?.name ?? id}」 공식`;
    },
  })),
];

/** 이름(ref) → 글에서 부르는 이름(「2단계 「수네 모양」 공식의 거꾸로」) */
export function refName(ref: string): string {
  const [id, v = ""] = ref.split(":");
  const k = KNOWN_ALGS.find((x) => x.id === id);
  if (!k) throw new Error(`모르는 공식: ${ref}`);
  return v ? `${k.name}의 ${v}` : k.name;
}

export const VARIANTS = ["", "거꾸로", "거울", "거울 거꾸로"] as const;

/** 이름 → 공식(바꿈까지 친 것) */
export function refAlg(ref: string): string {
  const [id, v = ""] = ref.split(":");
  const k = KNOWN_ALGS.find((x) => x.id === id);
  if (!k) throw new Error(`모르는 공식: ${ref}`);
  switch (v) {
    case "":
      return k.alg;
    case "거꾸로":
      return invertAlg(k.alg);
    case "거울":
      return mirrorAlg(k.alg);
    case "거울 거꾸로":
      return invertAlg(mirrorAlg(k.alg));
    default:
      throw new Error(`모르는 바꿈: ${ref}`);
  }
}

export const refIsBasic = (ref: string): boolean =>
  KNOWN_ALGS.find((x) => x.id === ref.split(":")[0])?.basic ?? false;

/** 반 바퀴·두 층 돌리기는 한 수, 가운데 층(M·E·S)은 두 수, 큐브 돌리기는 0(모든 면 돌리기로 잰 최단과 같은 셈) */
export const htm = (alg: string): number =>
  alg
    .split(/\s+/)
    .filter((t) => t && !/^[xyz]/.test(t))
    .reduce((n, t) => n + (/^[MES]/.test(t) ? 2 : 1), 0);

/** B·D 면(두 층 b·d 포함)을 쓰는 공식인가 */
export const usesBD = (alg: string): boolean =>
  alg.split(/\s+/).some((t) => /^[BDbd]/.test(t));
