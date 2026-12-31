/*
 * 낱말 단위 줄바꿈(`break-keep`)이 낱말 안에서 줄을 바꾸는 자리를 줄바꿈 없는 묶음으로 막을 자리를 찾는다(Chrome으로 잼).
 * - 닫는 괄호·낫표 뒤 조사(「카드(손패) / 가」, 「「원카드!」 / 를」, 2026-12-06 처음 온 사람 점검): `bracketJosaRanges`.
 *   큰따옴표(`"원카드!"를`)는 끊지 않는다.
 * - 숫자 뒤 %·° 같은 단위 기호 뒤 조사(「2.6% / 예요」, 2026-12-09): `unitJosaRanges`.
 * - 가운뎃점 앞(「하늘 / ·달」, 2026-12-09): `middotRanges`.
 * - 낱말 바로 뒤 여는 괄호 앞(「활로 / (숨 쉴 곳)」, 2026-12-09): `openBracketRanges`.
 * - 한글 사이 붙임표 뒤(「위- / 오른쪽」, 2026-12-14 F2L 공식 연습 고르기 창): `hyphenRanges`.
 * - 카드 무늬 뒤(「◆ / A예요」, 2026-12-22)와 바로 앞 여는 괄호·낫표 뒤(「「 / ♥A」, 2026-12-26): `suitRanges`. 카드 이름을 그리는 `SuitText`는 `RichText` 밖에서도 이것을 쓴다.
 * - 숫자 셈식의 기호 앞뒤 빈칸(「8 / ÷ 15」, 2026-12-23): `formulaRanges`.
 * - 한글 뒤 빼기 기호 앞(「공약 / −최소」, 2026-12-23): `minusRanges`.
 * - 기호와 한글 사이(「✓ / 예요」·「▶ / 로」, 2026-12-23): `symbolRanges`.
 * 아홉을 합친 것이 `glueRanges`이고, 묶음은 「몇 %일까요?」·「12,500 K」 꼴과 셈식, 띄어 쓴 공약 「♥ 8은」만 빼고 모두 한 낱말(빈칸 사이) 안이며,
 * 어느 것이나 보이는 글자 `GLUE_MAX_CHARS`까지다(셈식만 글자 수 대신 폭으로 센다).
 * 글은 그대로 두고 그리는 쪽(`RichText`·`KeepJosa`·큐브 `MoveText`)이 이 자리를 묶음으로 감싼다. 글자를 더 넣지 않으므로
 * (폭 없는 글자 대신 묶음) 복사·찾기·화면 읽기 글이 그대로다.
 */

/**
 * 두 덩이를 「 · 」로 잇는 이름(F2L 공식 연습 「코너 블럭 흰색 앞 · 엣지 블럭 위-뒤, …」)의 잇는 글. 「·」 앞 빈칸은 줄바꿈 없는
 * 빈칸(U+00A0)이라 「·」가 줄 첫머리에 오지 않고, 뒤 빈칸에서 줄을 바꾼다(2026-12-14, 고정 규칙 3절 「·」는 앞 조각에 붙인다).
 * 앱도 같은 글을 받아 AppKit이 같은 자리에서 줄을 바꾼다
 */
export const NAME_DOT = "\xa0· ";

/** 닫는 괄호·낫표와 짝이 되는 여는 것 */
const OPEN_OF: Record<string, string> = { ")": "(", "」": "「", "』": "『" };
const HANGUL = /[가-힣]/;
const SPACE = /\s/;

/**
 * 묶을 자리 [시작, 끝)들. 끝은 닫는 괄호 뒤에 붙어 이어지는 글(빈칸 앞)까지다. 괄호 안에 빈칸이 없는 짧은 풀이면
 * 시작을 여는 괄호 앞 낱말까지 넓혀(「카드(손패)가」 통째로) 풀이가 뜻하는 말과 떨어지지 않게 한다. 괄호 안에 빈칸이
 * 있으면 그 안에서는 줄을 바꿀 수 있게 닫는 괄호부터 묶는다.
 * 통째로 묶은 낱말이 `GLUE_MAX_CHARS`를 넘으면(「자리(앞-오른쪽·앞-왼쪽·위-앞·아래-앞)에」 24자는 본문 200px에서 261px로
 * 넘쳤다, 2026-12-09) 닫는 괄호와 뒤 글만 묶고(「)에」), 그것도 넘으면 묶지 않는다.
 * 글은 굵은 글씨 표시(`**`)를 걷어 낸 보이는 글이다(`RichText`가 걷어 내고 넘긴다).
 */
