// 3×3 처음 맞추기의 용어 목록(2026-11-10 사용자 「처음 보는 용어는 최대한 풀어서 쓰거나, 먼저 의미를 알려 주고
// 쓰기. 갑자기 새로운 단어를 설명 없이 쓰지 않기」). 용어마다 글에서 찾는 꼴(use)과 뜻을 알리는 문장의 꼴(define)을
// 둔다. 시험(glossary-333.test.ts)이 단원 차례대로 읽어, 뜻을 알리기 전에 쓴 곳이 없는지 본다.

import type { OrderedTerm } from "@/tutorial/term-order";

/** 용어 하나: 글에서 쓴 꼴(use)과 뜻을 알리는 문장의 꼴(define). 모든 학습 자료가 같은 틀(`@/tutorial/term-order`)을 쓴다 */
export type GlossaryTerm = OrderedTerm;

/**
 * 옆으로 나눈 층(「오른쪽 층」): 위·아래 층만 알리고 오른쪽 층을 썼다(2026-12-05 2×2 처음 보는 독자 검토). 3×3·2×2 처음
 * 맞추기가 함께 쓴다
 */
export const SIDE_LAYER_TERM: GlossaryTerm = {
  term: "옆으로 나눈 층(오른쪽 층·왼쪽 층)",
  use: /오른쪽 층|왼쪽 층/,
  define: /옆으로 나눠도/,
};

/**
 * D가 도는 쪽: R·U만 예로 들고 D·D'로 블럭을 옮기게 했다(2026-12-05 2×2 처음 보는 독자 검토). 면 글자를 알리는 「D 아랫면」은
 * 수가 아니라 보지 않는다
 */
