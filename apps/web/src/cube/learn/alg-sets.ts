// 공식 훈련 묶음(docs/47 8절). 상황 자료(algs-*.ts, bld.ts)만 부르고 단원 글(courses.ts)은 부르지 않는다.
import { ll1AlgCases, loadLl1Algs } from "./algs-1lll";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { EDGES_5X5, PARITY_4X4 } from "./algs-big";
import { COLL_CASES } from "./algs-coll";
import { F2L_CASES } from "./algs-f2l";
import { OLL_CASES } from "./algs-oll";
import { ORTEGA_OLL, ORTEGA_PBL } from "./algs-ortega";
import { PLL_CASES } from "./algs-pll";
import { ZBLL_CASES } from "./algs-zbll";
import { BLD_ALGS } from "./bld";
import type { AlgCase, AlgSet, CubeSize, MaskName } from "./types";

export interface AlgSetInfo {
  set: AlgSet;
  size: CubeSize;
  title: string;
  /** 훈련 「가리기」 모드의 마스크 */
  mask: MaskName;
  cases: AlgCase[];
}

/** 훈련 묶음. 상황을 무작위로 내고, 결과 모양으로 채점한다(사람마다 공식이 달라도 된다) */
export const ALG_SETS: AlgSetInfo[] = [
  {
    set: "2look-oll",
    size: 3,
    title: "2단계 OLL(10)",
    mask: "oll",
    cases: TWO_LOOK_OLL,
  },
  {
    set: "2look-pll",
    size: 3,
    title: "2단계 PLL(6)",
    mask: "pll",
    cases: TWO_LOOK_PLL,
  },
  { set: "f2l", size: 3, title: "F2L(41)", mask: "f2l", cases: F2L_CASES },
  { set: "oll", size: 3, title: "OLL(57)", mask: "oll", cases: OLL_CASES },
  { set: "pll", size: 3, title: "PLL(21)", mask: "pll", cases: PLL_CASES },
  {
    set: "ortega-oll",
    size: 2,
    title: "오르테가 OLL(7)",
    mask: "oll",
    cases: ORTEGA_OLL,
  },
  {
    set: "ortega-pbl",
    size: 2,
    title: "오르테가 PBL(5)",
    mask: "all",
    cases: ORTEGA_PBL,
  },
  {
    set: "parity-4x4",
    size: 4,
    title: "4×4 패리티(2)",
    mask: "all",
    cases: PARITY_4X4,
  },
  {
    set: "edges-5x5",
    size: 5,
    title: "5×5 마지막 엣지(2)",
    mask: "all",
    cases: EDGES_5X5,
  },
  {
    set: "bld-op",
    size: 3,
    title: "블라인드 공식(3)",
    mask: "all",
    cases: BLD_ALGS,
  },
  // ZZ(COLL·EPLL) 강의 COLL(docs/47 16-60). 사이트는 「더 보기」 자유 훈련으로 열고, Cubie 공식 연습은 「COLL」 단계(method-stages.ts)
  { set: "coll", size: 3, title: "COLL(42)", mask: "pll", cases: COLL_CASES },
  // ZZ(ZBLL) 강의 ZBLL(docs/47 16-68). 사이트는 강과 「더 보기」 자유 훈련으로 열고, Cubie 공식 연습에는 넣지 않았다
  { set: "zbll", size: 3, title: "ZBLL(472)", mask: "pll", cases: ZBLL_CASES },
  // CFOP(1LLL) 강의 1LLL 가운데 ZBLL이 아닌 3,422(docs/47 16-73). ZBLL처럼 강과 「더 보기」 자유 훈련으로 열고 Cubie에는 넣지
  // 않았다. 공식 자료가 커서 1LLL을 열 때 불러오고(`loadAlgSetOf`), 그 전에는 경우가 비어 있다
  {
    set: "1lll",
    size: 3,
    title: "1LLL(3,422)",
    mask: "pll",
    get cases() {
      return ll1AlgCases();
    },
  },
];

/** 처음부터 들어 있는 경우(1LLL은 불러온 뒤에만 `ALG_SETS`에 있다) */
export const ALL_ALG_CASES: AlgCase[] = ALG_SETS.flatMap((s) => s.cases);

/**
 * 주소(`?set=1lll`, `?case=ll1-…`)나 함께 넘긴 경우 id(내 목록 등)가 1LLL을 쓰면 1LLL 공식을 불러온다. 다른 묶음은 바로 끝난다
 */
export async function loadAlgSetOf(
  search: string,
  ids: readonly string[] = [],
): Promise<void> {
  const q = new URLSearchParams(search);
  const wants =
    q.get("set") === "1lll" ||
    (q.get("case") ?? "").startsWith("ll1-") ||
    ids.some((id) => id.startsWith("ll1-"));
  if (wants) await loadLl1Algs();
}
