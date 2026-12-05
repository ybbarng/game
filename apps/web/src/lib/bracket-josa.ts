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

/** 묶을 자리가 있는가(시험에서 쓴다) */
export function hasBracketJosa(text: string): boolean {
  return bracketJosaRanges(text.replace(/\*\*/g, "")).length > 0;
}
