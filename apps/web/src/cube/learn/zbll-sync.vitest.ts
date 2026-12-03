// 단위 시험용 `zbll-sync.ts`(vitest.config.ts 별칭이 바꿔 끼운다): 사이트가 동적으로 불러오는 것과 같은 함수를 바로 쓴다.

import { zbllLessonSteps } from "./lessons-zz-zbll-steps";
import type { LlShown } from "./ll-sheets";
import type { LessonStep } from "./types";
import { zbllShown } from "./zbll-shown";

export const ZBLL_SYNC: {
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown | undefined;
} = { steps: zbllLessonSteps, shown: zbllShown };
