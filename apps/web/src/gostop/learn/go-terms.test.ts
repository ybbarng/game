// 고스톱 「흔들기·폭탄 할까」·「고 할까 스톱할까」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { goLessons } from "./go-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "상대", use: /상대/, define: /\*\*상대\*\*라고/ },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광",
    use: /(?<![가-힣])광(?![가-힣])|광박|광 점수/,
    define: /\*\*광\*\*/,
  },
  { term: "열끗", use: /열끗/, define: /\*\*열끗\*\*/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  { term: "국진", use: /국진/, define: /\*\*국진\*\*이라고/ },
  { term: "고", use: /고를 부르|(?<![가-힣])고·스톱/, define: /\*\*고\*\*,/ },
  { term: "스톱", use: /(?<!고)스톱/, define: /\*\*스톱\*\*이라고/ },
  { term: "정산", use: /정산/, define: /\*\*정산\*\*이라고/ },
  { term: "나가리", use: /나가리/, define: /\*\*나가리\*\*라/ },
  { term: "고박", use: /고박/, define: /\*\*고박\*\*을/ },
  {
    term: "박",
    use: /(?<![가-힣])박(?!\*)|피박|광박|멍박/,
    define: /\*\*박\*\*은/,
  },
  { term: "피박", use: /피박/, define: /\*\*피박\*\*/ },
  { term: "멍박", use: /멍박/, define: /\*\*멍박\*\*/ },
  { term: "흔들기", use: /흔들/, define: /\*\*흔들기\*\*[:·]/ },
  { term: "폭탄", use: /폭탄/, define: /\*\*폭탄\*\*(:|은)/ },
  { term: "뻑", use: /뻑/, define: /\*\*뻑\*\*은/ },
];

for (const lesson of goLessons()) {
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
    `고급 판단 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