export function bracketJosaRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  let done = 0;
  for (let i = 0; i < text.length; i++) {
    const open = OPEN_OF[text[i] ?? ""];
    if (!open || !HANGUL.test(text[i + 1] ?? "")) continue;
    let end = i + 1;
    while (end < text.length && !SPACE.test(text[end] ?? "")) end++;
    let start = i;
    for (let k = i - 1; k >= done && !SPACE.test(text[k] ?? ""); k--)
      if (text[k] === open) {
        start = k;
        while (start > done && !SPACE.test(text[start - 1] ?? "")) start--;
        break;
      }
    if (end - start > GLUE_MAX_CHARS) start = i;
    if (end - start <= GLUE_MAX_CHARS) out.push([start, end]);
    done = end;
    i = end - 1;
  }
  return out;
}

/**
 * 숫자 뒤 단위 기호와 조사가 붙은 낱말(「2.6%예요.」·「30°는」)을 찾는다(2026-12-09 윷 배우기 「모 2.6% / 예요」).
 * `break-keep`은 숫자·한글 사이는 끊지 않지만 %·°·℃ 같은 뒤붙이 기호 뒤는 끊을 수 있는 자리로 본다(Chrome으로 잼).
 * 숫자와 한글 단위(「1가지」·「5판은」)는 지금 Chrome이 끊지 않아도 같은 낱말로 보고 묶는다(숫자와 단위는 갈라
 * 줄을 바꾸지 않는다, 고정 규칙 3절). 묶음은 낱말 첫머리부터 빈칸 앞까지다.
 */
const NUMBER_UNIT = /\d[%％‰°℃℉]*[가-힣]/;

/**
 * 「몇 %일까요?」·「그 %와」. 단위 기호가 낱말 첫머리라 「% / 일까요?」로 끊기고, 기호부터만 묶으면 「몇 / %일까요?」로 줄이
 * 「%」에서 시작한다(2026-12-23 마이티 확률 단원, Chrome에서 폭 200~360px을 1px씩 잼). 그래서 빈칸을 넘어 앞 낱말부터 묶는다
 */
const SPACED_UNIT = /(?<!\S)\S+ [%％‰°℃℉]+[가-힣]\S*/g;

/**
 * 별의 온도 「12,500 K」·「1만 K가」. 숫자와 단위를 빈칸으로 띄워 써서 「12,500 / K」로 갈린다(2026-12-24 별자리 퀴즈).
 * 「4,000~7,500 K인」은 통째로 묶으면 길어 「~」 뒤부터 묶는다. 쉼표로 끊은 나열(「10, K」)은 온도가 아니다
 */
const KELVIN = /(?<![\d,.])\d(?:[\d,.]*\d)?만? K(?![A-Za-z])\S*/g;

/**
 * 묶는 낱말의 보이는 글자 수 상한. 묶음은 줄을 바꾸지 못해, 상자보다 길면 밖으로 넘친다. 360px 휴대폰의 글 상자(여백 빼고
 * 약 300px)에 제목 글씨(20px)로도 들어가게 한글 12자(240px)까지만 묶고, 더 긴 낱말(「43,252,003,274,489,856,000가지,」)은
 * 묶지 않아 `wrap-anywhere`가 끊게 둔다. 실행 중에 숫자를 이어 붙이는 글도 이 상한에 걸린다
 */
export const GLUE_MAX_CHARS = 12;

/**
 * 숫자·단위와 뒤 조사를 묶을 자리 [시작, 끝)들. 낱말 첫머리부터 빈칸 앞까지이고 「몇 %일까요?」·「12,500 K」처럼 단위로 시작하는 낱말만 앞 낱말부터다.
 * `GLUE_MAX_CHARS`자를 넘으면 묶지 않는다
 */
export function unitJosaRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/\S+/g))
    if (m[0].length <= GLUE_MAX_CHARS && NUMBER_UNIT.test(m[0]))
      out.push([m.index, m.index + m[0].length]);
  for (const spaced of [SPACED_UNIT, KELVIN])
    for (const m of text.matchAll(spaced))
      if (m[0].length <= GLUE_MAX_CHARS)
        out.push([m.index, m.index + m[0].length]);
  return out.sort((a, b) => a[0] - b[0]);
}

/** 여는 괄호·낫표 */
const OPENERS = new Set(Object.values(OPEN_OF));

