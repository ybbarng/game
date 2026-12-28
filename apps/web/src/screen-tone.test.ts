/*
 * 게임 화면 글 말투(docs/standing-rules.md 3절): 상태 줄·안내·규칙 한눈에·옵션 설명·컴퓨터 단계 설명·업적·기록 화면 글은
 * 해요체 + 마침표 문장이거나, 사실을 「·」로 이은 마침표 없는 꼬리표다. 판정은 대국·다시 보기 해설과 같은
 * `lineProblems`(review/tone.ts). 제목·단추 이름·칩은 서술어로 끝나지 않아 저절로 걸리지 않는다.
 * 컴포넌트 안에 박힌 글까지 보려고 소스 파일에서 글을 뽑아(`lib/source-texts.ts`) 본다.
 */
import { describe, expect, it } from "vitest";
import { sourceTexts } from "@/lib/source-texts";
import { lineProblems } from "@/review/tone";
import { sentenceProblem, sentencesOf } from "@/study/tone";

const files: Record<string, string> = import.meta.glob(
  [
    "./{baduk,baseball,chess,galaxy,game,gostop,hearts,hwatu,janggi,minhwatu,nyrongppong,omok,onecard,yut,review,stats,components}/**/*.{ts,tsx}",
    // 게임 목록 한 줄 소개(해요체 문장, 2026-11-24 사용자)
    "./games/registry.ts",
    // 온라인 방 안내와 판 끝 검증 실패 사유(검증 알림 「공정성 확인 실패: …」에 그대로 들어간다)
    "./net/**/*.ts",
    // 없는 주소 화면(별 따기와 함께 쓴다)
    "./app/not-found.tsx",
    // 엔진이 돌려주는 거절 사유(잘못 누르면 화면 알림으로 그대로 보인다)와 멘탈 포커 검증 실패 사유
    "../../../packages/{*-engine,engine,core,fair-play}/src/**/*.ts",
    "!./**/*.test.{ts,tsx}",
    "!./**/*.strength.ts", // 웹 bench(시험 이름은 화면 글이 아님)
    "!../../../packages/**/*.{test,strength,bench}.ts",
    "!../../../packages/**/*-fixture.ts",
    "!../../../packages/core/src/josa.ts", // 조사 도우미(「이에요」·「예요」는 글이 아니라 고를 조사 조각)
    "!./net/*-case.ts", // 시험 이름표
    "!./net/chat.ts", // 빠른 채팅(「아깝다」)은 사람이 하는 말
    "!../../../packages/galaxy-engine/src/{cards,requests}.ts", // 우주국 공문은 「~습니다」(docs/48 「말투」)
    // 따로 정한 말투나 따로 보는 시험이 있는 글
    "!./components/learn/**", // 보안 배우기: 학습 글, learn-terms.test.tsx
    "!./components/security/**", // 보안 설명(/security)
    "!./components/brand/**", // 사이트 이름·검색 설명(꾸밈 글)
    "!./components/tutorial/**",
    "!./components/study/**",
    "!./*/tutorial.ts", // 튜토리얼(해요체로 써 있고, 용어 순서 시험이 본다)
    // 윷 말 길·쓰는 차례 퀴즈를 엔진으로 만드는 파일: 보기가 단추 글(「판에서 나요」)이고 해설은 문장 조각을 이어 만든다.
    // 만든 질문·해설은 tutorial-paths.test.ts가 study/tone 판정으로 본다. 파일 하나만 빼고 꼴(tutorial-*.ts)로 넓히지 않는다
    "!./yut/tutorial-paths.ts",
    // 장기 「이 기물로 외통할 수 있나」 단원: 보기가 단추 글이다. 설명·해설은 janggi/study-text.test.ts가 study/tone 판정으로 본다
    "!./janggi/material-lesson.ts",
    // 윷 확률·말 재기 퀴즈: 보기가 단추 글(「줄어요」)이다. 설명·질문·해설은 tutorial-odds.test.ts가 study/tone 판정으로 본다
    "!./yut/tutorial-odds.ts",
    // 은하 「무엇을 살까」·「언제 올릴까」: 보기가 단추 글(「늘어요」·「아무것도 하지 않는다」)이고 해설은 사실 조각을 이어 만든다.
    // 설명·질문·해설은 tutorial-strategy.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-strategy.ts",
    // 은하 「별자리 완성이 승부」: 보기가 단추 글(「완성해요」·「사들일 수 없어요」)이고 해설은 사실 조각을 이어 만든다.
    // 설명·질문·해설은 tutorial-complete.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-complete.ts",
    // 은하 「지원금과 별빛 쌓임」·「주사위 합」·「어디에 많이 멈추나」: 보기가 단추 글(「똑같이 받아요」·「거의 같아요」)이고
    // 해설은 사실 조각을 이어 만든다. 설명·질문·해설은 tutorial-salary.test.ts·tutorial-odds.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-salary.ts",
    "!./galaxy/tutorial-odds.ts",
    // 은하 「별빛 얼마나 남길까」·「판 끝 셈」: 보기가 단추 글(「운항 중단될 수 있어요」·「그대로예요」)이고 해설은 사실 조각을
    // 이어 만든다. 설명·질문·해설은 tutorial-reserve.test.ts·tutorial-endgame.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-reserve.ts",
    "!./galaxy/tutorial-endgame.ts",
    // 은하 「제철·달의 길·유성우」·「공문과 관측 의뢰」: 보기가 단추 글(「똑같이 늘어요」·「못 받아요」)이고 해설은 사실 조각을
    // 이어 만든다. 설명·질문·해설은 tutorial-seasons.test.ts·tutorial-cards.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-seasons.ts",
    "!./galaxy/tutorial-cards.ts",
    // 은하 「봉투 입찰 값 매기기」·「막기」: 보기가 단추 글(「반드시 사요」·「사들이지 못해요」)이고 해설은 사실 조각을
    // 이어 만든다. 설명·질문·해설은 tutorial-auction.test.ts가 study/tone 판정으로 본다
    "!./galaxy/tutorial-auction.ts",
    // 화투패 익히기 단원: 보기가 단추 글(「부를 수 있어요」·「가·다」)이고 요약은 다른 단원처럼 마침표 없는 꼬리표다.
    // 설명·질문·해설은 hwatu/learn/card-lessons.test.ts가 study/tone 판정으로 본다
    "!./hwatu/learn/card-lessons.ts",
    "!./hwatu/learn/hand-lessons.ts",
    // 화투 공용 「실제 판에서 나올 수 있는 장면」 판정: 글은 시험 실패 때만 보이는 진단이고 화면에 나오지 않는다
    "!./hwatu/learn/realism.ts",
    // 고스톱 점수 세기 단원: 요약은 마침표 없는 꼬리표이고, 근거 항목 글(「광은 ○부터 점수가 나요」)은 문장 조각이다.
    // 설명·질문·해설은 gostop/learn/score-lessons.test.ts가 study/tone 판정으로 본다
    "!./gostop/learn/score-lessons.ts",
    "!./gostop/learn/score-quiz.ts",
    // 고스톱 정산 단원도 같다: 요약은 꼬리표, 근거 항목 글(「피는 ○부터 점수가 생겨요」)은 문장 조각.
    // 설명·질문·해설은 gostop/learn/settle-lessons.test.ts가 study/tone 판정으로 본다
    "!./gostop/learn/settle-lessons.ts",
    "!./gostop/learn/settle-quiz.ts",
    // 고스톱 한 차례 단원도 같다: 요약은 꼬리표, 보기는 단추 글(「바닥 카드를 골라요」), 근거 항목 글은 값만.
    // 설명·물음·해설·미션 글은 gostop/learn/turn-lessons.test.ts가 study/tone 판정으로 본다
    "!./gostop/learn/turn-lessons.ts",
    "!./gostop/learn/turn-quiz.ts",
    // 고스톱 남은 패 세기·확률 단원도 같다: 요약은 꼬리표, 보기는 값만(「15%」), 근거 항목 글은 값만, 그림 줄 이름은 이름표.
    // 설명·물음·해설 글은 gostop/learn/count-lessons.test.ts가 study/tone 판정으로 본다
    "!./gostop/learn/count-lessons.ts",
    "!./gostop/learn/count-quiz.ts",
    // 고스톱 기본 전략 단원도 같다: 요약은 꼬리표, 보기는 가·나·다, 근거 항목 글은 값만, 그림 줄 이름은 이름표.
    // 설명·물음·해설 글은 gostop/learn/strategy-lessons.test.ts가 study/tone 판정으로 본다. 장면 고르기 도구·굴려 보기(-suite)는
    // 시험·bench만 쓰는 시험 도우미이고, 글은 시험 실패 때만 보이는 진단이다
    "!./gostop/learn/strategy-lessons.ts",
    "!./gostop/learn/strategy-quiz.ts",
    "!./gostop/learn/strategy-facts.ts",
    "!./gostop/learn/strategy-*-suite.ts",
    // 고스톱 고급 판단 두 단원(흔들기·폭탄 할까·고 할까 스톱할까)도 같다. 설명·물음·해설 글은 gostop/learn/go-lessons.test.ts가
    // study/tone 판정으로 본다. 장면 고르기·조사(-suite)는 시험·bench만 쓰는 시험 도우미다
    "!./gostop/learn/go-lessons.ts",
    "!./gostop/learn/go-quiz.ts",
    "!./gostop/learn/go-facts.ts",
    "!./gostop/learn/go-*-suite.ts",
    "!./gostop/learn/shake-survey-suite.ts",
    // 「폭탄 뒤 더미만 뒤집을까」 문제의 장면·판정(틀린 생각 이름은 화면에 나오지 않고, 보기 글 「더미만 뒤집기」·「가 카드
    // 내기」는 단추라 말투 판정 예외)과 장면 고르기(-suite). 설명·물음·해설 글은 go-lessons.test.ts가 study/tone 판정으로 본다
    "!./gostop/learn/flip-quiz.ts",
    "!./gostop/learn/flip-*-suite.ts",
    // 셋이 하는 고스톱·복기 단원도 같다(요약은 꼬리표). 설명·물음·해설·미션 글은 three-lessons.test.ts·review-lessons.test.ts가 본다
    "!./gostop/learn/three-lessons.ts",
    "!./gostop/learn/review-lessons.ts",
    "!./gostop/learn/review-quiz.ts",
    "!./gostop/learn/review-*-suite.ts",
    // 하트 남은 카드 세기 단원: 보기는 단추 글(「이미 나왔어요」), 틀린 셈 이름은 화면에 나오지 않는다.
    // 설명·물음·해설은 hearts/count-lessons.test.ts가 study/tone 판정으로 본다
    "!./hearts/count-quiz.ts",
    // 하트 없는 무늬 단원도 같다. 설명·물음·해설은 hearts/void-lessons.test.ts가 본다
    "!./hearts/void-quiz.ts",
    // 하트 확률 단원도 같다(틀린 셈 이름은 화면에 나오지 않는다). 설명·물음·해설은 hearts/odds-lessons.test.ts가 본다
    "!./hearts/odds-quiz.ts",
    // 하트 넘기기·선일 때·점수 단원의 보기(해요 꼴 단추 글)와 틀린 생각 이름. 설명·물음·해설은 hearts/pass-quiz.test.ts·score-lessons.test.ts가 본다
    "!./hearts/pass-quiz.ts",
    "!./hearts/lead-quiz.ts",
    "!./hearts/score-quiz.ts",
    "!./hearts/score-lessons.ts",
    // 하트 옵션 규칙 단원도 같다. 설명·물음·해설은 hearts/option-lessons.test.ts가 본다
    "!./hearts/option-quiz.ts",
    "!./hearts/option-lessons.ts",
    // 나이롱뽕 판 끝 점수 단원: 요약은 마침표 없는 꼬리표이고, 근거 항목 글(「스톱 바가지는 ○점」)은 문장 조각이다.
    // 설명·질문·해설은 nyrongppong/learn/endscore-lessons.test.ts가 study/tone 판정으로 본다
    "!./nyrongppong/learn/endscore-lessons.ts",
    "!./nyrongppong/learn/endscore-quiz.ts",
    // 나이롱뽕 약일까? 단원도 같다: 요약은 꼬리표, 보기는 단추 글(「약을 낼 수 없어요」), 근거 항목 글은 문장 조각.
    // 설명·질문·해설은 nyrongppong/learn/yak-lessons.test.ts가 study/tone 판정으로 본다
    "!./nyrongppong/learn/yak-lessons.ts",
    "!./nyrongppong/learn/yak-quiz.ts",
    // 민화투 판 점수 단원도 같다: 요약은 꼬리표, 근거 항목 글(「광 ○점」)은 문장 조각.
    // 설명·질문·해설은 minhwatu/learn/settle-lessons.test.ts가 study/tone 판정으로 본다
    "!./minhwatu/learn/settle-lessons.ts",
    "!./minhwatu/learn/settle-quiz.ts",
    // 민화투 약 막기와 죽은 약 단원도 같다: 요약은 꼬리표, 보기는 가·나·다와 단추 글(「지우만 이룰 수 있어요」), 근거 항목 글은
    // 값만, 그림 줄 이름은 이름표. 설명·물음·풀이 글은 minhwatu/learn/yak-lessons.test.ts가 study/tone 판정으로 본다.
    // 장면 고르기 도구·굴려 보기(-suite)는 시험·bench만 쓰는 시험 도우미다
    "!./minhwatu/learn/yak-lessons.ts",
    "!./minhwatu/learn/yak-quiz.ts",
    "!./minhwatu/learn/yak-facts.ts",
    "!./minhwatu/learn/yak-*-suite.ts",
    // 민화투 나누기와 뒤집기·약 알아보기 단원도 같다: 요약은 꼬리표, 보기는 단추 글(「다시 섞어 나눠요」, 약 이름), 근거 항목 글은 값만.
    // 설명·물음·풀이 글은 minhwatu/learn/turn-lessons.test.ts·yakname-lessons.test.ts가 study/tone 판정으로 본다
    "!./minhwatu/learn/turn-lessons.ts",
    "!./minhwatu/learn/turn-quiz.ts",
    "!./minhwatu/learn/yakname-lessons.ts",
    "!./minhwatu/learn/yakname-quiz.ts",
    // 문제 고르기 도구(edge-select-suite)는 bench만 쓰는 시험 도우미다
    "!./minhwatu/learn/edge-*-suite.ts",
    // 민화투 카드 점수 세기·남은 패 세기·확률 단원도 같다: 요약은 꼬리표, 근거 항목 글은 값만, 틀린 셈 이름은 시험 진단 이름표.
    // 설명·물음·풀이 글은 minhwatu/learn/points-lessons.test.ts·count-lessons.test.ts가 study/tone 판정으로 본다
    "!./minhwatu/learn/points-lessons.ts",
    "!./minhwatu/learn/points-quiz.ts",
    "!./minhwatu/learn/count-lessons.ts",
    "!./minhwatu/learn/count-quiz.ts",
    // 민화투 기본 전략 「무엇을 먹을까」 단원도 같다: 요약은 꼬리표, 보기는 가·나·다, 근거 항목 글은 값만, 지름길 이름은 시험
    // 진단 이름표. 설명·물음·풀이 글은 minhwatu/learn/strategy-lessons.test.ts가 study/tone 판정으로 본다
    "!./minhwatu/learn/strategy-lessons.ts",
    "!./minhwatu/learn/strategy-quiz.ts",
    "!./minhwatu/learn/strategy-facts.ts",
    // 민화투 고급 판단 「광 먼저냐 약 먼저냐」 단원도 같다. 설명·물음·풀이 글은 minhwatu/learn/order-lessons.test.ts가 study/tone
    // 판정으로 본다. 장면 고르기 도구(order-select-suite)는 bench만 쓰는 시험 도우미다
    "!./minhwatu/learn/order-lessons.ts",
    "!./minhwatu/learn/order-quiz.ts",
    "!./minhwatu/learn/order-facts.ts",
    "!./minhwatu/learn/order-select-suite.ts",
    // 민화투 고급 판단 「마지막 두 장」 단원도 같다. 설명·물음·풀이 글은 minhwatu/learn/last-lessons.test.ts가 study/tone 판정으로 본다
    "!./minhwatu/learn/last-lessons.ts",
    "!./minhwatu/learn/last-quiz.ts",
    // 민화투 고급 판단 「복기」 단원도 같다. 설명·물음·풀이 글은 minhwatu/learn/review-lessons.test.ts가 study/tone 판정으로
    // 본다. 장면 고르기 도구(review-select-suite)는 bench만 쓰는 시험 도우미다
    "!./minhwatu/learn/review-lessons.ts",
    "!./minhwatu/learn/review-quiz.ts",
    "!./minhwatu/learn/review-facts.ts",
    "!./minhwatu/learn/review-select-suite.ts",
    // 민화투 고급 판단 「인원에 따라」 단원도 같다. 보기 글(「어느 인원도 아니에요」)은 단추라 마침표가 없다. 설명·물음·풀이·미션
    // 글은 minhwatu/learn/players-lessons.test.ts가 study/tone 판정으로 본다. 고르기 도구(players-*-suite)는 시험 도우미다
    "!./minhwatu/learn/players-lessons.ts",
    "!./minhwatu/learn/players-quiz.ts",
    "!./minhwatu/learn/players-judge.ts",
    "!./minhwatu/learn/players-*-suite.ts",
    // 화투 공용 전략 셈(고스톱 기본 전략·민화투 약 막기가 함께 씀): 지름길 이름은 시험 실패 때만 보이는 진단이다
    "!./hwatu/learn/strategy-pick.ts",
    "!./hwatu/learn/strategy-*-suite.ts",
    "!./*/tutorial/**",
    "!./*/components/*-tutorial.tsx",
    "!./*/study*.ts", // 수 배우기: study-text.test.ts
    "!./*/opening-lessons.ts",
    "!./*/matchup*.ts",
    "!./*/components/*-scenes.tsx",
    "!./*/*-suite.ts", // 시험 틀(시험 이름은 화면 글이 아님)
    "!./chess/endgame*.ts",
    // 장기 끝내기 근거 줄: 수 배우기 소개 글에서 떼어 온 조각(글 전체는 study-text.test.ts가 본다)
    "!./janggi/endgame-claims.ts",
    "!./galaxy/star-facts.ts", // 별 이야기(별 따기의 별 한 줄 이야기와 같은 말투, docs/48 「더 보기」)
    "!./galaxy/components/Sources.tsx", // 출처 목록(서지 표기)
    "!./galaxy/star-quiz.ts",
    "!./galaxy/components/GalaxyStarQuiz.tsx",
    "!./hwatu/card-table-sim.ts", // 시험·시연용 흉내
    "!./*/fair-room-fixture.ts",
    "!./*/*-fixture.ts", // 시험 자료
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 서술어처럼 끝나지만 이름인 낱말(으뜸 무늬 「기루다」·공약 「노기루다」, 무늬 첫 글자 「다」) */
const NAMES = ["기루다", "노기루다", "다"];
/** 제목·단추 이름 자리(속성 이름). 문장이 아니라 보지 않는다 */
const LABEL_KEYS = new Set(["label", "title"]);

const HANGUL = /[가-힣]/;
/** 「니」 앞 글자가 ㅂ 받침이면 합쇼체 끝말이다(「입니다」·「없습니다」, 해라체 「아니다」는 아니다) */
const formal = (word: string) => {
  const before = word.charCodeAt(word.length - 3) - 0xac00;
  return word.endsWith("니다") && before >= 0 && before % 28 === 17;
};
/** 합쇼체 끝말(「~ㅂ니다」)은 글 어디에 있어도 해요체가 아니다(「선입니다 — 낼 카드를…」, 「못했습니다: …」) */
const FORMAL = /[가-힣]+니다(?![가-힣])/g;
/** 「—」·「:」 앞에서 끝나는 해라체 문장(「끝났다 — 다시…」, 「손에 있었다: ${사유}」) */
const PLAIN_BEFORE_DASH = /[가-힣]+다(?=\s*[—:])/g;
/** 글 끝에서 서술어로 끝났는가(뒤에 단추 같은 태그가 이어져도 문장이 끝난 것) */
const ENDS_AS_SENTENCE = /(다|요|죠)$/;

type Text = { text: string; whole: boolean; beforeTag?: boolean };

/**
 * 글 하나의 어긋난 곳. 이어지는 글(`whole: false`)은 끝 조각을 빼고 끝난 문장만 본다.
 * 다만 뒤에 여는 태그가 오고 끝 조각이 서술어로 끝나면(「방장이 방을 나갔어요 <button>」) 문장 끝으로 본다.
 * 한글이 없는 조각(「○.」)과, 끝말을 템플릿 자리가 만드는 문장(「평균 ${copula(…)}.」)은 볼 수 없어 건너뛴다
 */
function textProblems({ text, whole, beforeTag }: Text): string[] {
  if (NAMES.includes(text)) return [];
  const out = [
    ...[...text.matchAll(FORMAL)]
      .filter((m) => formal(m[0]))
      .map((m) => `합쇼체: ${m[0]} (${text})`),
    ...[...text.matchAll(PLAIN_BEFORE_DASH)]
      .filter((m) => !NAMES.includes(m[0]) && !formal(m[0]))
      .map((m) => `해라체: ${m[0]} (${text})`),
  ];
  const sentences = sentencesOf(text).filter(
    (s) =>
      HANGUL.test(s.replace(/○/g, "")) && !/○\)?(\([^()]*\))?[.!?]?$/.test(s),
  );
  if (whole) return [...out, ...sentences.flatMap(lineProblems)];
  if (!/[.!?]$/.test(text)) {
    const tail = sentences.pop();
    if (tail && beforeTag && ENDS_AS_SENTENCE.test(tail))
      out.push(`마침표 없는 문장: ${tail}`);
  }
  for (const s of sentences) {
    const p = sentenceProblem(s);
    if (p) out.push(`${p}: ${s}`);
  }
  return out;
}

describe("게임 화면 글 말투", () => {
  const whole = (text: string) => textProblems({ text, whole: true });

  it("문장은 해요체 마침표, 꼬리표는 서술어 없이", () => {
    expect(whole("기권했어요")).toEqual(["마침표 없는 문장: 기권했어요"]);
    expect(whole("먼저 둔다.")).toEqual(["해요체 아님: 먼저 둔다."]);
    expect(whole("기권했어요.")).toEqual([]);
    expect(whole("3판 · 민준 차례")).toEqual([]);
    expect(whole("노기루다")).toEqual([]);
  });

  it("합쇼체와 「—」·「:」 앞 해라체는 글 가운데에서도 걸린다", () => {
    expect(whole("내가 선입니다 — 낼 카드를 고르세요.")).toEqual([
      "합쇼체: 선입니다 (내가 선입니다 — 낼 카드를 고르세요.)",
    ]);
    expect(whole("끝났다 — 다시 해요.")).toEqual([
      "해라체: 끝났다 (끝났다 — 다시 해요.)",
    ]);
    expect(whole("그때 ○가 손에 있었다: ○")).toEqual([
      "해라체: 있었다 (그때 ○가 손에 있었다: ○)",
    ]);
  });

  it("「아니다」는 합쇼체가 아니라 해라체로 걸린다", () => {
    expect(whole("차례가 아니다")).toEqual(["마침표 없는 문장: 차례가 아니다"]);
    expect(whole("차례가 아니다 — 기다려요.")).toEqual([
      "해라체: 아니다 (차례가 아니다 — 기다려요.)",
    ]);
  });

  it("이어지는 글은 끝 조각을 보지 않는다", () => {
    expect(
      textProblems({ text: "규칙을 따랐어요. 공정성은", whole: false }),
    ).toEqual([]);
    expect(
      textProblems({ text: "규칙을 따랐다. 공정성은", whole: false }),
    ).toEqual(["해요체 아님: 규칙을 따랐다."]);
  });

  it("뒤에 단추가 이어져도 서술어로 끝난 글은 문장이다", () => {
    expect(
      textProblems({
        text: "방장이 방을 나갔어요",
        whole: false,
        beforeTag: true,
      }),
    ).toEqual(["마침표 없는 문장: 방장이 방을 나갔어요"]);
    expect(
      textProblems({ text: "내 등수는", whole: false, beforeTag: true }),
    ).toEqual([]);
  });

  it("튜토리얼 퀴즈를 만드는 파일은 따로 뺀 윷 파일 둘 말고 모두 검사한다", () => {
    // 하트 퀴즈 해설(tutorial-tricks.ts)은 다른 말투 시험이 없다. 꼴로 넓힌 제외가 이 파일을 조용히 뺀 적이 있다(#593 검토)
    expect(Object.keys(files)).toContain("./hearts/tutorial-tricks.ts");
    expect(Object.keys(files)).not.toContain("./yut/tutorial-paths.ts");
    expect(Object.keys(files)).not.toContain("./yut/tutorial-odds.ts");
  });

  it("온라인 방의 알림과 까닭은 「열쇠」 대신 카드를 연다고 말한다", () => {
    // 멘탈 포커의 열쇠는 게임만 하는 사람이 모르는 말이다. 보안 설명 화면은 이 파일 목록에 없다.
    const online = /^\.\/(net|components)\/|\/fair-play\/src\//;
    // 부르는 쪽 잘못을 알리는 오류라 화면에 나오지 않는다
    const internal = /\/fair-play\/src\/protocol\.ts$/;
    const out = Object.entries(files)
      .filter(([path]) => online.test(path) && !internal.test(path))
      .flatMap(([path, src]) =>
        sourceTexts(src)
          .filter((t) => t.text.includes("열쇠"))
          .map((t) => `${path}:${t.line} ${t.text}`),
      );
    expect(out).toEqual([]);
  });

  it("모든 게임 화면 파일", () => {
    const out: string[] = [];
    for (const [path, src] of Object.entries(files)) {
      for (const t of sourceTexts(src))
        if (!LABEL_KEYS.has(t.key ?? ""))
          for (const p of textProblems(t))
            out.push(`${path.slice(2)}:${t.line} ${p}`);
    }
    expect(out).toEqual([]);
  });
});
