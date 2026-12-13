// 화투패 익히기 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 다른 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { hwatuCardLessons } from "./card-lessons";
import { nyrongppongCardLessons } from "./hand-lessons";

/** 모든 화투패 익히기 단원(열두 달은 하나) */
const ALL_CARD_LESSONS = [
  ...new Set([...hwatuCardLessons(), ...nyrongppongCardLessons()]),
];

const TERMS: OrderedTerm[] = [
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\*로 나뉘어요/,
  },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*(라고 해요|예요)/ },
  { term: "비광", use: /비광/, define: /\*\*비광\*\*이라고/ },
  { term: "고도리", use: /고도리/, define: /\*\*고도리\*\* 새는/ },
  { term: "국진", use: /국진/, define: /\*\*국진\*\*이라고/ },
  { term: "홍단", use: /홍단/, define: /\*\*홍단\*\*은/ },
  { term: "청단", use: /청단/, define: /\*\*청단\*\*은/ },
  { term: "초단", use: /초단/, define: /\*\*초단\*\*은/ },
  { term: "비띠", use: /비띠/, define: /\(\*\*비띠\*\*\)/ },
  { term: "손패", use: /손패/, define: /\*\*손패\*\*/ },
  { term: "바닥", use: /바닥(?! 그림)/, define: /\*\*바닥\*\*이라고/ },
  { term: "짝", use: /짝(?!지)/, define: /\*\*짝\*\*이에요/ },
  { term: "자연뽕", use: /자연뽕/, define: /\*\*자연뽕\*\*이라고/ },
  { term: "뽕", use: /(?<!자연|나이롱)뽕/, define: /\*\*뽕\*\*을 부를 수/ },
];

for (const lesson of ALL_CARD_LESSONS) {
  // 그 단원 글(제목·요약·설명·퀴즈 물음·보기·해설)에 쓰인 용어만 본다
  const text = [
    lesson.title,
    lesson.summary,
    ...lesson.steps.flatMap((s) =>
      s.kind === "explain"
        ? [s.title, ...s.body]
        : s.kind === "quiz"
          ? [s.question, ...s.options, s.explain]
          : [],
    ),
  ].join("\n");
  termOrderSuite(
    `화투패 익히기 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