/**
 * 낱말 바로 뒤에 붙은 여는 괄호·낫표를 앞 낱말과 묶을 자리 [시작, 끝)들(2026-12-09 「활로 / (숨 쉴 곳)라고」).
 * `break-keep`도 한글·칩 뒤의 여는 괄호 앞은 줄바꿈 자리로 본다(Chrome으로 잼, 「카드 / (손패)가」·「[R] / (오른쪽 면)을」·
 * 「이것을 / 「원카드」」. 영문·숫자 뒤 「OLL(」·「3(」는 끊지 않는다). 풀이가 무엇을 푸는지 끊겨 읽히지 않게 앞 낱말
 * 첫머리부터 괄호 안 첫 조각(빈칸 앞)까지, 곧 그 낱말 전체를 묶는다(「활로(숨」). 낱말의 첫 여는 괄호 앞에 다른 글자가
 * 있을 때만 묶는다(괄호 앞에 빈칸이 있으면 괄호가 낱말 첫머리라 묶지 않는다). 낱말이 `GLUE_MAX_CHARS`를 넘으면 「·」 뒤에서
 * 나눈 조각마다 같은 기준으로 묶고(2026-12-28 체스 해설 「퀸(d4)·나이트 / (g2)는」), 조각도 넘으면 묶지 않는다.
 * 묶음은 한 낱말 안이라 같은 낱말의 다른 묶음과 합쳐도 길어지지 않는다
 */
export function openBracketRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const pieces =
      m[0].length <= GLUE_MAX_CHARS
        ? [m[0]]
        : (m[0].match(/[^·]*·|[^·]+/g) ?? []);
    let at = m.index;
    for (const piece of pieces) {
      const first = [...piece].findIndex((c) => OPENERS.has(c));
      if (first > 0 && piece.length <= GLUE_MAX_CHARS)
        out.push([at, at + piece.length]);
      at += piece.length;
    }
  }
  return out;
}

/**
 * 이름 끝에 붙은, 빈칸이 든 괄호 풀이의 첫 자리(「뒤 살짝 보기(누르는 동안)」의 「(」, 없으면 -1). 이름만 놓이는 칸
 * (`KeepName`)은 문장과 달리 이 앞에서 줄을 바꿀 수 있다(2026-12-26 HQ 정함). 앱 `TextWrap.noteStart`와 같다
 */
export function nameNoteAt(name: string): number {
  const m = /\S(\([^()]*\s[^()]*\))$/.exec(name);
  return m ? m.index + 1 : -1;
}

/**
 * 가운뎃점 「·」를 앞 조각과 묶을 자리 [시작, 끝)들(2026-12-09 「제철 하늘 / ·달의 길」).
 * `break-keep`도 한글·닫는 괄호·칩 같은 한 덩이 요소와 「·」 사이는 앞뒤 모두 끊을 수 있는 자리로 본다(Chrome으로 잼,
 * 「더블 / ·소행성대」, 「더블· / 소행성대」. 숫자·영문끼리 「1·2」, 「ABC·DEF」는 끊지 않는다). 줄 첫머리에 「·」가
 * 오지 않게 「·」와 바로 앞 조각(빈칸이나 앞 「·」 뒤부터)만 묶고, 「·」 뒤는 줄바꿈 자리로 남긴다. 그래서 「·」로 이은
 * 긴 나열(「하나·둘·셋·넷」)도 「·」 뒤에서 줄을 바꿔 상자를 넘치지 않는다. 묶음(앞 조각과 「·」)이 「·」까지
 * `GLUE_MAX_CHARS`자를 넘으면 묶지 않는다
 */
export function middotRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? "";
    if (SPACE.test(c)) {
      start = -1;
      continue;
    }
    if (start < 0) start = i;
    if (c !== "·") continue;
    const len = i + 1 - start;
    if (len > 1 && len <= GLUE_MAX_CHARS) out.push([start, i + 1]);
    start = -1;
  }
  return out;
}

/**
 * 붙임표 「-」로 이은 한글 자리 이름(「위-오른쪽」·「앞-왼쪽 위」의 「앞-왼쪽」)을 묶을 자리 [시작, 끝)들(2026-12-14).
 * `break-keep`도 한글 사이 붙임표 뒤는 줄바꿈 자리로 봐서(Chrome으로 잼) 좁은 카드에서 「엣지 블럭 위- / 오른쪽」처럼
 * 자리 이름이 갈렸다. 붙임표 양쪽이 한글인 덩이만 묶고(뒤 쉼표·조사는 묶지 않는다), `GLUE_MAX_CHARS`자를 넘으면 묶지 않는다
 */
