/** 검사 문구에 늘어놓는 회차는 이만큼까지만 */
const SHOWN_ROUNDS = 5;

/** 「3, 7, 9」. 다섯이 넘으면 「1, 2, 3, 4, 5 외 12개」. `unit`은 회차마다 붙이는 말(「회차」) */
export function roundList(rounds: readonly number[], unit = ""): string {
  const more = rounds.length - SHOWN_ROUNDS;
  const names = rounds.slice(0, SHOWN_ROUNDS).map((r) => `${r}${unit}`);
  return `${names.join(", ")}${more > 0 ? ` 외 ${more}개` : ""}`;
}
