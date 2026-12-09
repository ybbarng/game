// 민화투 「나누기와 뒤집기의 여러 경우」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 이 단원 하나만 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { turnCasesLessonOnce } from "./turn-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  {
    term: "선",
    use: /(^|[^가-힣])선([^가-힣]|[이은을의부]|$)/,
    define: /\*\*선\*\*이라고/,
  },
  { term: "판 점수", use: /판 점수/, define: /\*\*판 점수\*\*라고/ },
  { term: "본", use: /(^|[^가-힣])본/, define: /\(\*\*본\*\*\)/ },
  { term: "먹다", use: /먹/, define: /\*\*먹는다\*\*고/ },
];

termOrderSuite("민화투 나누기와 뒤집기", [turnCasesLessonOnce()], TERMS);
