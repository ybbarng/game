/**
 * 방장 화면 하나를 받는 크기(JSON 글자 수). 참가자는 게임을 확인할 화면을 탭에 남기는데 탭의 저장 공간은 작다. 게임마다
 * 가장 큰 화면의 다섯 배가 넘게 둔다. 화면이 크게 늘어나는 칸을 만들려면 크기를 늘린 것부터 배포한다
 * (`docs/13-mental-poker.md` 「받는 크기」)
 */
const MAX_CHARS: Readonly<Record<string, number>> = {
  mighty: 40_000,
  hearts: 20_000,
  gostop: 60_000,
  minhwatu: 40_000,
  nyrongppong: 10_000,
  onecard: 10_000,
  // 판 게임은 둔 수가 쌓인다. 끝나지 않는 긴 대국도 막지 않게 넉넉히 둔다
  chess: 1_000_000,
  janggi: 500_000,
  baduk: 500_000,
  omok: 50_000,
  baseball: 50_000,
  yut: 50_000,
  galaxy: 100_000,
};

export const SIZED_GAMES = Object.keys(MAX_CHARS);

/** 하트는 판마다 점수 넷이 한 줄씩 쌓이고, 끝 점수의 4분의 1쯤 되는 판을 할 수 있다 */
const CHARS_PER_END_SCORE = 20;
const LONGEST_END_SCORE = 9_999;

/** 이 게임에서 받는 가장 큰 화면. 규칙은 시작할 때 들은 것이고, 듣지 못했으면 null */
export function maxViewChars(game: string, rules: unknown): number {
  const most = MAX_CHARS[game] ?? Number.POSITIVE_INFINITY;
  if (game !== "hearts") return most;
  const { endScore = LONGEST_END_SCORE } = (rules ?? {}) as {
    endScore?: number;
  };
  return most + CHARS_PER_END_SCORE * endScore;
}
