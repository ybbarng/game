// 민화투 고급 판단 「마지막 두 장」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 이 단원만 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import { YAK_NAMES, type YakId } from "@game/minhwatu-engine";

import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { minhwatuLessons } from "../tutorial";
import { LAST_LESSON_ID } from "./last-quiz";

const yak = (id: YakId): OrderedTerm => ({
  term: YAK_NAMES[id],
  use: new RegExp(YAK_NAMES[id]),
  define: new RegExp(`\\*\\*${YAK_NAMES[id]}\\*\\*\\(`),
});

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
  },
  // 「약 **33%**」처럼 어림을 뜻하는 「약」은 뺀다
  {
    term: "약",
    use: /(^|[^가-힣])약(?! (\*\*)?\d)/,
    define: /\*\*약\*\*이라고/,
  },
  { term: "기본 규칙", use: /기본 규칙/, define: /\*\*기본 규칙\*\*이라고/ },
  { term: "판 점수", use: /판 점수/, define: /\*\*판 점수\*\*를 내요/ },
  {
    term: "본",
    use: /(^|[^가-힣])본(?![가-힣])|본을|본은/,
    define: /\*\*본\*\*을 빼서/,
  },
  { term: "못 본 짝", use: /못 본 짝/, define: /\*\*못 본 짝\*\*이라고/ },
  yak("choyak"),
  yak("pungyak"),
  yak("biyak"),
  yak("hongdan"),
  yak("cheongdan"),
  yak("chodan"),
];

const lesson = minhwatuLessons().find((l) => l.id === LAST_LESSON_ID);
if (!lesson) throw new Error("마지막 두 장 단원이 없다");
termOrderSuite("마지막 두 장", [lesson], TERMS);