export function hyphenRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/[가-힣]+(?:-[가-힣]+)+/g))
    if (m[0].length <= GLUE_MAX_CHARS)
      out.push([m.index, m.index + m[0].length]);
  return out;
}

/**
 * 빈칸 없이 쓴 빼기 「공약−최소」를 묶을 자리 [시작, 끝)들(2026-12-23 마이티 규칙 고치기 「(공약 / −최소)×2」). `break-keep`도
 * 한글과 빼기 기호(−) 사이는 끊는다(Chrome으로 잼). 기호 양쪽 한글·숫자까지만 묶고, `GLUE_MAX_CHARS`자를 넘으면 묶지 않는다
 */
export function minusRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/[가-힣]+(?:−[가-힣\d]+)+/g))
    if (m[0].length <= GLUE_MAX_CHARS)
      out.push([m.index, m.index + m[0].length]);
  return out;
}

/**
 * 카드 무늬와 뒤에 붙은 끗수·조사(「♠A예요」·「♣이면」)를 묶을 자리 [시작, 끝)들(2026-12-22 마이티 「남은 카드 세기」 「◆ / A예요」).
 * 무늬 그림 뒤에서는 끗수와 조사 모두, 무늬 글자 뒤에서는 한글 조사에서 줄이 바뀐다(Chrome으로 잼). 묶음은 무늬부터 빈칸 앞이나
 * 「·」까지이고, `GLUE_MAX_CHARS`자를 넘으면 무늬와 바로 뒤 숫자·영문만 묶는다. 무늬 앞은 바로 앞의 여는 괄호·낫표만 함께
 * 묶는다. 무늬 그림 앞에서는 여는 낫표 뒤에서도 줄이 바뀐다(「뒤의 「 / ♥A의 무게」」, 2026-12-26).
 * 무늬와 수를 줄바꿈 없는 빈칸으로 띄운 공약(「♥ 8은」)도 묶는다. 무늬 그림 뒤에서는 그 빈칸 앞에서도 줄이 바뀐다(2026-12-25)
 */
export function suitRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/[「『(]*[♠◆♥♣]\xa0?[^\s·]*·?/g)) {
    const len =
      m[0].length <= GLUE_MAX_CHARS
        ? m[0].length
        : (/^[「『(]*.\xa0?[0-9A-Za-z]*/.exec(m[0])?.[0].length ?? 1);
    if (len > 1) out.push([m.index, m.index + len]);
  }
  return out;
}

/** 띄어 쓴 공약의 무늬와 수(「♥ 9」)를 줄바꿈 없는 빈칸으로 잇는다. 붙여 쓰면 카드 ♥9로 읽히는 글에 쓴다 */
export const keepBids = (text: string) =>
  text.replace(/([♠◆♥♣]) (\d)/g, "$1\xa0$2");

/** 화살표·도형·표시·곱셈 기호와 키 이름 기호(⌘). 카드 무늬(♠◆♥♣)는 `suitRanges`가 맡는다 */
const SYMBOL_HANGUL =
  /(?:(?![♠◆♥♣])[×÷\u2190-\u21ff\u2300-\u23ff\u25a0-\u27bf\u27f0-\u27ff\u2b00-\u2bff])+[가-힣]/;

/**
 * 기호 바로 뒤에 한글이 붙은 낱말(「✓예요.」·「×로」·「흰↔노랑,」)을 묶을 자리 [시작, 끝)들(2026-12-23 하트 복기 단원 「▶ / 로」).
 * `break-keep`도 이런 기호와 한글 사이는 앞뒤 모두 끊는다(Chrome으로 잼. 「①」·「+」 뒤는 끊지 않는다). 낱말을 통째로 묶고,
 * `GLUE_MAX_CHARS`자를 넘으면 기호부터 낱말 끝까지만, 그것도 넘으면 묶지 않는다
 */
export function symbolRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const at = m[0].search(SYMBOL_HANGUL);
    if (at < 0) continue;
    const start = m[0].length <= GLUE_MAX_CHARS ? 0 : at;
    if (m[0].length - start <= GLUE_MAX_CHARS)
      out.push([m.index + start, m.index + m[0].length]);
  }
  return out;
}

