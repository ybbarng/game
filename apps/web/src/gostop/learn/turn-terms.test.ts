// 고스톱 「한 차례」 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { allTurnLessons } from "./turn-lessons";

const TERMS: OrderedTerm[] = [
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*,/ },
  { term: "더미", use: /더미/, define: /\*\*더미\*\*라고/ },
  { term: "먹다", use: /먹/, define: /\*\*먹는다\*\*고|\*\*먹은 패\*\*라고/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|(^|[^가-힣])띠|(^|[^가-힣])피(?!를 받)/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\*로 나뉘어요/,
  },
  { term: "보통 피", use: /보통 피/, define: /보통 피라고 불러요/ },
  { term: "쌍피", use: /쌍피/, define: /\*\*쌍피\*\*라고/ },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "상대", use: /상대/, define: /\*\*상대\*\*라고/ },
  { term: "셋이서", use: /셋이서/, define: /「셋이서」라고/ },
  {
    term: "고를 부른다",
    use: /고를 부르|고를 불렀/,
    define: /「고를 부른다」고/,
  },
  {
    term: "선",
    use: /(^|[^가-힣])선(이|은|을|의)?(?![가-힣])/,
    define: /\*\*선\*\*이라고/,
  },
  { term: "뻑", use: /뻑/, define: /\*\*뻑\*\*:/ },
  { term: "자뻑", use: /자뻑/, define: /\*\*자뻑\*\*:/ },
  { term: "피를 받는다", use: /피를 (받|가져)/, define: /「피를 받는다」고/ },
  { term: "쪽", use: /(^|[^가-힣])쪽(이|·|:)/, define: /\*\*쪽\*\*:/ },
  { term: "따닥", use: /따닥/, define: /\*\*따닥\*\*:/ },
  { term: "싹쓸이", use: /싹쓸이/, define: /\*\*싹쓸이\*\*:/ },
  {
    term: "판의 마지막 차례",
    use: /마지막 차례/,
    define: /「판의 마지막 차례」라고/,
  },
  { term: "점수가 난다", use: /점수가 나/, define: /「점수가 난다」고/ },
  {
    term: "고·스톱",
    use: /(^|[^가-힣])고(를|·)|(?<!고)스톱/,
    define: /\*\*고\*\*: 판을 이어 가요\. \*\*스톱\*\*:/,
  },
  { term: "나가리", use: /나가리/, define: /\*\*나가리\*\*:/ },
];

for (const lesson of allTurnLessons()) {
  // 그 단원 글(제목·요약·설명·퀴즈 물음·보기·해설)에 쓰인 용어만 본다
  const text = [
    lesson.title,
    lesson.summary,
    ...lesson.steps.flatMap((s) =>
      s.kind === "explain"
        ? [s.title, ...s.body]
        : s.kind === "quiz"
          ? [s.question, ...s.options, s.explain]
          : [s.title, s.objective, s.hint, s.success, s.fail],
    ),
  ].join("\n");
  termOrderSuite(
    `한 차례 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
