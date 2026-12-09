// 은하 한 바퀴 튜토리얼이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts). 낱말은 docs/48을 따른다.
import { describe, expect, it } from "vitest";

import {
  earlyUses,
  type OrderedTerm,
  sentencePlaces,
} from "@/tutorial/term-order";
import { termOrderSuite } from "@/tutorial/term-order-suite";

import { GALAXY_LESSONS } from "./tutorial";

const TERMS: OrderedTerm[] = [
  { term: "우주인", use: /우주인/, define: /\*\*우주인\*\*이라고/ },
  { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\*이 서고/ },
  { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
  { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)/ },
  { term: "자산", use: /자산/, define: /\*\*자산\*\*\(별빛/ },
  {
    term: "기본 판·짧은 판",
    use: /기본 판|짧은 판/,
    define: /\(\*\*기본 판\*\*\)/,
  },
  { term: "더블", use: /더블/, define: /\*\*더블\*\*\(주사위 두 개가/ },
  { term: "우주국", use: /우주국/, define: /\*\*카노푸스 우주국\*\*/ },
  {
    term: "정거장 단(1단·2단)",
    use: /\d단(?!원)|단 값|큰 정거장/,
    define: /\*\*정거장 1단\*\*/,
  },
  {
    term: "별자리 완성",
    use: /완성/,
    define: /\*\*별자리 완성\*\*|별자리 완성은 4단원/,
  },
  { term: "공문", use: /공문/, define: /\*\*공문\*\* 칸에 멈추면/ },
  {
    term: "등급·광년",
    use: /등급|광년/,
    define: /\*\*등급\*\*\(숫자가 작을수록/,
  },
  {
    term: "봉투 입찰",
    use: /봉투 입찰|봉투에/,
    define: /봉투 입찰\(6단원\)|\*\*몰래 한 번\*\*/,
  },
  { term: "입문 컴퓨터", use: /입문/, define: /가장 쉬운 단계인 입문/ },
  { term: "맡기기", use: /맡기|맡긴|맡겨/, define: /\*\*우주국에 맡기고\*\*/ },
  { term: "제철", use: /제철/, define: /\*\*제철\*\*이에요/ },
  {
    term: "달의 길",
    use: /달의 길|달이 (있|.+ 위에)/,
    define: /\*\*달의 길\*\*/,
  },
  { term: "유성우의 밤", use: /유성우/, define: /\*\*유성우의 밤\*\*은/ },
  // 중급 「무엇을 살까」·「언제 올릴까」(tutorial-strategy.ts)
  {
    term: "기대 자산",
    use: /기대 자산/,
    define: /\*\*기대 자산\*\*이라고/,
  },
  {
    term: "멈추는 평균",
    use: /멈추는 평균/,
    define: /\*\*멈추는 평균\*\*은 (상대 )?한 사람이/,
  },
  {
    term: "남은 상대 차례",
    use: /남은 상대 차례/,
    define: /\*\*남은 상대 차례\*\*는 상대 수/,
  },
  { term: "외톨이 별", use: /외톨이 별/, define: /\*\*외톨이 별\*\*은/ },
  { term: "잇는 별", use: /잇는 별/, define: /\*\*잇는 별\*\*은/ },
  {
    term: "완성하는 별",
    use: /완성하는 별/,
    define: /\*\*완성하는 별\*\*은/,
  },
  { term: "본전 차례", use: /본전 차례/, define: /\*\*본전 차례\*\*는/ },
  {
    term: "사들이기",
    use: /사들/,
    define: /\*\*사들일\*\* 수 있어요|\*\*사들이기\*\*라고/,
  },
];

termOrderSuite("은하 한 바퀴", GALAXY_LESSONS, TERMS);

/**
 * 단원은 아무 차례로 시작할 수 있어, 단원 안에서 다시 푸는 용어는 그 단원 하나만 읽어도 뜻을 먼저 알리는지 본다
 * (위 시험은 단원 목록 차례로 처음 알린 곳만 본다)
 */
const STANDALONE: Record<string, OrderedTerm[]> = {
  // 초급 「지원금과 별빛 쌓임」(tutorial-salary.ts)
  salary: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "우주국", use: /우주국/, define: /\*\*카노푸스 우주국\*\*/ },
    { term: "공문", use: /공문/, define: /\*\*공문\*\* 칸에 멈추면/ },
  ],
  // 초급 「주사위 합」(tutorial-odds.ts)
  sums: [
    { term: "더블", use: /더블/, define: /\*\*더블\*\*\(주사위 두 개가/ },
    { term: "공문", use: /공문/, define: /지시\(\*\*공문\*\*\)/ },
    { term: "우주국", use: /우주국/, define: /출발 칸은 \*\*우주국\*\*/ },
  ],
  // 중급 「어디에 많이 멈추나」(tutorial-odds.ts)
  where: [
    {
      term: "멈추는 평균",
      use: /멈추는 평균/,
      define: /\*\*멈추는 평균\*\*은 한 사람이/,
    },
    { term: "공문", use: /공문/, define: /지시\(\*\*공문\*\*\)/ },
    { term: "더블", use: /더블/, define: /더블\(주사위 두 개가/ },
    { term: "우주국", use: /우주국/, define: /출발 칸 \*\*우주국\*\*/ },
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 1단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
  ],
  // 중급 「별자리 완성이 승부」(tutorial-complete.ts)
  complete: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 1단이/ },
    {
      term: "이용료",
      use: /이용료/,
      define: /남이 내 별에 멈추면 이용료를 받아요/,
    },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이에요/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*은 별빛에/ },
    { term: "완성 덤", use: /완성 덤|덤/, define: /\*\*완성 덤\*\*도/ },
    {
      term: "봉투 입찰",
      use: /봉투 입찰|입찰/,
      define: /\*\*봉투 입찰\*\*\(모두가/,
    },
    { term: "사들이기", use: /사들/, define: /\*\*사들이기\*\*라고/ },
    { term: "맡긴 별", use: /맡기|맡긴|맡겨/, define: /\*\*맡긴 별\*\*은/ },
    { term: "우주국", use: /우주국/, define: /\*\*우주국\*\*\(게임 속/ },
  ],
  // 중급 「별빛 얼마나 남길까」(tutorial-reserve.ts)
  reserve: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 첫 단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
    { term: "더블", use: /더블/, define: /\*\*더블\*\*\(주사위 두 개가/ },
    { term: "소행성대", use: /소행성대/, define: /\*\*소행성대\*\*로/ },
    { term: "혜성", use: /혜성/, define: /\*\*혜성\*\* 칸에 멈추면/ },
    { term: "우주국", use: /우주국/, define: /\*\*우주국\*\*\(게임 속/ },
    { term: "공문", use: /공문/, define: /\*\*공문\*\* 칸에 멈추면/ },
    { term: "한 단 값", use: /한 단 값/, define: /\*\*한 단 값\*\*/ },
    {
      term: "맡기기",
      use: /맡기|맡긴|맡겨/,
      define: /\*\*우주국에 맡기고\*\*/,
    },
    { term: "운항 중단", use: /운항 중단/, define: /\*\*운항 중단\*\*이에요/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*\(판 끝 순위를/ },
    { term: "큰 정거장", use: /큰 정거장/, define: /\*\*큰 정거장\*\*까지/ },
  ],
  // 고급 「봉투 입찰 값 매기기」(tutorial-auction.ts)
  bid: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 1단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이고/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*으로 정해요/ },
    { term: "완성 덤", use: /완성 덤|덤/, define: /\*\*완성 덤\*\*\(그/ },
    {
      term: "봉투 입찰",
      use: /봉투 입찰|입찰|봉투/,
      define: /\*\*봉투 입찰\*\*이 열려요/,
    },
    { term: "기대 자산", use: /기대 자산/, define: /\*\*기대 자산\*\*은/ },
    {
      term: "멈추는 평균",
      use: /멈추는 평균/,
      define: /\*\*멈추는 평균\*\*은/,
    },
    {
      term: "남은 상대 차례",
      use: /남은 상대 차례/,
      define: /\*\*남은 상대 차례\*\*는/,
    },
    { term: "본전 값", use: /본전 값/, define: /\*\*본전 값\*\*은/ },
  ],
  // 고급 「막기」(tutorial-auction.ts, 미션은 tutorial.ts)
  block: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 1단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이고/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*으로 정해요/ },
    { term: "완성 덤", use: /완성 덤|덤/, define: /\*\*완성 덤\*\*\(그/ },
    { term: "막는 별", use: /막는 별/, define: /\*\*막는 별\*\*은/ },
    {
      term: "봉투 입찰",
      use: /봉투 입찰|입찰|봉투/,
      define: /봉투 입찰\(모두가/,
    },
    { term: "기대 자산", use: /기대 자산/, define: /\*\*기대 자산\*\*은/ },
    {
      term: "멈추는 평균",
      use: /멈추는 평균/,
      define: /\*\*멈추는 평균\*\*은/,
    },
    {
      term: "남은 상대 차례",
      use: /남은 상대 차례/,
      define: /\*\*남은 상대 차례\*\*는/,
    },
    { term: "본전 값", use: /본전 값/, define: /본전 값\(그 값을/ },
    { term: "사들이기", use: /사들/, define: /\*\*사들이기\*\*라고/ },
    {
      term: "맡기기",
      use: /맡기|맡긴|맡겨/,
      define: /\*\*우주국에 맡기고\*\*/,
    },
    { term: "우주국", use: /우주국/, define: /\*\*우주국에 맡기고\*\*/ },
  ],
  // 고급 「제철·달의 길·유성우」(tutorial-seasons.ts)
  seasons: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 첫 단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이고/ },
    { term: "정거장 단(1단·2단)", use: /\d단(?!원)/, define: /첫 단을 1단/ },
    { term: "제철", use: /제철/, define: /\*\*제철\*\*이에요/ },
    {
      term: "달의 길",
      use: /달의 길|달이|달은/,
      define: /\*\*달의 길\*\*을 켠/,
    },
    { term: "유성우의 밤", use: /유성우/, define: /\*\*유성우의 밤\*\*은/ },
  ],
  // 고급 「공문과 관측 의뢰」(tutorial-cards.ts)
  cards: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "우주국", use: /우주국/, define: /\*\*우주국\*\*\(게임 속/ },
    { term: "공문", use: /공문/, define: /\*\*공문\*\* 칸에 멈추면/ },
    { term: "등급", use: /등급/, define: /\*\*등급\*\*\(숫자가 작을수록/ },
    { term: "광년", use: /광년/, define: /광년\(빛이 한 해/ },
    {
      term: "맡기기",
      use: /맡기|맡긴|맡겨/,
      define: /내 별을 우주국에 맡기고/,
    },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이에요/ },
    { term: "관측 의뢰", use: /의뢰/, define: /\*\*관측 의뢰\*\*를 켠/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*으로 정해요/ },
  ],
  // 고급 「판 끝 셈」(tutorial-endgame.ts)
  endgame: [
    { term: "별빛(✦)", use: /별빛|✦/, define: /\*\*별빛\*\*\(✦\)은/ },
    { term: "정거장", use: /정거장/, define: /그 별에 \*\*정거장\*\* 첫 단/ },
    { term: "이용료", use: /이용료/, define: /정거장 \*\*이용료\*\*/ },
    { term: "별자리 완성", use: /완성/, define: /\*\*별자리 완성\*\*이고/ },
    { term: "한 단 값", use: /한 단 값/, define: /\*\*한 단 값\*\*이라고/ },
    { term: "자산", use: /자산/, define: /\*\*자산\*\*은 별빛에/ },
    { term: "완성 덤", use: /완성 덤|덤/, define: /\*\*완성 덤\*\*을 더한/ },
    { term: "별 몫", use: /별 몫/, define: /\(\*\*별 몫\*\*\)/ },
    { term: "우주국", use: /우주국/, define: /\*\*우주국\*\*\(게임 속/ },
    { term: "맡기기", use: /맡기|맡긴|맡겨/, define: /\*\*맡기면\*\*/ },
  ],
};

describe("단원 하나만 읽어도 다시 푸는 용어의 뜻을 먼저 알린다", () => {
  it.each(Object.entries(STANDALONE))("%s", (id, terms) => {
    const lesson = GALAXY_LESSONS.filter((l) => l.id === id);
    expect(lesson).toHaveLength(1);
    expect(earlyUses(sentencePlaces(lesson), terms)).toEqual([]);
    // 단원 목록에 먼저 보이는 제목·요약은 단원 밖이라, 단원이 푸는 용어 가운데 사들이기는 쓰지 않는다
    const [l] = lesson;
    expect(`${l?.title} ${l?.summary}`).not.toMatch(/사들/);
  });
});
