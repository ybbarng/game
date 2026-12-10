// 민화투 「카드 점수 세기」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 이 단원 하나만 읽는다: 앞 단원 「카드 점수」에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { pointsLessonOnce } from "./points-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*이라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|(^|[^가-힣])피(?![가-힣])/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류로 나뉘어요/,
  },
  { term: "카드 점수", use: /카드 점수/, define: /\*\*카드 점수\*\*라고/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  { term: "국진", use: /국진/, define: /\*\*국진\*\*이라고/ },
  { term: "비띠", use: /비띠/, define: /\*\*비띠\*\*라고/ },
];

termOrderSuite("민화투 카드 점수 세기", [pointsLessonOnce()], TERMS);
