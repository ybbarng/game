/**
 * 키 그림의 칸 글(수 이름·짧은 낱말)을 칸 너비에 맞는 글자 크기로 줄인다. 휴대폰의 열 칸짜리 줄은 칸이 25px 안팎이라
 * 「Uw'」를 14px로 쓰면 칸 밖으로 나갔다(2026-12-23).
 */

/** 키보드 그림(`KeyboardMap`)의 격자. 길이는 그림 폭의 %(cqw)이고, 그리는 쪽과 글자 크기를 셈하는 쪽이 함께 쓴다 */
export const KEY_GRID = {
  /** 가로 격자 칸 수(키 하나의 폭 1 = 4칸) */
  tracks: 60,
  /** 격자 틈 */
  gap: 0.35,
  /** 키 칸의 한쪽 안쪽 여백 */
  padX: 0.4,
} as const;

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

/** 8px 글자로도 가장 긴 낱말이 갈리지 않는 칸 너비(테두리까지). 「되돌리기」를 글자 키에 둔 배치에서 그 칸만 넓힌다 */
export function wordCellWidth(label: string): string {
  return `${Math.ceil((widestWord(label) * 8) / 0.95 + 2)}px`;
}

/**
 * 키보드 그림(`KeyboardMap`) 칸의 낱말 크기. `tracks`는 그 칸이 차지하는 격자 칸 수. 바탕 글자의 `em`배에서 시작해 칸
 * 안쪽 너비(테두리 2px을 뺌)의 90%에 들어가게 줄인다
 */
export function fitWordSize(label: string, tracks: number, em: number): string {
  const { gap, padX } = KEY_GRID;
  const track = (100 - (KEY_GRID.tracks - 1) * gap) / KEY_GRID.tracks;
  const inner = tracks * track + (tracks - 1) * gap - 2 * padX;
  const share = 0.9 / widestWord(label);
  return `min(${em}em, calc(${(inner * share).toFixed(2)}cqw - ${(2 * share).toFixed(2)}px))`;
}

/**
 * 칸(`container-type: inline-size`) 안 글자 크기. `max`(px)에서 시작해 가장 긴 낱말이 칸 너비의 90%에 들어가게 줄이고
 * (글꼴이 더 넓은 기기의 몫을 남긴다), 읽을 수 있게 8px 아래로는 줄이지 않는다
 */
export function fitFontSize(label: string, max: number): string {
  return `clamp(8px, ${(90 / widestWord(label)).toFixed(1)}cqw, ${max}px)`;
}
