// 바둑 수 배우기 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 규칙 배우기를 마친 사람이 읽으니, 규칙 배우기 단원을 앞에 이어 읽는다. 용어 목록은 study-terms.ts
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { BADUK_STUDY_LESSONS } from "./study-lessons";
import { BADUK_TERMS } from "./study-terms";
import { BADUK_LESSONS } from "./tutorial";

termOrderSuite(
  "바둑 수 배우기",
  [...BADUK_LESSONS, ...BADUK_STUDY_LESSONS],
  BADUK_TERMS,
);
