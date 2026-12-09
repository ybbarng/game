// 고스톱 「기본 전략」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { strategyLessons } from "./strategy-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "상대", use: /상대/, define: /\*\*상대\*\*라고/ },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  { term: "약", use: /(?<![가-힣])약(?![과속])/, define: /\*\*약\*\*은/ },
  { term: "고도리", use: /고도리/, define: /\*\*고도리\*\*는/ },
  { term: "홍단", use: /홍단/, define: /\*\*홍단\*\*은/ },
  { term: "청단", use: /청단/, define: /\*\*청단\*\*은/ },
  { term: "초단", use: /초단/, define: /\*\*초단\*\*은/ },
  { term: "열끗", use: /열끗/, define: /\*\*열끗\*\*/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  { term: "고", use: /고를 부르/, define: /\*\*고\*\*라고/ },
  { term: "흔들기", use: /흔들기/, define: /\*\*흔들기\*\*·/ },
  { term: "폭탄", use: /폭탄/, define: /\*\*폭탄\*\*은/ },
  { term: "뻑", use: /뻑/, define: /\*\*뻑\*\*은/ },
  { term: "피박 문턱", use: /문턱/, define: /\*\*피박 문턱\*\*이라고/ },
  { term: "박", use: /(?<![가-힣])박|피박|광박/, define: /\*\*박\*\*은/ },
  { term: "피박", use: /피박/, define: /\*\*피박\*\*/ },
  { term: "광박", use: /광박/, define: /\*\*광박\*\*/ },
];

for (const lesson of strategyLessons()) {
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
    `기본 전략 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
