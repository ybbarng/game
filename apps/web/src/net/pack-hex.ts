/**
 * 섞은 덱과 카드 열쇠는 거의 모두 긴 16진수다. 브라우저 저장소는 글자 수로 자리를 세므로, 16진수 세 글자를 한 글자로
 * 담아 셋에 하나로 줄인다. 되돌리면 처음과 똑같다. JSON 글에만 쓴다(담은 글의 첫 글자로 예전 글과 가른다)
 */
const DIGITS = 3;
/** 담은 글의 첫 글자와, 담은 16진수 앞에 두는 글자. 그 뒤에 글자 수가 온다 */
const MARK = "\uE000";
/** 담는 글자의 시작(한자 자리). 셋을 담은 값과 글자 수가 0~4095라 짝이 있어야 하는 글자에 닿지 않는다 */
const BASE = 0x4e00;

const char = (value: number) => String.fromCharCode(BASE + value);

export function packHex(text: string): string {
  // 원래 글에 표시가 있으면 되돌릴 때 헷갈리니 그대로 둔다.
  if (text.includes(MARK)) return text;
  const packed = text.replace(/[0-9a-f]{16,4095}/g, (hex) => {
    let out = MARK + char(hex.length);
    for (let i = 0; i < hex.length; i += DIGITS)
      out += char(Number.parseInt(hex.slice(i, i + DIGITS), 16));
    return out;
  });
  return MARK + packed;
}

export function unpackHex(text: string): string {
  if (!text.startsWith(MARK)) return text;
  const parts: string[] = [];
  let at = 1;
  for (;;) {
    const mark = text.indexOf(MARK, at);
    if (mark < 0) break;
    parts.push(text.slice(at, mark));
    const length = text.charCodeAt(mark + 1) - BASE;
    at = mark + 2;
    for (let left = length; left > 0; left -= DIGITS) {
      const value = text.charCodeAt(at++) - BASE;
      parts.push(value.toString(16).padStart(Math.min(left, DIGITS), "0"));
    }
  }
  parts.push(text.slice(at));
  return parts.join("");
}
