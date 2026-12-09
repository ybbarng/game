/*
 * 닫는 괄호·낫표 바로 뒤에 붙은 조사가 줄 첫머리로 떨어지지 않게 묶을 자리를 찾는다(2026-12-06 처음 온 사람 점검).
 * 낱말 단위 줄바꿈(`break-keep`)도 닫는 괄호 뒤는 끊을 수 있는 자리로 본다. 그래서 좁은 휴대폰 화면에서
 * 「카드(손패) / 가」, 「「원카드!」 / 를」처럼 조사만 다음 줄로 넘어간다(Chrome으로 잼). 큰따옴표(`"원카드!"를`)는 끊지 않는다.
 * 낫표 뒤 조사는 글을 고쳐 피할 수 없어 글은 그대로 두고, 그리는 쪽이 이 자리를 줄이 안 바뀌는 묶음으로 감싼다.
 * 글자를 더 넣지 않으므로(폭 없는 글자 대신 묶음) 복사·찾기·화면 읽기 글이 그대로다.
 * 숫자 뒤 %·° 같은 단위 기호 뒤 조사(「2.6% / 예요」)도 같은 까닭으로 묶는다(`unitJosaRanges`, 둘을 합친 것은 `glueRanges`).
 */

/** 닫는 괄호·낫표와 짝이 되는 여는 것 */
const OPEN_OF: Record<string, string> = { ")": "(", "」": "「", "』": "『" };
const HANGUL = /[가-힣]/;
const SPACE = /\s/;

/**
 * 묶을 자리 [시작, 끝)들. 끝은 닫는 괄호 뒤에 붙어 이어지는 글(빈칸 앞)까지다. 괄호 안에 빈칸이 없는 짧은 풀이면
 * 시작을 여는 괄호 앞 낱말까지 넓혀(「카드(손패)가」 통째로) 풀이가 뜻하는 말과 떨어지지 않게 한다. 괄호 안에 빈칸이
 * 있으면 그 안에서는 줄을 바꿀 수 있게 닫는 괄호부터 묶는다.
 * `skip`인 글자(굵은 글씨 표시 `**`처럼 그리지 않는 글자)는 괄호와 조사 사이에 있어도 건너뛴다.
 */
export function bracketJosaRanges(
  text: string,
  skip: (i: number) => boolean = () => false,
): [number, number][] {
  const out: [number, number][] = [];
  let done = 0;
  for (let i = 0; i < text.length; i++) {
    const open = OPEN_OF[text[i] ?? ""];
    if (!open || skip(i)) continue;
    let j = i + 1;
    while (j < text.length && skip(j)) j++;
    if (!HANGUL.test(text[j] ?? "")) continue;
    let end = j;
    while (end < text.length && !SPACE.test(text[end] ?? "")) end++;
    let start = i;
    for (let k = i - 1; k >= done && !SPACE.test(text[k] ?? ""); k--)
      if (text[k] === open) {
        start = k;
        while (start > done && !SPACE.test(text[start - 1] ?? "")) start--;
        break;
      }
    out.push([start, end]);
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
 * 묶는 낱말의 보이는 글자 수 상한. 묶음은 줄을 바꾸지 못해, 상자보다 길면 밖으로 넘친다. 360px 휴대폰의 글 상자(여백 빼고
 * 약 300px)에 제목 글씨(20px)로도 들어가게 한글 12자(240px)까지만 묶고, 더 긴 낱말(「43,252,003,274,489,856,000가지,」)은
 * 묶지 않아 `wrap-anywhere`가 끊게 둔다. 실행 중에 숫자를 이어 붙이는 글도 이 상한에 걸린다
 */
export const GLUE_MAX_CHARS = 12;

/** 숫자·단위와 뒤 조사를 묶을 자리 [시작, 끝)들. `skip`인 글자(굵은 글씨 표시 등)는 건너뛰고 본다 */
export function unitJosaRanges(
  text: string,
  skip: (i: number) => boolean = () => false,
): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const start = m.index;
    const end = start + m[0].length;
    let shown = "";
    for (let i = start; i < end; i++) if (!skip(i)) shown += text[i];
    if (shown.length <= GLUE_MAX_CHARS && NUMBER_UNIT.test(shown))
      out.push([start, end]);
  }
  return out;
}

/** 여는 괄호·낫표 */
const OPENERS = new Set(Object.values(OPEN_OF));

