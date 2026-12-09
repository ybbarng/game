// 고스톱 정산 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절) 단원마다 따로 읽는다: 앞 단원에서 알린 뜻에 기대지 않는다.
import type { OrderedTerm } from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { settleLessons } from "./settle-lessons";

const TERMS: OrderedTerm[] = [
  { term: "정산", use: /정산/, define: /\*\*정산\*\*이라고/ },
  {
    term: "고",
    use: /고(를|와) |\d고/,
    define: /이어 가는 \*\*고\*\*와/,
  },
  { term: "스톱", use: /스톱/, define: /\*\*스톱\*\* 가운데/ },
  { term: "먹은 패", use: /먹은 패/, define: /\*\*먹은 패\*\*라고/ },
  {
    term: "광·열끗·띠·피",
    use: /광|열끗|띠|(^|[^가-힣])피/,
    define: /\*\*광\*\*·\*\*열끗\*\*·\*\*띠\*\*·\*\*피\*\*로 나뉘어요/,
  },
  { term: "맞고", use: /맞고/, define: /\*\*맞고\*\*라고/ },
  { term: "고 덤", use: /고 덤/, define: /\*\*고 덤\*\*:/ },
  { term: "손패", use: /손패/, define: /\*\*손패\*\*,/ },
  { term: "바닥", use: /바닥/, define: /\*\*바닥\*\*이라고/ },
  { term: "흔들기", use: /흔들/, define: /\*\*흔들기\*\*:/ },
  { term: "폭탄", use: /폭탄/, define: /\*\*폭탄\*\*:/ },
  { term: "나가리", use: /나가리/, define: /\*\*나가리\*\*:/ },
  { term: "총통", use: /총통/, define: /\*\*총통\*\*:/ },
  { term: "박", use: /(^|[^가-힣])박/, define: /\*\*박\*\*이라고/ },
  { term: "피박", use: /피박/, define: /\*\*피박\*\*:/ },
  { term: "광박", use: /광박/, define: /\*\*광박\*\*:/ },
  { term: "멍박", use: /멍박/, define: /\*\*멍박\*\*:/ },
  { term: "고박", use: /고박/, define: /\*\*고박\*\*:/ },
  { term: "독박", use: /독박/, define: /\*\*독박\*\*:/ },
  { term: "국진", use: /국진/, define: /\*\*국진\*\*이라고/ },
  { term: "점당 값", use: /점당/, define: /\*\*점당 값\*\*이라고/ },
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
    `정산 ${lesson.title}`,
    [lesson],
    TERMS.filter((t) => t.use.test(text)),
  );
}
