// 고스톱 「셋이 하는 고스톱」·「복기」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다.

import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";
import type { Lesson } from "@/tutorial/types";

import { reviewLesson } from "./review-lessons";
import { threeLesson } from "./three-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "상대", use: /상대/, define: /\*\*상대\*\*라고/ },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  { term: "약", use: /(?<![가-힣])약(?![과속])/, define: /\*\*약\*\*은/ },
  { term: "열끗", use: /열끗/, define: /\*\*열끗\*\*/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  {
    term: "고",
    use: /고를 부르|(?<![가-힣])고·스톱/,
    define: /\*\*고\*\*(라고|,)/,
  },
  { term: "스톱", use: /(?<!고)스톱/, define: /\*\*스톱\*\*이라고/ },
  { term: "흔들기", use: /흔들기/, define: /\*\*흔들기\*\*·/ },
  { term: "폭탄", use: /폭탄/, define: /\*\*폭탄\*\*은/ },
  { term: "뻑", use: /뻑/, define: /\*\*뻑\*\*은/ },
  { term: "박", use: /(?<![가-힣])박(?!\*)|고박|독박/, define: /\*\*박\*\*은/ },
  { term: "고박", use: /고박/, define: /\*\*고박\*\*을/ },
  { term: "독박", use: /독박/, define: /\*\*독박\*\*이라고/ },
  { term: "복기", use: /복기/, define: /\*\*복기\*\*라고/ },
  { term: "좋은 수", use: /좋은 수/, define: /\*\*좋은 수\*\*/ },
  { term: "괜찮은 수", use: /괜찮은 수/, define: /\*\*괜찮은 수\*\*/ },
  { term: "아쉬운 수", use: /아쉬운 수/, define: /\*\*아쉬운 수\*\*/ },
  { term: "나쁜 수", use: /나쁜 수/, define: /\*\*나쁜 수\*\*/ },
];

const lessons = [threeLesson(), reviewLesson()] as unknown as Lesson<
  unknown,
  unknown,
  unknown,
  unknown
>[];

for (const lesson of lessons) {
  const text = [
    lesson.title,
    lesson.summary,
    ...lesson.steps.flatMap((s) =>
      s.kind === "explain"
        ? [s.title, ...s.body]
        : s.kind === "quiz"
          ? [s.question, ...s.options, s.explain]
          : [s.title, s.objective, s.hint],
    ),
  ].join("\n");
  termOrderSuite(
    `고급 판단 ${lesson.title}`,
    [lesson] as never,
    TERMS.filter((t) => t.use.test(text)),
  );
}
