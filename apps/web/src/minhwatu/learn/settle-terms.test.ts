// 민화투 판 점수 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { settleLessons } from "./settle-lessons";

const yak = (name: string): OrderedTerm => ({
  term: name,
  use: new RegExp(name),
  define: new RegExp(`\\*\\*${name}\\*\\*\\(`),
});

const TERMS: OrderedTerm[] = [
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\* 네 종류예요/,
  },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*도/ },
  { term: "국진", use: /국진/, define: /\(\*\*국진\*\*\)/ },
  { term: "본", use: /(^|[^가-힣])본/, define: /\*\*본\*\*이라고/ },
  { term: "약", use: /(^|[^가-힣])약/, define: /\*\*약\*\*이라고/ },
  { term: "판 점수", use: /판 점수/, define: /\*\*판 점수\*\*는/ },
  {
    term: "기본 규칙",
    use: /기본 규칙/,
    define: /처음 값은 \*\*기본 규칙\*\*/,
  },
  yak("초약"),
  yak("풍약"),
  yak("비약"),
  yak("홍단"),
  yak("청단"),
  yak("초단"),
  yak("사오동"),
];

for (const lesson of settleLessons()) {
  // 그 단원 글(제목·요약·설명·퀴즈 물음·보기·해설)에 쓰인 용어만 본다
  const text = [
    lesson.title,
    lesson.summary,
    ...lesson.steps.flatMap((s) =>
      s.kind === "explain"
        ? [s.title, ...s.body]
        : [s.question, ...s.options, s.explain],
    ),
  ].join("\n");
  termOrderSuite(
    `판 점수 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
