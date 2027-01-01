/** 시험 도우미: 돌아온 방장의 화면이 발표보다 늦게 닿는 원카드 방 */
import { cryptoIdle } from "@/net/crypto-idle-fixture";

import { gathered, type OnecardRoom } from "./brink-fixture";

/** 다음에 돌아올 방장이 보내는 화면을 붙잡는다. 돌려준 함수를 부르면 차례대로 닿는다 */
export function holdsScreens({ net }: OnecardRoom) {
  const join = net.join.bind(net);
  const held: (() => void)[] = [];
  let holding = true;
  net.join = (id) => {
    net.join = join;
    const transport = join(id);
    const send = transport.send.bind(transport);
    transport.send = (message, to) => {
      if (holding && (message as { t?: string }).t === "snapshot")
        held.push(() => send(message, to));
      else send(message, to);
    };
    return transport;
  };
  return () => {
    holding = false;
    for (const pass of held.splice(0)) pass();
  };
}

/** 참가자가 끊긴 사이 `meanwhile`을 하고, 같은 방장과 다시 이어진다. 끊기기 전에 붙잡힌 화면은 닿지 않는다 */
export async function cutsWhile(
  { net }: OnecardRoom,
  arrive: () => void,
  meanwhile: () => Promise<void>,
) {
  net.disconnect("g0");
  await cryptoIdle();
  await meanwhile();
  arrive();
  await cryptoIdle();
  net.reconnect("g0");
}

/** 방장이 지금 판에 외치고, 참가자가 맞춰 본 발표의 판 번호를 모두 낸다 */
export async function hostShouts(room: OnecardRoom) {
  const heard: number[] = [];
  room.guest.claims?.onResolved((r) => heard.push(r.at));
  room.clock.advance(300);
  room.host.claims?.claim({}, { rtMs: 300 });
  await gathered(room);
  return heard;
}
