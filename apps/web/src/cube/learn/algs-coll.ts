// COLL 42(ZZ(COLL·EPLL) 해법): 공식 훈련 자료. 고른 공식과 까닭·덩어리·알아보는 법은 `coll-picks.ts`에 있고, 여기는
// 공식 훈련·다 익혔는지 확인·묶음 섞기가 쓰는 꼴(`AlgCase`)로 옮긴다. 대표 공식은 고른 공식, 그다음 CubeSkills 제안이
// 다르면 대안으로 둔다(앞의 y·괄호는 뺀다). 사이트에서는 강·자유 훈련으로 열고, Cubie 공식 연습은 ZZ(COLL·EPLL) 「COLL」
// 단계(`practice/method-stages.ts`)가 이 묶음을 그대로 쓴다.
import { COLL_PICKS, COLL_SHAPES } from "./coll-picks";
import type { AlgCase } from "./types";

/** 모양 묶음 이름(묶음 값 = 강 키) */
export const COLL_GROUPS: Record<string, string> = Object.fromEntries(
  COLL_SHAPES.map((s) => [s.key, s.name]),
);

/** CubeSkills 공식 글을 자료 꼴로: 괄호·큐브 돌리기 y를 빼고 「2'」를 「2」로 */
export function plainAlg(s: string): string {
  return s
    .replace(/[()]/g, " ")
    .split(/\s+/)
    .filter((m) => m !== "" && !/^y/.test(m))
    .map((m) => m.replace(/2'$/, "2"))
    .join(" ");
}

export const COLL_CASES: AlgCase[] = COLL_PICKS.map((p) => {
  const alt = p.cubeSkills ? plainAlg(p.cubeSkills) : "";
  return {
    id: p.id,
    set: "coll",
    name: p.name,
    group: p.lesson,
    algs: alt && alt !== p.alg ? [p.alg, alt] : [p.alg],
  };
});
