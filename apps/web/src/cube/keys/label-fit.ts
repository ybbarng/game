/**
 * 키 그림의 칸 글(수 이름·짧은 낱말)을 칸 너비에 맞는 글자 크기로 줄인다. 휴대폰의 열 칸짜리 줄은 칸이 25px 안팎이라
 * 「Uw'」를 14px로 쓰면 칸 밖으로 나갔다(2026-12-23).
 */

/** 글자 하나의 너비(글자 크기 = 1). 맥보다 넓은 리눅스 글꼴에서도 들어가게 넉넉히 잡는다 */
function charWidth(ch: string): number {
  if (/[가-힣]/.test(ch)) return 1;
  if (/[MWmw]/.test(ch)) return 0.95;
  if (/[A-Z+−]/.test(ch)) return 0.8;
  if (/['′]/.test(ch)) return 0.35;
  return 0.67;
}

/** 줄을 바꾸지 않는 가장 긴 낱말의 너비(글자 크기 = 1) */
export function widestWord(label: string): number {
  return Math.max(
    ...label
      .split(" ")
      .map((word) => [...word].reduce((sum, ch) => sum + charWidth(ch), 0)),
  );
}

/**
 * 칸(`container-type: inline-size`) 안 글자 크기. `max`(px)에서 시작해 가장 긴 낱말이 칸 너비의 90%에 들어가게 줄이고
 * (글꼴이 더 넓은 기기의 몫을 남긴다), 읽을 수 있게 8px 아래로는 줄이지 않는다
 */
export function fitFontSize(label: string, max: number): string {
  return `clamp(8px, ${(90 / widestWord(label)).toFixed(1)}cqw, ${max}px)`;
}