const OPERATOR = /^[÷×+−=]$/;
/** 셈식의 숫자. 은하의 별빛 「✦520」과 어림한 값 「약 2.7개예요.」도 숫자로 본다(「약」은 뒤 숫자와 한 낱말로 센다) */
const OPERAND = /^(약 )?\(*✦?\d/;
/** 셈식의 첫 숫자. 한글 낱말에 붙은 괄호로 시작해도 된다(「모양(8 + 8 + 12 + 12) = 472예요」) */
const FIRST_OPERAND = /^(?:\S*[가-힣]\(+✦?|(?:약 )?\(*✦?)\d/;
const FORMULA_WORD = /약 (?=✦?\d)\S+|\S+/g;

/**
 * 셈식의 [시작, 끝)이 상한 안인가. 상한 12자는 한글 폭(240px)으로 정한 것인데 셈식은 숫자·기호·빈칸이 많아 훨씬 좁아, 폭을 한글
 * 글자 수로 어림해 견준다. 맥 글꼴로 재면 숫자와 기호는 한글의 0.70배(굵은 글씨 0.75배), 빈칸은 0.24배다
 */
const formulaFits = (text: string, from: number, to: number) =>
  [...text.slice(from, to)].reduce(
    (n, c) => n + (/[가-힣✦]/.test(c) ? 1 : SPACE.test(c) ? 0.25 : 0.7),
    0,
  ) <= GLUE_MAX_CHARS;

/** 낱말에서 열린 채 남는 소괄호 수(닫는 것이 더 많으면 음수) */
const openBrackets = (word: string) =>
  word.split("(").length - word.split(")").length;

/**
 * 숫자 셈식(「8 ÷ 15,」·「53 − 10 = 43장이고」)을 묶을 자리 [시작, 끝)들(2026-12-23 마이티 프렌드 단원 「8 / ÷ 15」).
 * 숫자로 시작하는 낱말 사이에 셈 기호가 홀로 선 것만 셈식으로 본다(「1 ÷ 묶음 크기」는 아니다). 첫 숫자만은 한글에 붙은 괄호
 * 뒤에 와도 되고, 그 낱말부터 묶는다(「모양(8 + 8」, 2027-01-01). 셈식의 폭이 한글
 * `GLUE_MAX_CHARS`자를 넘으면 괄호 밖의 기호 앞에서만 나눈다: 앞에서부터 상한까지 이어 붙이고, 넘치면 새 묶음을 시작한다
 * (「(16 − 13) × 2」와 「+ (20 − 16)」). 그래서 기호가 줄 끝에 남지 않는다. 괄호까지 든 조각이 상한을 넘을 때만
 * 그 괄호 안의 기호 앞에서도 나눈다(「(3×3 + 2×2 + 1×1」과 「+ 1×1 + 2×2) ÷ 9」). 앞 빈칸이 줄바꿈 없는
 * 빈칸(U+00A0)인 기호 앞은 줄이 바뀌지 않으니 나누는 자리로 쓰지 않는다. 「기호 숫자」 하나가 상한을 넘으면 묶지 않는다.
 * 예전에는 글자 수로 세어 「6 + 6 / = 12점이에요.」로 갈렸다(2026-12-31)
 */
export function formulaRanges(text: string): [number, number][] {
  const words = [...text.matchAll(FORMULA_WORD)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
  const out: [number, number][] = [];
  let i = 0;
  while (i < words.length) {
    const first = words[i];
    i++;
    if (!first || !FIRST_OPERAND.test(first.text)) continue;
    // 앞 빈칸이 보통 빈칸인 기호마다 자른 토막들. 괄호 안의 토막은 앞 토막과 한 조각이다
    let bit = { from: first.start, to: first.end, signs: 0 };
    const pieces = [[bit]];
    let depth = openBrackets(first.text);
    for (;;) {
      const sign = words[i];
      const next = words[i + 1];
      if (!sign || !next) break;
      if (!OPERATOR.test(sign.text) || !OPERAND.test(next.text)) break;
      if (text[sign.start - 1] !== "\xa0") {
        bit = { from: sign.start, to: next.end, signs: 0 };
        if (depth <= 0) pieces.push([bit]);
        else pieces[pieces.length - 1]?.push(bit);
      }
      bit.to = next.end;
      bit.signs++;
      depth += openBrackets(next.text);
      i += 2;
    }
    const whole = (bits: (typeof bit)[]) => ({
      from: (bits[0] as typeof bit).from,
      to: (bits[bits.length - 1] as typeof bit).to,
      signs: bits.reduce((s, b) => s + b.signs, 0),
    });
    const runs: (typeof bit)[] = [];
    for (const p of pieces.flatMap((bits) => {
      const one = whole(bits);
      return formulaFits(text, one.from, one.to) ? [one] : bits;
    })) {
      const run = runs[runs.length - 1];
      if (run && formulaFits(text, run.from, p.to)) {
        run.to = p.to;
        run.signs += p.signs;
      } else runs.push({ ...p });
    }
    for (const r of runs)
      if (r.signs > 0 && formulaFits(text, r.from, r.to))
        out.push([r.from, r.to]);
  }
  return out;
}

/**
 * 줄바꿈 없이 묶을 자리 전부: 닫는 괄호·낫표 뒤 조사(`bracketJosaRanges`), 숫자·단위 뒤 조사(`unitJosaRanges`),
 * 가운뎃점과 앞 조각(`middotRanges`), 낱말 바로 뒤 여는 괄호(`openBracketRanges`), 한글 사이 붙임표(`hyphenRanges`),
 * 한글 뒤 빼기 기호(`minusRanges`), 카드 무늬와 바로 앞 여는 것·뒤 끗수·조사(`suitRanges`), 기호와 뒤 한글(`symbolRanges`), 숫자 셈식(`formulaRanges`). 같은 낱말에 둘 다 있으면
 * (「빽도(뒤로 1칸)를」의 「)를」과 「1칸)를」) 하나로 합친다. 띄어 쓴 단위(「몇 %일까요?」·「12,500 K」)와 셈식, 띄어 쓴 공약(`keepBids`) 말고는
 * 모두 한 낱말(빈칸 사이) 안이다. 셈식과 공약 묶음은 낱말 경계에서 끝나, 합쳐도 그 낱말이나 묶음보다 길어지지 않는다. 띄어 쓴
 * 단위는 숫자 앞에 붙은 글까지 합쳐질 수 있다(「별(30,000 K)은」)
 */
export function glueRanges(text: string): [number, number][] {
  return mergeRanges([
    ...bracketJosaRanges(text),
    ...unitJosaRanges(text),
    ...middotRanges(text),
    ...openBracketRanges(text),
    ...hyphenRanges(text),
    ...minusRanges(text),
    ...suitRanges(text),
    ...symbolRanges(text),
    ...formulaRanges(text),
  ]);
}

/** 겹치는 묶음 자리를 합쳐 글 차례로 돌려준다 */
export function mergeRanges(
  ranges: readonly (readonly [number, number])[],
): [number, number][] {
  const all = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [s, e] of all) {
    const last = out[out.length - 1];
    if (last && s < last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** 글 조각과 그 조각이 든 묶음 번호(`glueRanges`의 차례, 묶음 밖은 -1) */
export type GluePart = { text: string; glue: number };

/** `at` 자리가 든 묶음 번호(밖은 -1) */
export function glueAt(
  ranges: readonly [number, number][],
  at: number,
): number {
  return ranges.findIndex(([s, e]) => s <= at && at < e);
}

/**
 * 글의 [from, to) 부분을 묶음 경계에서 자른다. 묶음 자리(`ranges`)는 글 전체로 찾은 것을 넘길 수 있다(공식 칩처럼 글을
 * 여러 조각으로 나눠 그릴 때 조각마다 같은 묶음 번호를 받게).
 */
export function glueParts(
  text: string,
  ranges: readonly [number, number][] = glueRanges(text),
  from = 0,
  to = text.length,
): GluePart[] {
  const cuts = new Set([from, to]);
  for (const [s, e] of ranges) {
    if (s > from && s < to) cuts.add(s);
    if (e > from && e < to) cuts.add(e);
  }
  const at = [...cuts].sort((a, b) => a - b);
  const out: GluePart[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i] as number;
    const b = at[i + 1] as number;
    if (b > a) out.push({ text: text.slice(a, b), glue: glueAt(ranges, a) });
  }
  return out;
}

/** 괄호·낫표 뒤 조사를 묶을 자리가 있는가(시험에서 쓴다) */
export function hasBracketJosa(text: string): boolean {
  return bracketJosaRanges(text.replace(/\*\*/g, "")).length > 0;
}

/** 묶을 자리(괄호·낫표 뒤 조사, 숫자·단위 뒤 조사, 가운뎃점, 여는 괄호, 한글 사이 붙임표, 빼기 기호, 카드 무늬, 기호 뒤 한글, 숫자 셈식)가 하나라도 있는가. 굵은 글씨 표시는 걷어 내고 본다(시험에서 쓴다) */
export function hasGlue(text: string): boolean {
  return glueRanges(text.replace(/\*\*/g, "")).length > 0;
}
