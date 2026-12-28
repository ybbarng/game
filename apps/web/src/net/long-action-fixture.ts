// 6마 방에서 참가자 하나가 죽이기와 턴의 마지막 카드에 긴 칸을 붙여 내는 판(long-action*.test.ts)
import { heuristicBot } from "@game/mighty-ai";
import { type PlayerView, presetRules } from "@game/mighty-engine";

import { bidsTop, setup, until } from "./fair-room-fixture";

/** 긴 칸을 붙일 걸음: 죽이기, 턴의 마지막 카드 */
function padded(view: PlayerView): "kill" | "last" | null {
  if (view.decision?.kind === "kill") return "kill";
  const { trick } = view;
  if (
    view.phase === "play" &&
    trick &&
    trick.plays.length + 1 === view.players.length
  )
    return "last";
  return null;
}

/**
 * 0번 참가자가 주공이 되어 한 판을 둔다. 긴 칸을 붙일 걸음마다 처음에는 긴 칸을 붙여 내고, 거절되면 그대로 다시 낸다
 */
export async function playWithLongActions() {
  // 이 씨앗의 판에서 0번 참가자가 턴의 마지막 카드를 낸다
  const { host, guests, incidents } = await setup(
    presetRules("standard6"),
    2,
    undefined,
    undefined,
    "six-1",
  );
  await host.start();
  await until(() => guests.every((g) => g.match !== null));
  const [long] = guests;
  if (!long) throw new Error("참가자가 없다");
  let rejected = 0;
  long.on("rejected", () => rejected++);
  /** 긴 칸을 붙여 낸 걸음(같은 걸음에는 한 번만) */
  const sent: string[] = [];
  const cheat = bidsTop("g0");
  // 주공(0번 참가자)은 1번 참가자가 가진 카드를 죽여, 방장이 참가자에게 묻게 한다
  const killOther = (view: PlayerView, key: string) => {
    if (key !== "g0" || view.decision?.kind !== "kill") return null;
    const card = guests[1]?.match
      ?.current()
      .hand.find((c) => !view.killFailed.includes(c));
    return card ? { type: "kill" as const, card } : null;
  };
  const match = host.match;
  await until(() => {
    const hostView = match?.current();
    if (hostView?.phase === "roundEnd" || hostView?.phase === "gameOver")
      return true;
    const views: [string, PlayerView | undefined, (a: never) => unknown][] = [
      ["host", hostView, (a) => match?.submit(a)],
      ...guests.map(
        (g, k) =>
          [`g${k}`, g.match?.current(), (a: never) => g.match?.submit(a)] as [
            string,
            PlayerView | undefined,
            (a: never) => unknown,
          ],
      ),
    ];
    for (const [key, view, submit] of views) {
      if (!view?.decision || view.decision.kind === "continue") continue;
      const action =
        cheat(view, key) ??
        killOther(view, key) ??
        heuristicBot.decide(view, { seed: 3 });
      const kind = key === "g0" ? padded(view) : null;
      const step = `${kind}:${JSON.stringify(view.trick)}:${view.killFailed.length}`;
      if (kind && !sent.includes(step)) {
        sent.push(step);
        submit({ ...action, note: "x".repeat(300) } as never);
      } else submit(action as never);
    }
    return false;
  });
  return { host, guests, incidents, rejected, sent };
}
