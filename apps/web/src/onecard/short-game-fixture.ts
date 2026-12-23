import {
  type Action,
  type OnecardState,
  type OnecardView,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";

import { type AnyGuest, type AnyHost, until } from "@/hwatu/fair-room-fixture";

import { onecardFair } from "./fair";
import { onecardFairTableOf } from "./fair-table";
import { type OnecardKit, onecardKit } from "./kit";

/** 특수 카드 없는 짧은 덱(fair-room.test.ts와 같다): 손패 5·5, 펼칠 카드 1, 더미 3이라 판이 금방 끝난다 */
const SHORT = [
  "H3",
  "H4",
  "H5",
  "H6",
  "H8",
  "H9",
  "H10",
  "D3",
  "D4",
  "D5",
  "D6",
  "D8",
  "D9",
  "D10",
] as const;
export const shortKit: OnecardKit = {
  ...onecardKit,
  fairTable: onecardFairTableOf({ ...onecardFair, deckCards: SHORT }),
};
export const SHORT_RULES = {
  ...STANDARD_ONECARD_RULES,
  players: 2,
  handSize: 5 as const,
  endOnFirst: true,
};

/**
 * 판을 끝까지 둔다(fair-room.test.ts의 진행과 같다). 방장은 다시 섞기가 한 번 일어날 때까지 먹고, 그 뒤로는
 * 참가자가 이어 낼 수 있게 되는 카드를 낸다. 참가자는 낼 수 있으면 늘 낸다. 그래서 판이 반드시 끝난다.
 * `beforeStep`은 걸음마다 두기 전에 기다린다. `stopped`가 참이 되면 그만 둔다(방장이 새로고침해 이 대국이 멈췄다)
 */
export async function playToEnd(
  host: AnyHost,
  guest: AnyGuest,
  incidents: unknown[],
  beforeStep?: (state: OnecardState) => Promise<void>,
  stopped: () => boolean = () => false,
): Promise<void> {
  const match = host.match;
  if (!match) throw new Error("시작하지 않았다");
  const raw = () => match.rawState() as OnecardState;
  const guestView = () => guest.match?.current() as OnecardView | undefined;
  let rejections = 0;
  host.onOwnError(() => rejections++);
  guest.on("rejected", () => rejections++);
  while (raw().phase !== "over" && incidents.length === 0 && !stopped()) {
    await beforeStep?.(raw());
    const state = raw();
    const version = state.version;
    const hv = match.current() as OnecardView;
    const gv = guestView();
    const rejected = rejections;
    let acted = false;
    if (hv.decision === "turn")
      acted = match.submit(hostMove(hv, gv, state)).ok;
    else if (gv?.decision === "turn")
      acted = guest.match?.submit(firstMove(gv)).ok ?? false;
    const stamp = JSON.stringify([match.current(), guestView()]);
    await until(
      () =>
        stopped() ||
        incidents.length > 0 ||
        rejections !== rejected ||
        (raw().version !== version &&
          (raw().phase === "over" || guestView()?.version === raw().version)) ||
        (!acted && JSON.stringify([match.current(), guestView()]) !== stamp),
      "다음 걸음",
    );
  }
}

const firstMove = (view: OnecardView): Action =>
  view.moves.find((a) => a.type === "play") ?? { type: "draw" };

function hostMove(
  hv: OnecardView,
  gv: OnecardView | undefined,
  state: OnecardState,
): Action {
  const draw: Action = { type: "draw" };
  if ((state.reshuffles ?? 0) === 0 && (hv.deckCount > 0 || hv.pile.length > 1))
    return draw;
  const follows = (card: string) =>
    (gv?.hand ?? []).some(
      (c) => c[0] === card[0] || c.slice(1) === card.slice(1),
    );
  return (
    hv.moves.find((a) => a.type === "play" && follows(a.card)) ??
    hv.moves.find((a) => a.type === "play") ??
    draw
  );
}
