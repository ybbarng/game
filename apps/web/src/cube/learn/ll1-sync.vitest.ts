// 단위 시험용 `ll1-sync.ts`(vitest.config.ts 별칭이 바꿔 끼운다): 사이트가 동적으로 불러오는 강 쪽·표 꼴을 바로 쓴다.

import { ll1LessonSteps } from "./lessons-cfop-1lll-steps";
import type { LlShown } from "./ll-sheets";
import { type Ll1SheetForm, ll1SheetForms, ll1Shown } from "./ll1-shown";
import type { LessonStep } from "./types";

export const LL1_SYNC: {
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown;
  forms: (oll: string, ids: string[]) => Ll1SheetForm[];
} = {
  // 강 쪽 모듈과 서로 부르니 꺼낼 때 잇는다
  steps: (id) => ll1LessonSteps(id),
  shown: (id) => ll1Shown(id),
  forms: (oll, ids) => ll1SheetForms(oll, ids),
};
