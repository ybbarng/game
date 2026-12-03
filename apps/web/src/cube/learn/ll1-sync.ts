// 1LLL 강 쪽·표·훈련 자료를 바로 쓰는 길(docs/47 16-73). 사이트에서는 null이라 1LLL 공식(`ll1-algs.json`)·고른 공식 묶음
// (`ll1-picks/<묶음>.json`)·강 쪽을 열 때만 동적으로 불러온다. 단위 시험은 vitest 별칭(vitest.config.ts)이 이 파일을
// `ll1-sync.vitest.ts`로 바꿔 끼워, 강의를 훑는 시험들이 1LLL 강 쪽도 그대로 본다(ZBLL의 `zbll-sync.ts`와 같은 장치).

import type { LlShown } from "./ll-sheets";
import type { Ll1Pick } from "./ll1-picks";
import type { LessonStep } from "./types";

export const LL1_SYNC: null | {
  algs: Record<string, string[]>;
  picks: Record<string, Record<string, Ll1Pick>>;
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown;
} = null;
