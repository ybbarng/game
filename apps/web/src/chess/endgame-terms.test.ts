// 기본 엔드게임 단원이 용어의 뜻을 먼저 알리고 쓰는지 본다(tutorial/term-order.ts).
// 수 배우기는 규칙 배우기 다음에 오므로, 규칙 배우기 단원을 앞에 이어 읽는다(체크·스테일메이트 등은 거기서 배운다).
import type { KxkPiece } from "@game/chess-ai";
import { describe, expect, it } from "vitest";

import {
  earlyUses,
  lessonPlaces,
  type OrderedTerm,
  splitSentences,
  type TextPlace,
} from "@/tutorial/term-order";

import { DRAW_DEFENSE_SET } from "./draw-defense-quiz";
import { endgamePages } from "./endgame";
import { QP_JUDGE_SET } from "./kqkp-quiz";
import { RP_JUDGE_SET } from "./krkp-quiz";
import { explainReading, readingHint } from "./reading";
import { CHESS_LESSONS } from "./tutorial";

const TERMS: OrderedTerm[] = [
  { term: "킹", use: /킹/, define: /\*\*킹\*\*은 각 편의 왕/ },
  { term: "룩", use: /룩/, define: /\*\*룩\*\*은 가로·세로/ },
  { term: "퀸", use: /퀸/, define: /\*\*퀸\*\*은 룩과 비숍/ },
  { term: "체크메이트", use: /체크메이트/, define: /\(\*\*체크메이트\*\*\)/ },
  { term: "체크", use: /체크(?!메이트)/, define: /\*\*체크\*\*예요/ },
  {
    term: "스테일메이트",
    use: /스테일메이트/,
    define: /\(\*\*스테일메이트\*\*\)/,
  },
  {
    term: "칸 이름(e4)",
    use: /(^|[^A-Za-z])[a-h][1-8]/,
    define: /세로줄은 왼쪽부터 a~h/,
  },
  { term: "50수 규칙", use: /50수 규칙/, define: /50수 규칙이라고 해요/ },
  { term: "막는 줄", use: /막는 줄/, define: /\*\*막는 줄\*\*이라고/ },
  {
    term: "흑 킹 쪽",
    use: /흑 킹 쪽(?!으로)/,
    define: /\*\*흑 킹 쪽\*\*이라고/,
  },
  { term: "바로 너머 줄", use: /바로 너머 줄/, define: /\*\*바로 너머 줄\*\*/ },
  { term: "바로 이쪽 줄", use: /바로 이쪽 줄/, define: /\*\*바로 이쪽 줄\*\*/ },
  {
    term: "마주 보기",
    use: /마주 (보|봐|볼)/,
    define: /마주 보게\*\*\(한 칸 띄우고|\*\*마주 보기\*\*라고/,
  },
  { term: "마주 볼 칸", use: /마주 볼 칸/, define: /\*\*마주 볼 칸\*\*/ },
  {
    term: "가장자리 줄",
    use: /가장자리 줄/,
    define: /\*\*가장자리\*\*로|\*\*가장자리 줄\*\*/,
  },
];

describe.each(["Q", "R"] as const)(
  "%s 엔드게임 단원 용어 순서",
  (piece: KxkPiece) => {
    const places: TextPlace[] = [
      ...lessonPlaces(CHESS_LESSONS),
      ...endgamePages(piece).map((page, i) => ({
        where: `엔드게임 ${i + 1}쪽(${page.title})`,
        group: CHESS_LESSONS.length,
        text: [page.title, ...page.body].join("\n"),
      })),
    ];

    it("뜻을 알리기 전에 쓴 용어가 없다", () => {
      expect(earlyUses(places, TERMS)).toEqual([]);
    });
  },
);

/** 룩 둘 단원이 규칙 배우기에서 이어 쓰는 용어(규칙 배우기 단원을 앞에 이어 읽는다) */
const RULE_TERMS = TERMS.filter((t) =>
  [
    "킹",
    "룩",
    "체크메이트",
    "체크",
    "스테일메이트",
    "칸 이름(e4)",
    "50수 규칙",
    "가장자리 줄",
  ].includes(t.term),
);

/**
 * 룩 둘 사다리 메이트 단원이 새로 알리는 용어. 퀸·룩 하나 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다.
 * 「앞쪽」·「옆으로」처럼 규칙 배우기에서 보통 뜻으로 쓰는 말도 있어, 이 단원의 쪽만 본다
 */
const LADDER_TERMS: OrderedTerm[] = [
  {
    term: "사다리 메이트",
    use: /사다리 메이트/,
    define: /\*\*사다리 메이트\*\*/,
  },
  { term: "미는 쪽", use: /미는 쪽/, define: /\*\*미는 쪽\*\*/ },
  { term: "나란한 줄", use: /나란한 줄/, define: /\*\*나란한 줄\*\*/ },
  { term: "엇갈리는 줄", use: /엇갈리는 줄/, define: /\*\*엇갈리는 줄\*\*/ },
  { term: "흑 킹 줄", use: /흑 킹 줄/, define: /\*\*흑 킹 줄\*\*/ },
  { term: "바로 뒤 줄", use: /바로 뒤 줄/, define: /\*\*바로 뒤 줄\*\*/ },
  { term: "둘째 뒤 줄", use: /둘째 뒤 줄/, define: /\*\*둘째 뒤 줄\*\*/ },
  { term: "앞쪽", use: /앞쪽/, define: /\*\*앞쪽\*\*/ },
  { term: "옆으로 몇 칸", use: /옆으로/, define: /\*\*옆으로 몇 칸\*\*/ },
  { term: "킹 걸음 수", use: /킹 걸음/, define: /\*\*킹 걸음 수\*\*/ },
  { term: "지키는 룩", use: /지키는 룩/, define: /\*\*지키는 룩\*\*/ },
  { term: "먼 칸", use: /먼 칸/, define: /\*\*먼 칸\*\*/ },
  { term: "준비된 칸", use: /준비된 칸/, define: /\*\*준비된 칸\*\*/ },
];

/** 킹과 폰 단원이 규칙 배우기에서 이어 쓰는 용어 */
const PAWN_RULE_TERMS: OrderedTerm[] = [
  ...RULE_TERMS.filter((t) => t.term !== "룩" && t.term !== "50수 규칙"),
  { term: "폰", use: /폰/, define: /작은 기물 8개는 \*\*폰\*\*/ },
  { term: "승급", use: /승급/, define: /\(승급\)/ },
  {
    term: "가로줄",
    use: /가로줄/,
    define: /가로줄은 백 쪽부터 1~8/,
  },
];

/**
 * 킹과 폰 단원이 새로 알리는 용어. 다른 엔드게임 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다.
 * 「마주 보기」는 퀸·룩 단원에도 있지만 이 단원은 같은 세로줄만 보니 다시 알린다
 */
const PAWN_TERMS: OrderedTerm[] = [
  {
    term: "앞",
    use: /(두|한) 줄 앞|더 앞|보다 앞|앞의 칸|바로 앞|앞으로/,
    define: /\*\*앞\*\*은/,
  },
  { term: "폰의 사각형", use: /사각형/, define: /\*\*폰의 사각형\*\*/ },
  { term: "이기는 칸", use: /이기는 칸/, define: /\*\*이기는 칸\*\*/ },
  {
    term: "마주 보기",
    use: /마주 (보|봐|본|볼)/,
    define: /\*\*마주 보기\*\*라고/,
  },
];

describe("킹과 폰 단원 용어 순서(문장마다)", () => {
  // 쪽 머리글(「폰의 사각형」)은 그 쪽이 뜻을 알릴 용어의 이름표라 본문 문장만 본다
  const pawn: TextPlace[] = endgamePages("P").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `킹과 폰 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...pawn], PAWN_RULE_TERMS),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(pawn, PAWN_TERMS)).toEqual([]);
  });
});

/**
 * 필리도르 자리 단원(룩 끝내기)이 새로 알리는 용어. 다른 엔드게임 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다.
 * 「셋째 줄」은 「셋째 줄 칸」처럼도 쓴다. 규칙 배우기 낱말(킹·룩·폰·승급·가로줄 등)은 그 뒤에 쓰는지 따로 본다
 */
const PHILIDOR_TERMS: OrderedTerm[] = [
  { term: "지키는 쪽", use: /지키는 쪽/, define: /\*\*지키는 쪽\*\*/ },
  { term: "승급 칸", use: /승급 칸/, define: /\*\*승급 칸\*\*/ },
  { term: "패스 폰", use: /패스 폰/, define: /\*\*패스 폰\*\*/ },
  { term: "타라시 규칙", use: /타라시 규칙/, define: /\*\*타라시 규칙\*\*/ },
  {
    term: "필리도르 자리",
    use: /필리도르 자리/,
    define: /\*\*필리도르 자리\*\*/,
  },
  { term: "셋째 줄", use: /셋째 줄/, define: /\*\*셋째 줄\*\*/ },
  { term: "뒤에서 체크", use: /뒤에서 체크/, define: /\*\*뒤에서 체크\*\*/ },
  {
    term: "룩을 바꾼다",
    use: /룩을 바꾸|룩을 바꿔|룩을 바꾼/,
    define: /\*\*룩을 바꾼다\*\*/,
  },
];

describe("필리도르 자리 단원 용어 순서(문장마다)", () => {
  // 쪽 머리글(「필리도르 자리」)은 그 쪽이 뜻을 알릴 용어의 이름표라 본문 문장만 본다
  const philidor: TextPlace[] = endgamePages("PH").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `필리도르 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    const ruleTerms = [
      ...PAWN_RULE_TERMS,
      ...TERMS.filter((t) => t.term === "룩" || t.term === "퀸"),
    ];
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...philidor], ruleTerms),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(philidor, PHILIDOR_TERMS)).toEqual([]);
  });
});

