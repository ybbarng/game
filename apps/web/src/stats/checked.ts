import type { GameKit } from "@/game/kit";
import { endsWithRetire } from "@/net/fair-verify";
import type { ArchiveSource } from "@/review/recorder";
import { replayArchive } from "@/review/replay";

import { ChoiceCount, isChoice } from "./choices";
import { gameWon } from "./outcome";
import type { CheckedStats } from "./pending";
import { StatsRecorder, type StatsTarget } from "./recorder";
import type { GameRecord, RoundRecord } from "./records";

/**
 * 게임 끝 검증을 통과한 기록(`source`)을 처음부터 다시 돌려, 내 자리에서 끝난 판과 게임의 기록을 만든다. 내 기록에는 이것을
 * 넣는다(`settleStats`). 끝까지 치지 않아 카드를 모르는 판에서 그만둔 게임은, 다시 돌린 마지막 상태에서 그만둔 것으로
 * 본다(그 판은 결과가 없어 쌓인 점수가 그대로다).
 *
 * 내가 끊긴 동안 컴퓨터만 둔 판은 뺀다. 게임 전체를 컴퓨터만 뒀으면 이긴 게임도 뺀다. 진 게임은 남겨, 끊어서 진 게임을
 * 피할 수 없게 한다. 한 판짜리 게임은 판이 곧 게임이라, 진 판에 표시(`stoodIn`)를 달아 남긴다
 */
export function checkedStats<Rules, State, View, Action, Event, Extra>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
  source: ArchiveSource,
  seat: number,
  target: Pick<StatsTarget, "game" | "mode" | "key" | "people">,
): CheckedStats {
  const { game, mode, key, people } = target;
  const rounds: { record: RoundRecord; botOnly: boolean }[] = [];
  const games: GameRecord[] = [];
  let inRound = new ChoiceCount();
  const inGame = new ChoiceCount();
  const recorder = new StatsRecorder(
    kit.stats,
    { game, mode, key, ...(people ? { people } : {}) },
    {
      round: (record) => rounds.push({ record, botOnly: inRound.botOnly }),
      game: (record) => games.push(record),
    },
  );
  const { log } = source;
  const { states, events, error } = replayArchive(kit, source);
  for (const [i, state] of states.entries()) {
    // 0번은 대국을 만들 때라 앞선 행동이 없다
    const entry = log[i - 1];
    if (entry?.seat === seat && isChoice(kit.id, entry.action)) {
      inRound.add(entry);
      inGame.add(entry);
    }
    const happened = events[i] ?? [];
    recorder.observe({ view: kit.viewOf(state, seat), events: happened });
    if (kit.stats.roundEnded(happened)) inRound = new ChoiceCount();
  }
  const whole = error === null && states.length === log.length + 1;
  const last = states.at(-1);
  if (!whole && last !== undefined && endsWithRetire(log)) {
    const quit = kit.step(last, 0, kit.retireAction);
    if (quit.ok)
      recorder.observe({
        view: kit.viewOf(quit.state, seat),
        events: quit.events,
      });
  }
  const won = games.some((g) => gameWon(g.data));
  const oneRound =
    rounds.length === 1 && games.length === 1 && !endsWithRetire(log);
  const { unit, outcome } = kit.stats.result;
  /** 한 판짜리 게임의 판 기록에도 이긴 것이 남지 않게 한다. 마이티는 판을 이기고도 돈 순위로 질 수 있다 */
  const lost = ({ data }: RoundRecord) =>
    !won && (unit === "game" || outcome(data) !== "win");
  return {
    rounds: rounds.flatMap(({ record, botOnly }) => {
      if (!botOnly) return [record];
      return oneRound && lost(record)
        ? [{ ...record, stoodIn: true as const }]
        : [];
    }),
    games: inGame.botOnly && won ? [] : games,
  };
}
