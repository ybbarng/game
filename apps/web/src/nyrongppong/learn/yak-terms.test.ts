// 나이롱뽕 「약일까?」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 이 단원만 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
// 나이롱뽕 배우기 전체를 이어 읽는 시험은 nyrongppong/tutorial-terms.test.ts다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { yakLesson } from "./yak-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*라고/ },
  { term: "약", use: /(^|[^가-힣])약/, define: /\*\*약\*\*이에요/ },
  { term: "짝", use: /짝/, define: /\*\*짝\*\*이라고/ },
  { term: "자연뽕", use: /자연뽕/, define: /\*\*자연뽕\*\*이라고/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "선", use: /(^|[^가-힣])선(이|은|으로)/, define: /\*\*선\*\*이라고/ },
  { term: "뽕", use: /(?<!나이롱|자연)뽕/, define: /\*\*뽕\*\*을 불러/ },
];

termOrderSuite("나이롱뽕 약일까?", [yakLesson()], TERMS);
