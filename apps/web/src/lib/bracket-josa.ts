/*
 * 닫는 괄호·낫표 바로 뒤에 붙은 조사가 줄 첫머리로 떨어지지 않게 묶을 자리를 찾는다(2026-12-06 처음 온 사람 점검).
 * 낱말 단위 줄바꿈(`break-keep`)도 닫는 괄호 뒤는 끊을 수 있는 자리로 본다. 그래서 좁은 휴대폰 화면에서
 * 「카드(손패) / 가」, 「「원카드!」 / 를」처럼 조사만 다음 줄로 넘어간다(Chrome으로 잼). 큰따옴표(`"원카드!"를`)는 끊지 않는다.
 * 낫표 뒤 조사는 글을 고쳐 피할 수 없어 글은 그대로 두고, 그리는 쪽이 이 자리를 줄이 안 바뀌는 묶음으로 감싼다.
 * 글자를 더 넣지 않으므로(폭 없는 글자 대신 묶음) 복사·찾기·화면 읽기 글이 그대로다.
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

/** 글 조각과 그 조각이 든 묶음 번호(`bracketJosaRanges`의 차례, 묶음 밖은 -1) */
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
  ranges: readonly [number, number][] = bracketJosaRanges(text),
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

/** 묶을 자리가 있는가(시험에서 쓴다) */
export function hasBracketJosa(text: string): boolean {
  return bracketJosaRanges(text.replace(/\*\*/g, "")).length > 0;
}
