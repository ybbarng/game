// 민화투 「약 알아보기」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 이 단원 하나만 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { yakNameLessonOnce } from "./yakname-lessons";

const yak = (name: string): OrderedTerm => ({
  term: name,
  use: new RegExp(name),
  define: new RegExp(`\\*\\*${name}\\*\\*\\(`),
});

const TERMS: OrderedTerm[] = [
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류로 나뉘어요/,
  },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  { term: "약", use: /(^|[^가-힣])약/, define: /\*\*약\*\*이라고/ },
  {
    term: "기본 규칙",
    use: /기본 규칙/,
    define: /\*\*기본 규칙\*\*이라고/,
  },
  yak("초약"),
  yak("풍약"),
  yak("비약"),
  yak("홍단"),
  yak("청단"),
  yak("초단"),
  yak("사오동"),
];

termOrderSuite("민화투 약 알아보기", [yakNameLessonOnce()], TERMS);
