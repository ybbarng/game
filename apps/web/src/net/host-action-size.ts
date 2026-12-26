/**
 * 방장이 참가자에게서 받는 행동 하나의 크기(JSON 글자 수). 방장은 받은 행동을 기록에 넣고, 마이티는 물음의 약속에도 싣는다.
 * 게임마다 가장 긴 정직한 행동보다 넉넉히 두고, 마이티는 방장이 덧붙이는 덱 자리까지 실은 물음이 물음 크기(`MAX_QUERY_CHARS`)보다
 * 20자 넘게 작게 둔다(`host-action-size.test.ts`). 컴퓨터끼리 재서 마이티의 가장 긴 정직한 행동은 버리기 80자다
 */
const MAX_CHARS: Readonly<Record<string, number>> = {
  mighty: 180,
};

/** 정해 두지 않은 게임 */
const DEFAULT_CHARS = 1_000;

/** 이 게임에서 받는 가장 큰 행동 */
export const maxActionChars = (game: string): number =>
  MAX_CHARS[game] ?? DEFAULT_CHARS;

/** 받는 크기 안의 행동인가 */
export const fitsAction = (game: string, action: unknown): boolean =>
  JSON.stringify(action).length <= maxActionChars(game);
