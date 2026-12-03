// 1LLL 강 쪽·표 꼴을 바로 쓰는 길(docs/47 16-73). 사이트에서는 null이라 강 쪽(`lessons-cfop-1lll-steps.ts`)·표 꼴(`ll1-shown.ts`)을
// 열 때만 동적으로 불러온다. 단위 시험은 vitest 별칭(vitest.config.ts)이 이 파일을 `ll1-sync.vitest.ts`로 바꿔 끼워, 강의를 훑는
// 시험들이 1LLL 강 쪽도 그대로 본다(ZBLL의 `zbll-sync.ts`와 같은 장치). 공식 자료는 `ll1-data-sync.ts`.

import type { LlShown } from "./ll-sheets";
import type { Ll1SheetForm } from "./ll1-shown";
import type { LessonStep } from "./types";

export const LL1_SYNC: null | {
  steps: (lessonId: string) => LessonStep[];
  shown: (id: string) => LlShown;
  forms: (oll: string, ids: string[]) => Ll1SheetForm[];
} = null;
