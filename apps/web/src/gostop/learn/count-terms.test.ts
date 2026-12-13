// 고스톱 「남은 패 세기·확률」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { allCountLessons } from "./count-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  { term: "상대", use: /상대/, define: /\*\*상대\*\*라고/ },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "못 본 카드", use: /못 본/, define: /\*\*못 본 카드\*\*라고/ },
  { term: "흔들기", use: /흔들/, define: /\*\*흔들기\*\*:/ },
  {
    term: "광",
    use: /(?<![가-힣])광(?![가-힣])|광[은을이]/,
    define: /\*\*광\*\*은/,
  },
  { term: "확률", use: /확률/, define: /\*\*확률\*\*이라고/ },
];

for (const lesson of allCountLessons()) {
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
    `남은 패 세기·확률 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
