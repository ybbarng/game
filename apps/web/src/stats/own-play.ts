import type { GameRecords } from "./outcome";
import type { RoundRecord } from "./records";

/** 내가 한 수라도 둔 판. 컴퓨터만 둔 판(`stoodIn`)은 결과(승패, 마이티에서 번 돈)로만 센다 */
export function ownRounds(rounds: readonly RoundRecord[]): RoundRecord[] {
  return rounds.filter((r) => !r.stoodIn);
}

/** 판에서 잰 값의 글(평균, 가장 좋은 판, 번 돈). 잰 판(`from`)이 없으면 「—」 */
export function measured(from: { rounds: number }, text: string): string {
  return from.rounds === 0 ? "—" : text;
}

/**
 * 게임의 요약(`summarize`)에서 결과로 세는 칸(`results`)만 모든 판으로 내고, 잡은 횟수·평균 등수처럼 내가 한 일을 보이는
 * 나머지는 내가 둔 판(`ownRounds`)으로 낸다. `own`은 모든 칸을 내가 둔 판으로 낸 것이다
 */
export function summarizeOwn<S extends object, K extends keyof S>(
  summarize: (rounds: GameRecords["rounds"], games: GameRecords["games"]) => S,
  { rounds, games }: GameRecords,
  results: readonly K[],
): S & { own: S } {
  const own = summarize(ownRounds(rounds), games);
  const every = summarize(rounds, games);
  const counted = Object.fromEntries(
    results.map((key) => [key, every[key]]),
  ) as Pick<S, K>;
  return { ...own, ...counted, own };
}