/**
 * 루세나 자리 단원(룩 끝내기, 이기는 쪽)이 새로 알리는 용어. 필리도르 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다
 */
const LUCENA_TERMS: OrderedTerm[] = [
  { term: "이기는 쪽", use: /이기는 쪽/, define: /\*\*이기는 쪽\*\*/ },
  { term: "승급 칸", use: /승급 칸/, define: /\*\*승급 칸\*\*/ },
  { term: "루세나 자리", use: /루세나 자리/, define: /\*\*루세나 자리\*\*/ },
  { term: "흑 킹 쪽", use: /흑 킹 쪽/, define: /\*\*흑 킹 쪽\*\*/ },
  { term: "다리 놓기", use: /다리 놓|다리를 놓/, define: /\*\*다리 놓기\*\*/ },
  { term: "옆 체크", use: /옆 체크/, define: /\*\*옆 체크\*\*/ },
  {
    term: "자르는 세로줄",
    use: /자르는 세로줄/,
    define: /\*\*자르는 세로줄\*\*/,
  },
];

describe("루세나 자리 단원 용어 순서(문장마다)", () => {
  // 쪽 머리글(「루세나 자리」·「다리 놓기」)은 그 쪽이 뜻을 알릴 용어의 이름표라 본문 문장만 본다
  const lucena: TextPlace[] = endgamePages("LU").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `루세나 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    const ruleTerms = [
      ...PAWN_RULE_TERMS,
      ...TERMS.filter((t) => t.term === "룩" || t.term === "퀸"),
    ];
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...lucena], ruleTerms),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(lucena, LUCENA_TERMS)).toEqual([]);
  });
});

/**
 * 비숍과 나이트 단원이 새로 알리는 용어. 다른 엔드게임 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다.
 * 쪽 머리글(「비숍 색 구석」·「W 기동」)은 그 쪽이 뜻을 알릴 용어의 이름표라 본문 문장만 본다
 */
const KBNK_TERMS: OrderedTerm[] = [
  { term: "비숍 색", use: /비숍 색/, define: /\*\*비숍 색\*\*/ },
  { term: "바른 구석", use: /바른 구석/, define: /\*\*바른 구석\*\*/ },
  { term: "잘못된 구석", use: /잘못된 구석/, define: /\*\*잘못된 구석\*\*/ },
  { term: "W 기동", use: /W 기동/, define: /\*\*W 기동\*\*/ },
  { term: "수순", use: /수순/, define: /\*\*수순\*\*/ },
];

describe("비숍과 나이트 단원 용어 순서(문장마다)", () => {
  const kbnk: TextPlace[] = endgamePages("BN").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `비숍과 나이트 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    const ruleTerms: OrderedTerm[] = [
      ...PAWN_RULE_TERMS,
      ...TERMS.filter((t) => t.term === "룩" || t.term === "퀸"),
      { term: "비숍", use: /비숍/, define: /\*\*비숍\*\*은 대각선/ },
      { term: "나이트", use: /나이트/, define: /\*\*나이트\*\*는 두 칸/ },
    ];
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...kbnk], ruleTerms),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(kbnk, KBNK_TERMS)).toEqual([]);
  });
});

