/**
 * 시험 도우미: 참가자가 받은 화면으로 담은 판·게임 기록을, 게임 끝 검증이 다시 계산한 기록과 견준다. 참가자의 내 기록에는
 * 다시 계산한 값이 들어가므로(`stats/pending.ts`) 정직한 방에서는 둘이 같아야 한다
 */
import type { GameKit } from "@/game/kit";
import type { AuditResult } from "@/net/guest-room";
import type { ArchiveSource } from "@/review/recorder";

import { checkedStats } from "./checked";
import type { CheckedStats } from "./pending";
import { StatsRecorder, type StatsTarget } from "./recorder";

const TARGET: StatsTarget = {
  game: "game",
  mode: "online",
  key: "online:room",
};

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
type AnyKit = GameKit<any, any, any, any, any, any>;

interface Guest {
  seat: number | null;
  match: unknown;
  // biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
  on(event: any, listener: any): unknown;
}

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
type Shown = { view: any; events: any[] };

interface Match {
  drain(): Shown[];
  subscribe(listener: (shown: Shown) => void): unknown;
}

/** 저장할 기록에서 끝난 때를 뺀 것. 다시 계산한 때는 게임이 끝난 때와 다르다 */
const withoutTime = ({ rounds, games }: CheckedStats) => ({
  rounds: rounds.map(({ at: _, ...round }) => round),
  games: games.map(({ at: _, ...game }) => game),
});

/** 첫 수를 두기 전에 부른다. `both`는 게임 끝 검증이 통과한 뒤에 부른다 */
export function watchStats(kit: AnyKit, guest: Guest) {
  const shown: CheckedStats = { rounds: [], games: [] };
  const recorder = new StatsRecorder(kit.stats, TARGET, {
    round: (r) => shown.rounds.push(r),
    game: (g) => shown.games.push(g),
  });
  const follow = (match: Match) => {
    for (const s of match.drain()) recorder.observe(s);
    match.subscribe((s) => recorder.observe(s));
  };
  if (guest.match) follow(guest.match as Match);
  else guest.on("match", follow);
  let source: ArchiveSource | null = null;
  const results: AuditResult[] = [];
  guest.on("audit", (result: AuditResult, checked: ArchiveSource | null) => {
    results.push(result);
    source = checked;
  });
  return {
    results,
    /** 화면으로 담은 기록과 다시 계산한 기록(끝난 때는 뺀다) */
    both() {
      if (!source) throw new Error("통과한 검증이 없다");
      const again = checkedStats(kit, source, guest.seat as number, TARGET);
      return { shown: withoutTime(shown), again: withoutTime(again) };
    },
  };
}
