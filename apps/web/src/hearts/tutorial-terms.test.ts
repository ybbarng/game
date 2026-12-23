// 하트 튜토리얼이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { HEARTS_LESSONS } from "./tutorial";

const TERMS: OrderedTerm[] = [
  { term: "턴", use: /턴/, define: /한 바퀴를 \*\*턴\*\*/ },
  { term: "먹다", use: /먹/, define: /모두 \*\*먹어요\*\*/ },
  { term: "점수 카드", use: /점수 카드/, define: /\*\*점수 카드\*\*라고/ },
  {
    term: "선",
    use: /선이 |선 무늬|선일 때|다음 턴의 선/,
    define: /\*\*선\*\*이라고/,
  },
  { term: "버리다", use: /버리|버릴|버린/, define: /\*\*버린다\*\*고/ },
  {
    term: "무늬 이름 턴(다이아몬드 턴)",
    use: /(다이아몬드|스페이드|하트|클로버) 턴/,
    define: /\*\*다이아몬드 턴\*\*/,
  },
  { term: "하트 깨기", use: /깨지|깨기|깨졌/, define: /\*\*하트가 깨졌다\*\*/ },
  { term: "문 슛", use: /문 슛|문을/, define: /\*\*문 슛\*\*이라고/ },
  {
    term: "틀림없는 문 슛",
    use: /틀림없는 문 슛/,
    define: /모두 먹을 수 있으면, 틀림없는 문 슛이에요\.\*\*/,
  },
  { term: "옵션", use: /옵션/, define: /\*\*옵션\*\*/ },
  { term: "기본 규칙", use: /기본 규칙/, define: /\*\*기본 규칙\*\*이라고/ },
  {
    term: "아래로 피하기",
    use: /아래로 피하기/,
    define: /\*\*아래로 피하기\*\*라고/,
  },
  { term: "털어 내다", use: /털어/, define: /\*\*털어 낸다\*\*고/ },
  { term: "정석", use: /정석/, define: /\*\*정석\*\*이라고/ },
  { term: "못 본 카드", use: /못 본/, define: /\*\*못 본 카드\*\*라고/ },
  {
    term: "선을 넘기다",
    use: /선을 (다시 |바로 )?넘|선부터 넘|선이 (다시 |바로 )?넘/,
    define: /\*\*선을 넘긴다\*\*고/,
  },
  { term: "빈 무늬", use: /빈 무늬/, define: /\*\*빈 무늬\*\*라고/ },
  { term: "긴 무늬", use: /긴 무늬/, define: /\*\*긴 무늬\*\*라고/ },
  // 확률 단원(odds-lessons.ts)
  { term: "확률", use: /확률/, define: /나타낸 것이 \*\*확률\*\*이에요/ },
  { term: "칸", use: /\d칸|칸(이|은|에|을|의|도)/, define: /\*\*칸\*\*이라고/ },
  { term: "조합", use: /조합/, define: /\*\*조합\*\*이라고/ },
  { term: "퀸 사냥", use: /퀸 사냥/, define: /\*\*퀸 사냥\*\*이라고/ },
  // 복기 단원(review-lessons.ts)
  {
    // 숫자(「평균을 뺀 수」)나 「할 수 있다」가 아닌, 카드를 한 번 낸 것
    term: "수",
    use: /(좋은|괜찮은|아쉬운|나쁜|낸|두|한|같은) 수(?![가-힣]*(있|없))/,
    define: /\*\*수\*\*라고 해요/,
  },
  { term: "복기", use: /복기/, define: /\*\*복기\*\*라고/ },
  { term: "평가", use: /평가/, define: /그 \*\*평가\*\*가 보여요/ },
  { term: "해설", use: /해설/, define: /적은 글이 \*\*해설\*\*이에요/ },
  {
    term: "해설의 평균",
    use: /해설의 (「)?평균/,
    define: /평균한 것이 해설의 「평균」이에요/,
  },
];

termOrderSuite("하트", HEARTS_LESSONS, TERMS);