/**
 * 퀸 대 폰 단원이 새로 알리는 용어. 다른 엔드게임 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다
 */
const QP_TERMS: OrderedTerm[] = [
  { term: "표", use: /표(로|를|는|가|의)/, define: /\*\*표\*\*/ },
  { term: "수순", use: /수순/, define: /\*\*수순\*\*/ },
  { term: "이기는 칸", use: /이기는 칸/, define: /\*\*이기는 칸\*\*/ },
  { term: "폰 쪽 구석", use: /폰 쪽 구석/, define: /\*\*폰 쪽 구석\*\*/ },
  { term: "승급 칸", use: /승급 칸/, define: /\*\*승급 칸\*\*/ },
  { term: "가운데 폰", use: /가운데 폰/, define: /\*\*가운데 폰\*\*/ },
  { term: "나이트 폰", use: /나이트 폰/, define: /\*\*나이트 폰\*\*/ },
  { term: "비숍 폰", use: /비숍 폰/, define: /\*\*비숍 폰\*\*/ },
  { term: "룩 폰", use: /룩 폰/, define: /\*\*룩 폰\*\*/ },
];

describe("퀸 대 폰 단원 용어 순서(문장마다)", () => {
  const qp: TextPlace[] = endgamePages("QP").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `퀸 대 폰 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    const ruleTerms = [
      ...PAWN_RULE_TERMS,
      ...TERMS.filter((t) => t.term === "퀸"),
    ];
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...qp], ruleTerms),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(qp, QP_TERMS)).toEqual([]);
  });

  it("문제 묶음 「퀸 대 폰: 이기나 비기나」도 이 묶음만 열어 읽어도 용어의 뜻을 먼저 알린다(설명 쪽 → 물음·해설·도움말)", () => {
    const set = QP_JUDGE_SET;
    const judge: TextPlace[] = [
      ...set.pages.flatMap((page, i) =>
        splitSentences(page.body.join("\n")).map((sentence, k) => ({
          where: `퀸 대 폰 문제 설명 ${i + 1}쪽 ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
      ...set.quizzes.flatMap((q) =>
        splitSentences(
          [q.question, ...explainReading(q), readingHint(q.ask)].join("\n"),
        ).map((sentence, k) => ({
          where: `${q.id} ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
    ];
    // 문제 묶음은 연습·표·수순을 말하지 않는다(그 둘은 강의 용어)
    const terms = QP_TERMS.filter((t) => t.term !== "표" && t.term !== "수순");
    expect(earlyUses(judge, terms)).toEqual([]);
  });
});

/**
 * 룩 대 폰 단원이 새로 알리는 용어. 퀸 대 폰 단원과 따로 읽어도 되게 이 단원 안에서 처음부터 알린다
 */
const RP_TERMS: OrderedTerm[] = [
  { term: "표", use: /표(로|를|는|가|의)/, define: /\*\*표\*\*/ },
  { term: "수순", use: /수순/, define: /\*\*수순\*\*/ },
  { term: "승급 칸", use: /승급 칸/, define: /\*\*승급 칸\*\*/ },
  { term: "자르기", use: /자르|자른|잘라|잘랐/, define: /\*\*자르기\*\*/ },
  { term: "경주", use: /경주/, define: /\*\*경주\*\*/ },
  { term: "폰 곁", use: /폰 곁/, define: /\*\*폰 곁\*\*/ },
];

describe("룩 대 폰 단원 용어 순서(문장마다)", () => {
  const rp: TextPlace[] = endgamePages("RP").flatMap((page, i) =>
    splitSentences(page.body.join("\n")).map((sentence, k) => ({
      where: `룩 대 폰 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
      group: CHESS_LESSONS.length,
      text: sentence,
    })),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    const ruleTerms = [
      ...PAWN_RULE_TERMS,
      ...TERMS.filter((t) => t.term === "룩"),
    ];
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...rp], ruleTerms),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(rp, RP_TERMS)).toEqual([]);
  });

  it("문제 묶음 「룩 대 폰: 자르기와 경주 세기」도 이 묶음만 열어 읽어도 용어의 뜻을 먼저 알린다(설명 쪽 → 물음·해설·도움말)", () => {
    const set = RP_JUDGE_SET;
    const judge: TextPlace[] = [
      ...set.pages.flatMap((page, i) =>
        splitSentences(page.body.join("\n")).map((sentence, k) => ({
          where: `룩 대 폰 문제 설명 ${i + 1}쪽 ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
      ...set.quizzes.flatMap((q) =>
        splitSentences(
          [q.question, ...explainReading(q), readingHint(q.ask)].join("\n"),
        ).map((sentence, k) => ({
          where: `${q.id} ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
    ];
    // 문제 묶음은 연습·표·수순을 말하지 않는다(그 둘은 강의 용어)
    const terms = RP_TERMS.filter((t) => t.term !== "표" && t.term !== "수순");
    expect(earlyUses(judge, terms)).toEqual([]);
  });
});

/** 스테일메이트로 비기는 수비 묶음이 새로 알리는 용어. 규칙 배우기·다른 끝내기 묶음을 읽지 않아도 되게 이 묶음 안에서 처음부터 알린다 */
const DD_TERMS: OrderedTerm[] = [
  {
    term: "스테일메이트",
    use: /스테일메이트/,
    define: /\*\*스테일메이트\*\*/,
  },
  { term: "승급 칸", use: /승급 칸/, define: /\*\*승급 칸\*\*/ },
  { term: "폰 곁", use: /폰 곁/, define: /\*\*폰 곁\*\*/ },
  { term: "비숍 폰", use: /비숍 폰/, define: /\*\*비숍 폰\*\*/ },
  { term: "무한 체크", use: /무한 체크/, define: /\*\*무한 체크\*\*/ },
  { term: "요새", use: /요새/, define: /\*\*요새\*\*/ },
];

describe("스테일메이트로 비기는 수비 묶음 용어 순서(문장마다)", () => {
  it("이 묶음만 열어 읽어도 용어의 뜻을 먼저 알린다(설명 쪽 → 물음·해설·도움말)", () => {
    const set = DRAW_DEFENSE_SET;
    const places: TextPlace[] = [
      ...set.pages.flatMap((page, i) =>
        splitSentences(page.body.join("\n")).map((sentence, k) => ({
          where: `비기는 수비 설명 ${i + 1}쪽 ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
      ...set.quizzes.flatMap((q) =>
        splitSentences(
          [q.question, ...explainReading(q), readingHint(q.ask)].join("\n"),
        ).map((sentence, k) => ({
          where: `${q.id} ${k + 1}번째 문장`,
          group: CHESS_LESSONS.length,
          text: sentence,
        })),
      ),
    ];
    expect(earlyUses(places, DD_TERMS)).toEqual([]);
  });
});

describe("룩 둘 사다리 메이트 단원 용어 순서(문장마다)", () => {
  const ladder: TextPlace[] = endgamePages("RR").flatMap((page, i) =>
    splitSentences([page.title, ...page.body].join("\n")).map(
      (sentence, k) => ({
        where: `사다리 메이트 ${i + 1}쪽(${page.title}) ${k + 1}번째 문장`,
        group: CHESS_LESSONS.length,
        text: sentence,
      }),
    ),
  );

  it("규칙 배우기에서 배운 용어는 그 뒤에 쓴다", () => {
    expect(
      earlyUses([...lessonPlaces(CHESS_LESSONS), ...ladder], RULE_TERMS),
    ).toEqual([]);
  });

  it("이 단원이 새로 알리는 용어는 뜻을 알린 문장부터 쓴다", () => {
    expect(earlyUses(ladder, LADDER_TERMS)).toEqual([]);
  });
});
