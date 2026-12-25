// 마이티 튜토리얼이 용어의 뜻을 먼저 알리고 쓰는지 본다(term-order.ts). 설명 단계 아래 용어 칸도 그 단계 글로 읽는다.
import { describe, expect, it } from "vitest";

import { GLOSSARY } from "./glossary";
import { LESSONS } from "./lessons";
import {
  earlySummaryUses,
  earlyUses,
  lessonPlaces,
  lessonSummaries,
  type OrderedTerm,
} from "./term-order";

const TERMS: OrderedTerm[] = [
  { term: "턴", use: /턴/, define: /한 바퀴를 \*\*턴\*\*/ },
  { term: "초구·막구", use: /초구|막구/, define: /첫 턴은 초구/ },
  {
    term: "점수 카드",
    use: /점수 카드/,
    define: /\*\*10·J·Q·K·A\*\*가 점수 카드/,
  },
  { term: "공약", use: /공약/, define: /\*\*공약\*\*을 걸어요/ },
  { term: "주공", use: /주공/, define: /\*\*주공\*\*이 돼요/ },
  { term: "프렌드", use: /프렌드/, define: /\(\*\*프렌드\*\*\)/ },
  { term: "여당·야당", use: /여당|야당/, define: /\*\*여당\*\*/ },
  {
    term: "선(턴에서 맨 처음 내는 사람)",
    use: /선이 |선 무늬|선으로|다음 선|첫 턴의 선/,
    define: /\*\*선\*\*이라고/,
  },
  { term: "기루다", use: /기루다/, define: /\*\*기루다\*\*로 정해요/ },
  { term: "간", use: /간을|간 치기|\*\*간\*\*/, define: /\*\*간\*\*이라고/ },
  { term: "조커콜", use: /조커콜|쪼콜/, define: /"조커콜!"을 외치면/ },
  { term: "표준 규칙", use: /표준 규칙/, define: /\*\*표준 규칙\*\*/ },
  { term: "딜러", use: /딜러/, define: /\*\*딜러\*\*/ },
  { term: "선거·출마·당선", use: /선거|출마|당선/, define: /\*\*선거\*\*/ },
  { term: "딜미스", use: /딜미스/, define: /선언하는 것을 \*\*딜미스\*\*/ },
  {
    term: "기루다 빼기",
    use: /기루다 빼기|기루다를 빼|기루다부터 빼/,
    define: /\*\*야당의 기루다가 나오게 하는 것을 「기루다 빼기」\*\*라고/,
  },
  { term: "노기루다", use: /노기루다|노기/, define: /\*\*노기루다\*\*/ },
  {
    term: "바닥 카드",
    use: /바닥 카드|바닥에/,
    define: /\*\*바닥 카드\*\* 3장/,
  },
  { term: "물패", use: /물패/, define: /\*\*물패\*\*라고/ },
  { term: "득점", use: /득점/, define: /\*\*득점\*\*/ },
  { term: "런·백런", use: /(^|[^가-힣])런|백런/, define: /\*\*런\*\*\(20장/ },
  { term: "노프렌드", use: /노프렌드|노프/, define: /\*\*노프렌드\*\*/ },
  { term: "패(손에 든 카드)", use: /(^|[^가-힣])패/, define: /\*\*패\*\*라고/ },
  { term: "정석", use: /정석/, define: /\*\*정석\*\*이라고/ },
  {
    term: "우리 편·상대편",
    use: /우리 편|상대편/,
    define: /나와 같은 편을 \*\*우리 편\*\*/,
  },
  {
    term: "점수가 실린 턴",
    use: /실린|실렸/,
    define: /「점수가 실린 턴」이라고/,
  },
  { term: "흘리기", use: /흘리|흘려/, define: /\*\*흘리기\*\*라고/ },
  {
    term: "점수 싣기",
    use: /싣[기고]|실[을으어]/,
    define: /\*\*점수 싣기\*\*라고/,
  },
  { term: "못 본 카드", use: /못 본/, define: /\*\*못 본 카드\*\*라고/ },
  { term: "탑", use: /(^|[^가-힣])탑/, define: /\*\*탑\*\*이라고/ },
  { term: "확률", use: /확률/, define: /나타낸 것이 \*\*확률\*\*이에요/ },
  { term: "조합", use: /조합/, define: /\*\*조합\*\*이라고/ },
  { term: "기댓값", use: /기댓값/, define: /평균을 \*\*기댓값\*\*이라고/ },
  {
    term: "선 넘기기",
    use: /선 넘기|선[을이] [^.]{0,12}넘[기어겨길]/,
    define: /\*\*선 넘기기\*\*라고/,
  },
  { term: "고수 컴퓨터", use: /고수 컴퓨터/, define: /\*\*고수 컴퓨터\*\*/ },
  // 복기 단원(review-lessons.ts)
  {
    // 숫자(「평균을 뺀 수」)나 「할 수 있다」가 아닌, 내가 한 번 고른 것
    term: "수",
    use: /(좋은|괜찮은|아쉬운|나쁜) 수(?![가-힣]*(있|없))/,
    define: /\*\*수\*\*라고 불러요/,
  },
  { term: "복기", use: /복기/, define: /\*\*복기\*\*라고/ },
  { term: "평가", use: /평가/, define: /내 수의 \*\*평가\*\*가 나와요/ },
  { term: "해설", use: /해설/, define: /적은 글이 \*\*해설\*\*이에요/ },
  {
    term: "평균 돈",
    use: /평균 돈/,
    define: /이것이 해설의 「평균 돈」이에요/,
  },
];

const termText = (id: string) => {
  const t = GLOSSARY.find((g) => g.id === id);
  return t ? `${t.term} ${t.meaning}` : "";
};
const PLACES = lessonPlaces(LESSONS, termText);

describe("마이티 튜토리얼 용어", () => {
  it(`용어 ${TERMS.length}개: 모두 뜻을 알린 뒤에 쓴다`, () => {
    expect(earlyUses(PLACES, TERMS)).toEqual([]);
  });

  it("단원 목록의 제목·요약은 그 단원까지 뜻을 알린 용어만 쓴다", () => {
    expect(earlySummaryUses(lessonSummaries(LESSONS), PLACES, TERMS)).toEqual(
      [],
    );
  });
});
