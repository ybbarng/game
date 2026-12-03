// 1LLL 공식(`ll1-algs.json`)과 고른 공식 묶음(`ll1-picks/<묶음>.json`)을 바로 쓰는 길(docs/47 16-73). 사이트에서는 null이라 열 때만
// 동적으로 불러온다. 단위 시험은 vitest 별칭이 `ll1-data-sync.vitest.ts`로 바꿔 끼운다. 강 쪽·표 꼴(`ll1-sync.ts`)과 나눈 까닭:
// 강 쪽 모듈이 자료 모듈(`algs-1lll.ts`)을 부르니, 자료 모듈이 강 쪽을 부르면 서로 기다리다 덜 만든 값을 읽는다.
import type { Ll1Pick } from "./ll1-picks";

export const LL1_DATA_SYNC: null | {
  algs: Record<string, string[]>;
  picks: Record<string, Record<string, Ll1Pick>>;
} = null;