/**
 * 낱말 바로 뒤에 붙은 여는 괄호·낫표를 앞 낱말과 묶을 자리 [시작, 끝)들(2026-12-09 「활로 / (숨 쉴 곳)라고」).
 * `break-keep`도 한글·칩 뒤의 여는 괄호 앞은 줄바꿈 자리로 본다(Chrome으로 잼, 「카드 / (손패)가」·「[R] / (오른쪽 면)을」·
 * 「이것을 / 「원카드」」. 영문·숫자 뒤 「OLL(」·「3(」는 끊지 않는다). 풀이가 무엇을 푸는지 끊겨 읽히지 않게 앞 낱말
 * 첫머리부터 괄호 안 첫 조각(빈칸 앞)까지 묶는다(「활로(숨」). 괄호 앞에 빈칸이 있으면 묶지 않고, 보이는 글자가
 * `GLUE_MAX_CHARS`를 넘으면 묶지 않는다. 묶음은 한 낱말 안이라 같은 낱말의 다른 묶음과 합쳐도 길어지지 않는다
 */
export function openBracketRanges(
  text: string,
  skip: (i: number) => boolean = () => false,
): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const start = m.index;
    const wordEnd = start + m[0].length;
    let shown = 0;
    let seenBefore = false;
    for (let i = start; i < wordEnd; i++) {
      if (skip(i)) continue;
      if (OPENERS.has(text[i] ?? "") && seenBefore) {
        // 이 낱말 안에서 여는 괄호 앞 글자는 이미 보였다: 낱말 첫머리부터 낱말 끝(빈칸 앞)까지
        let visible = shown;
        for (let j = i; j < wordEnd; j++) if (!skip(j)) visible++;
        if (visible <= GLUE_MAX_CHARS) out.push([start, wordEnd]);
        break;
      }
      seenBefore = true;
      shown++;
    }
  }
  return out;
}

/**
 * 가운뎃점 「·」를 앞 조각과 묶을 자리 [시작, 끝)들(2026-12-09 「제철 하늘 / ·달의 길」).
 * `break-keep`도 한글·닫는 괄호·칩 같은 한 덩이 요소와 「·」 사이는 앞뒤 모두 끊을 수 있는 자리로 본다(Chrome으로 잼,
 * 「더블 / ·소행성대」, 「더블· / 소행성대」. 숫자·영문끼리 「1·2」, 「ABC·DEF」는 끊지 않는다). 줄 첫머리에 「·」가
 * 오지 않게 「·」와 바로 앞 조각(빈칸이나 앞 「·」 뒤부터)만 묶고, 「·」 뒤는 줄바꿈 자리로 남긴다. 그래서 「·」로 이은
 * 긴 나열(「하나·둘·셋·넷」)도 「·」 뒤에서 줄을 바꿔 상자를 넘치지 않는다. 앞 조각이 `GLUE_MAX_CHARS`를 넘으면 묶지 않는다
 */
export function middotRanges(
  text: string,
  skip: (i: number) => boolean = () => false,
): [number, number][] {
  const out: [number, number][] = [];
  let shown = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? "";
    if (SPACE.test(c)) {
      start = -1;
      shown = 0;
      continue;
    }
    if (start < 0) start = i;
    if (skip(i)) continue;
    shown++;
    if (c !== "·") continue;
    if (shown > 1 && shown <= GLUE_MAX_CHARS) out.push([start, i + 1]);
    start = -1;
    shown = 0;
  }
  return out;
}

/**
 * 줄바꿈 없이 묶을 자리 전부: 닫는 괄호·낫표 뒤 조사(`bracketJosaRanges`), 숫자·단위 뒤 조사(`unitJosaRanges`),
 * 가운뎃점과 앞 조각(`middotRanges`), 낱말 바로 뒤 여는 괄호(`openBracketRanges`). 같은 낱말에 둘 다 있으면
 * (「빽도(뒤로 1칸)를」의 「)를」과 「1칸)를」) 하나로 합친다. 묶음은 모두 한 낱말(빈칸 사이) 안이라 합쳐도 그 낱말보다
 * 길어지지 않는다
 */
export function glueRanges(
  text: string,
  skip: (i: number) => boolean = () => false,
): [number, number][] {
  return mergeRanges([
    ...bracketJosaRanges(text, skip),
    ...unitJosaRanges(text, skip),
    ...middotRanges(text, skip),
    ...openBracketRanges(text, skip),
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

/** 괄호·낫표나 숫자·단위 뒤 조사를 묶을 자리가 있는가(시험에서 쓴다) */
export function hasGlue(text: string): boolean {
  return glueRanges(text.replace(/\*\*/g, "")).length > 0;
}
