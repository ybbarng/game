/** 시험 도우미: 나이롱뽕 첫 판 끝 무렵, 참가자가 마지막으로 부른 「뽕」이 기록에 들어가지 않은 채 판이 끝난다 */
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import {
  type NyrongppongState,
  type NyrongppongView,
  STANDARD_RULES,
} from "@game/nyrongppong-engine";

import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import { nyrongppongRoomKit } from "@/nyrongppong/fair-table";
import { ONLINE_CALL_SECONDS, onlineRules } from "@/nyrongppong/settings";

import {
  type AnyGuest,
  type AnyHost,
  playHwatu,
  setupHwatu,
} from "./fair-room-fixture";

/**
 * 이 씨앗이면 판 끝 무렵, 참가자 차례가 다시 오지 않는 버린 패에 참가자가 뽕할 수 있다. 그때 부른 「뽕」이 사라지면
 * 참가자가 더 둘 일이 없어 판이 그대로 끝난다
 */
const LATE_PPONG = "nyrongppong-late-ppong-1";
const PLAYERS = 5;
const GUEST = 1;

/** 이 버린 패 뒤로 참가자 차례가 오기 전에 더미가 떨어지나 */
function lastCall(view: NyrongppongView): boolean {
  const from = view.call?.from ?? GUEST;
  return view.deckCount < (GUEST - from + PLAYERS) % PLAYERS;
}

/** 방장과 참가자: 짝을 쥐고 있다가 참가자만 마지막에 뽕을 부른다. 약은 내지 않는다 */
const hoarder: typeof nyrongppongBeginnerBot = {
  name: "nyrongppong-hoarder",
  decide(view, rng) {
    switch (view.decision?.kind) {
      case "call":
        return view.mySeat === GUEST && lastCall(view)
          ? { type: "call" }
          : { type: "pass" };
      case "draw":
        return { type: "draw" };
      case "discard": {
        const month = (id: string) => id.slice(0, 2);
        const single = view.hand.find(
          (c) => view.hand.filter((o) => month(o) === month(c)).length === 1,
        );
        return { type: "discard", card: single ?? (view.hand[0] as string) };
      }
      default:
        return nyrongppongBeginnerBot.decide(view, rng);
    }
  },
};

/**
 * 첫 판이 끝날 때까지(`done`이 있으면 그것이 참일 때까지) 둔다. `lose`가 참가자의 행동을 사라지게 하고 그 수를 돌려준다
 */
export async function playLatePpong(
  lose: (guest: AnyGuest, host: AnyHost) => { count(): number },
  done: (roundOver: boolean) => boolean = (roundOver) => roundOver,
) {
  const room = await setupHwatu({
    kit: nyrongppongRoomKit,
    rules: onlineRules({
      ...STANDARD_RULES,
      players: PLAYERS,
      rounds: 3,
      stopLimit: 0,
    }),
    guests: 1,
    bot: nyrongppongBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    seed: LATE_PPONG,
  });
  const { host, guests, incidents, clock } = room;
  const [guest] = guests;
  if (!guest) throw new Error("참가자가 없다");
  const lost = lose(guest, host);
  await host.start();
  const state = () => host.match?.rawState() as NyrongppongState | undefined;
  // 사라진 「뽕」 말고는 모두 답한 창이면 시계를 끝까지 보낸다
  const tick = () => {
    if (state()?.phase !== "call") return;
    if ([host, guest].some((r) => r.fair?.device.busy())) return;
    const waiting = [host.match?.current(), guest.match?.current()].some(
      (v) => (v as NyrongppongView | undefined)?.decision,
    );
    if (waiting && lost.count() === 0) return;
    clock.advance(ONLINE_CALL_SECONDS * 1000 + 1);
  };
  await playHwatu({
    host,
    guests,
    bot: hoarder,
    incidents,
    tick,
    done: () => done(state()?.phase === "roundEnd"),
  });
  return { ...room, guest, lost };
}
