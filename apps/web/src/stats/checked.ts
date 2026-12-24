import type { GameKit } from "@/game/kit";
import { endsWithRetire } from "@/net/fair-verify";
import type { ArchiveSource } from "@/review/recorder";
import { replayArchive } from "@/review/replay";

import type { CheckedStats } from "./pending";
import { StatsRecorder, type StatsTarget } from "./recorder";

/**
 * 게임 끝 검증을 통과한 기록(`source`)을 처음부터 다시 돌려, 내 자리에서 끝난 판과 게임의 기록을 만든다. 기다리던 기록은
 * 여기에 있는 것만 넣는다(`settleStats`). 끝까지 치지 않아 카드를 모르는 판에서 그만둔 게임은, 다시 돌린 마지막 상태에서
 * 그만둔 것으로 본다(그 판은 결과가 없어 쌓인 점수가 그대로다)
 */
export function checkedStats<Rules, State, View, Action, Event, Extra>(
  kit: GameKit<Rules, State, View, Action, Event, Extra>,
  source: ArchiveSource,
  seat: number,
  target: Pick<StatsTarget, "game" | "mode" | "key">,
): CheckedStats {
  const checked: CheckedStats = { rounds: [], games: [], whole: false };
  const recorder = new StatsRecorder(
    kit.stats,
    { game: target.game, mode: target.mode, key: target.key },
    {
      round: (r) => checked.rounds.push(r),
      game: (g) => checked.games.push(g),
    },
  );
  const { states, events, error } = replayArchive(kit, source);
  for (const [i, state] of states.entries())
    recorder.observe({
      view: kit.viewOf(state, seat),
      events: events[i] ?? [],
    });
  checked.whole = error === null && states.length === source.log.length + 1;
  const last = states.at(-1);
  if (!checked.whole && last !== undefined && endsWithRetire(source.log)) {
    const quit = kit.step(last, 0, kit.retireAction);
    if (quit.ok)
      recorder.observe({
        view: kit.viewOf(quit.state, seat),
        events: quit.events,
      });
  }
  return checked;
}