export const D_TURN_TERM: GlossaryTerm = {
  term: "D가 도는 쪽",
  use: /(^|[^A-Za-z0-9])D(['2]|[를로])/m,
  define: /앞면 아랫줄이 오른쪽으로/,
};

export const GLOSSARY_333: GlossaryTerm[] = [
  SIDE_LAYER_TERM,
  D_TURN_TERM,
  { term: "스티커", use: /스티커/, define: /「스티커」/ },
  // 「조각으로 보기」는 큐브와 만나기 둘째 단계의 단추 이름이다. 눌러서 조각을 보인 뒤 다음 단계가 뜻을 알린다(2026-11-26 사용자 흐름)
  { term: "조각", use: /조각(?!으로 보기)/, define: /「조각」/ },
  { term: "센터 블럭", use: /센터/, define: /「센터 블럭」/ },
  { term: "윗면", use: /윗면/, define: /「윗면」/ },
  { term: "앞면", use: /앞면/, define: /「앞면」/ },
  { term: "아랫면", use: /아랫면/, define: /「아랫면」/ },
  { term: "오른쪽 면", use: /오른쪽 면/, define: /「오른쪽 면」/ },
  { term: "왼쪽 면", use: /왼쪽 면/, define: /「왼쪽 면」/ },
  { term: "뒷면", use: /뒷면/, define: /「뒷면」/ },
  { term: "엣지 블럭", use: /엣지/, define: /「엣지 블럭」/ },
  { term: "코너 블럭", use: /코너/, define: /「코너 블럭」/ },
  { term: "층", use: /층/, define: /「층」/ },
  {
    term: "위 층·가운데 층·아래 층",
    use: /위 층|가운데 층|아래 층/,
    define: /「위 층」, 「가운데 층」, 「아래 층」/,
  },
  { term: "둘째 층", use: /둘째 층/, define: /세(어|면) 둘째 층/ },
  { term: "옆면", use: /옆면/, define: /「옆면」/ },
  {
    term: "색으로 부르는 조각 이름(흰-초록 엣지 블럭)",
    use: /(흰|빨강|초록|파랑|주황|노랑)-(흰|빨강|초록|파랑|주황|노랑)/,
    define: /「흰-초록 엣지 블럭」/,
  },
  { term: "제자리", use: /제자리/, define: /「제자리」/ },
  { term: "방향", use: /방향/, define: /「방향」/ },
  { term: "뒤집힘", use: /뒤집혀|뒤집혔|뒤집힌/, define: /방향이 틀려 뒤집혀/ },
  { term: "돌아감", use: /돌아가 있|돌아간/, define: /「돌아가 있다」/ },
  { term: "흰 십자", use: /흰 십자/, define: /「흰 십자」/ },
  {
    term: "면 글자(U·D·R·L·F·B)",
    use: /(^|[^A-Za-z])[UDRLFB](['2]|(?![A-Za-z]))/,
    define: /U 윗면, D 아랫면/,
  },
  { term: "시계 방향", use: /시계 방향/, define: /시계 방향은 시곗바늘/ },
  { term: "작은따옴표(')", use: /[UDRLFBxyz]'/, define: /작은따옴표 '/ },
  { term: "반 바퀴(2)", use: /[UDRLFBxyz]2/, define: /2가 붙으면 반 바퀴/ },
  { term: "공식", use: /공식/, define: /「공식」/ },
  {
    term: "치다(수를 친다)",
    use: /쳐|치면|칠까요|치고|치며|치는|친 /,
    // 기기마다 치는 법은 쪽 자료 how(touch-text.ts)가 따로 붙인다(2026-12-05: 「화면에서는 키를 눌러」는 휴대폰에 맞지 않았다)
    define: /「수를 친다」/,
  },
  {
    term: "큐브 돌려 쥐기(x·y·z)",
    use: /(^|[^A-Za-z])[xyz](['2]|(?![A-Za-z]))/,
    define: /x, y, z는 면 하나가 아니라/,
  },
  { term: "거꾸로 치기", use: /거꾸로/, define: /「거꾸로 친다」/ },
  {
    term: "큐브를 돌려 쥐다",
    use: /돌려 쥐/,
    define: /큐브 전체를 돌려 쥐는/,
  },
  { term: "맞춘 면", use: /맞춘 면/, define: /「맞춘 면」/ },
  { term: "반대 면", use: /반대 면/, define: /「반대 면」/ },
  { term: "안전한 회전", use: /안전한 회전/, define: /「안전한 회전」/ },
  {
    term: "짝 색(흰 엣지의 흰색 아닌 쪽)",
    use: /짝 색/,
    define: /「짝 색」/,
  },
  // 눈으로 푸는 단계(흰 십자·둘째 층 엣지)에서 한 수·공식 하나로 바로 맞는 모양. 나머지 경우는 이것을 만들어 푼다(docs/47 16-32)
  { term: "기본 모양", use: /기본 모양/, define: /「기본 모양」/ },
  {
    term: "두 면 사이 자리 이름(아래-앞)",
    use: /(아래|위|앞|뒤)-(앞|오른쪽|왼쪽|뒤)(?! (위|아래))/,
    define: /두 면 이름을 이어 불러요/,
  },
  {
    term: "세 면이 만나는 구석 이름(앞-오른쪽 위)",
    use: /(앞|뒤|오른쪽)-(오른쪽|왼쪽|뒤) (위|아래)/,
    define: /「앞-오른쪽 위」/,
  },
  { term: "첫 층", use: /첫 층/, define: /「첫 층」/ },
  { term: "코너 돌리기", use: /코너 돌리기/, define: /「코너 돌리기」/ },
  { term: "옆 색·위 색", use: /옆 색|위 색/, define: /「옆 색」/ },
  { term: "앞에서 넣기", use: /앞에서 넣기/, define: /「앞에서 넣기」/ },
  {
    term: "오른쪽에서 넣기",
    use: /오른쪽에서 넣기/,
    define: /「오른쪽에서 넣기」/,
  },
  { term: "ㄱ자", use: /ㄱ자/, define: /「ㄱ자」/ },
  { term: "일자", use: /일자/, define: /「일자」/ },
  { term: "노란 십자", use: /노란 십자/, define: /「노란 십자」/ },
  {
    term: "옆면 맞추기 공식",
    use: /옆면 맞추기」 공식|옆면 맞추기 공식/,
    define: /「옆면 맞추기」 공식/,
  },
  {
    term: "코너 자리 공식",
    use: /코너 자리」 공식|코너 자리 공식/,
    define: /「코너 자리」 공식/,
  },
];

// ── 조각 이름(docs/47 1절 「(2026-11-05) 조각 이름」, docs/standing-rules.md 2절) ──────────────
// 조각은 「센터 블럭」·「엣지 블럭」·「코너 블럭」이다. 조각 하나를 홀로 부르거나 색을 모두 대어 부르면 블럭을
// 붙이고(「그 엣지 블럭」, 「흰-초록 엣지 블럭」), 앞에 다른 말이 붙어 묶음·자리를 말하는 꼴은 뺀다(「흰 엣지」,
// 「첫 층 코너」, 「옆 센터」, 「앞-오른쪽 위 코너」). 뒤에 이름이 이어지는 꼴(「코너 방향」, 「엣지 짝」)도 뺀다.

const PIECE = /센터|엣지|코너/g;
const COLOR = "흰|빨강|초록|파랑|주황|노랑";
/** 색을 모두 대어 부르는 이름(「흰-초록」, 「흰-초록-빨강」, 「노랑-초록-주황」) */
const FULL_NAME = new RegExp(`(${COLOR})(-(${COLOR}))+ $`);
/**
 * 뒤에 이어 붙는 이름. 중급 과정의 단계·공식 이름(「엣지 공식」, 「코너 단계」, 2단계 OLL·PLL의 「코너 걸음」, 「엣지 보내기」, 「엣지: 가로줄」),
 * 코너 방향 먼저(신광사 해법)의 단계 이름 「코너 위치」, 그 조각의 칸·스티커(「코너 칸」, 「엣지 스티커」), 블라인드의 「엣지 버퍼」·「엣지 글자」, 큰 큐브의 「센터 막대」, 단계 차례(「센터 → 엣지」),
 * 코너 먼저의 해법 이름 「코너 먼저」와 단계 이름 「코너 여덟」·「엣지 열둘」(해법 지도 이름 그대로, docs/47 16-59)
 */
// 「엣지 꼴」·「엣지 맞음」: ZBLL 묶음 안 경우 이름(HQ가 정함, docs/59 0절)
const JOINED_AFTER =
  /^( 블럭| ?방향| ?자리| ?위치| ?돌리기| ?짝| 색| 공식| 단계| 걸음| 보내기| 묶기| 칸| 스티커| 버퍼| 글자| 막대| 먼저| 여덟| 열둘| 꼴| 맞음|:| →)/;
/**
 * 앞에 붙어도 되는 말(묶음·자리를 말하는 꼴). 색(「흰 엣지」), 자리(「옆 센터」, 「첫 층 코너」, 「앞-오른쪽 위 코너」,
 * 「위-앞 엣지」), 무엇을 하는 조각인지(「넣을 엣지」, 「돌아간 코너」, 「기준 코너」)
 */
const JOINED_BEFORE = new Set([
  "흰",
  "노란",
  "빨강",
  "초록",
  "파랑",
  "주황",
  "노랑",
  "옆",
  "층",
  "위층",
  "아래층",
  "위",
  "아래",
  "앞",
  "뒤",
  "오른쪽",
  "왼쪽",
  "제자리",
  "넣을",
  "돌아간",
  "남은",
  "다음",
  "빠진",
  "든",
  "기준",
  "이웃",
  "십자",
  "색",
  "면",
  "쪽",
  // 단계 차례(「엣지 → 코너」)와 큰 큐브 단계 이름(「4×4 센터」)
  "→",
  "4×4",
  "5×5",
]);

/** 받침이 ㄴ·ㄹ인 말(「넣을」, 「돌아간」, 「붙은」, 「보는」): 꾸미는 말이 붙은 묶음 */
function adnominal(word: string): boolean {
  const code = (word.at(-1) ?? "").charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return false;
  const tail = code % 28;
  return tail === 4 || tail === 8;
}

/**
 * 꾸밈말(받침 ㄴ·ㄹ)로 조각 하나를 부르고 바로 뒤에 그 조각을 옮길 자리나 수가 오는 꼴(「올린 엣지를 U로 비켜」,
 * 「위를 보는 코너를 뒤-오른쪽 위로」). 그 조각 하나를 옮기는 말이라 블럭을 붙인다(2026-11-10, docs/47 16-15).
 * 꾸밈말 + 조각 + 조사 전체를 잡으면 「다른 코너의 제자리」, 「바꾸는 코너가 달라서」, 「이미 넣은 엣지가 흐트러지지」처럼
 * 묶음을 말하는 꼴이 절반쯤이라(중급·처음 맞추기 글 30곳 가운데 약 15곳) 넓히지 않았다. 색(흰·노란)과 정한 용어
 * (좋은·나쁜 엣지)는 묶음이다
 */
export function movedPieceWords(
  text: string,
  opts: { bigCube?: boolean } = {},
): string[] {
  const out: string[] = [];
  const re =
    /(\S+) (엣지|코너|센터)(를|가) (?=(앞|뒤|위|아래|오른쪽|왼쪽)(-| 위| 아래| 층)|[UDRLFBxyz][w'2]*(로|\s))/g;
  for (const m of text.matchAll(re)) {
    if (opts.bigCube && m[2] !== "코너") continue;
    const prev = (m[1] ?? "").replace(/.*[(「·]/, "");
    if (!adnominal(prev) || ["흰", "노란", "좋은", "나쁜"].includes(prev))
      continue;
    const at = m.index ?? 0;
    out.push(text.slice(Math.max(0, at), at + m[0].length + 8));
  }
  return out;
}

/**
 * 글에서 블럭을 붙여야 하는데 뺀 곳(앞뒤 몇 글자). 큰 큐브(`bigCube`)는 엣지 한 줄을 「엣지」, 면마다 모은 센터 블럭
 * 묶음을 「센터」라 부르므로(docs/47 1절 「큰 큐브」, 하나하나는 「날개」·「센터 블럭」) 엣지·센터는 보지 않는다.
 *
 * `name`: 상황 이름·단계 이름처럼 조각 하나를 홀로 부르는 이름이면 true. 이름에서는 꾸미는 말이 붙어도
 * (「자리에서 뒤집힌 엣지」, 「자리가 바뀐 엣지 둘」) 그 조각을 가리키므로 블럭을 붙인다. 글 속에서는
 * 「노란색이 붙은 엣지」처럼 꾸미는 말이 묶음을 말하는 일이 많아 예전대로 넘긴다(2026-11-10: 이름도 넘겨
 * 「자리에서 뒤집힌 엣지」를 못 잡았다)
 */
export function loosePieceWords(
  text: string,
  opts: { bigCube?: boolean; name?: boolean } = {},
): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(PIECE)) {
    if (opts.bigCube && m[0] !== "코너") continue;
    const at = m.index ?? 0;
    const before = text.slice(0, at);
    const after = text.slice(at + m[0].length);
    const near = text.slice(Math.max(0, at - 12), at + m[0].length + 6);
    if (FULL_NAME.test(before)) {
      if (!/^ 블럭/.test(after)) out.push(near);
      continue;
    }
    if (JOINED_AFTER.test(after)) continue;
    // 「가운데 층의 엣지」는 「가운데 층 엣지」와 같다
    const prev = (before.match(/(\S+) $/)?.[1] ?? "").replace(/(.)의$/, "$1");
    if (
      JOINED_BEFORE.has(prev) ||
      // 「앞면 센터」, 「윗면 엣지」: 면 이름(받침 ㄴ이라 꾸미는 말과 헷갈리지 않게 따로 본다)
      /[앞뒤윗아랫옆]면$/.test(prev) ||
      (!opts.name && adnominal(prev)) ||
      // 「앞-오른쪽」, 「위-앞」처럼 자리를 이어 부른 말, 「흰·초록·빨강 센터」처럼 여럿을 함께 부른 말
      /^[가-힣]+[-·][가-힣·-]+$/.test(prev)
    )
      continue;
    out.push(near);
  }
  return out;
}
