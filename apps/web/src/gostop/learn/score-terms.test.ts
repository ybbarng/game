// 고스톱 점수 세기 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { scoreLessons } from "./score-lessons";

const TERMS: OrderedTerm[] = [
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\*로 나뉘어요/,
  },
  { term: "비광", use: /비광/, define: /\*\*비광\*\*이라고/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  { term: "약", use: /(^|[^가-힣])약/, define: /\*\*약\*\*이라고/ },
  { term: "고도리", use: /고도리/, define: /\*\*고도리\*\*는/ },
  {
    term: "홍단·청단·초단",
    use: /홍단|청단|초단/,
    define: /\*\*홍단\*\*·\*\*청단\*\*·\*\*초단\*\*은/,
  },
  { term: "비띠", use: /비띠/, define: /\*\*비띠\*\*(는|도)/ },
  { term: "국진", use: /국진/, define: /\*\*국진\*\*이라고/ },
];

for (const lesson of scoreLessons()) {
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
    `점수 세기 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
