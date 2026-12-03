// ZBLL 강 쪽과 열람 표 경우를 바로(같은 묶음 안에서) 만드는 길(docs/47 16-68). 사이트에서는 null이라 고른 공식 자료를 강·열람
// 표를 열 때만 동적으로 불러온다(`Lesson.load`, `ll-sheets.ts` `loadZbllShown`). 단위 시험은 vitest 별칭(vitest.config.ts)이
// 이 파일을 `zbll-sync.vitest.ts`로 바꿔 끼워, 강의를 훑는 시험들이 ZBLL 강 쪽도 그대로 본다.

import type { LlShown } from "./ll-sheets";
import type { LessonStep } from "./types";

export const ZBLL_SYNC: null | {
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown | undefined;
} = null;
