/** 시험 도우미: 판 기록이 가는 순간 첫 참가자가 끊긴다. 그 뒤로 보낸 것은 다시 이어진 다음에 받는다 */
import type { HostRoom } from "./host-room";
import type { MemoryNetwork } from "./transport";

/** 끊겼으면 true인 함수를 돌려준다 */
export function cutsAtRoundLog({
  net,
  host,
}: {
  net: MemoryNetwork;
  host: Pick<HostRoom, "match">;
}): () => boolean {
  const { transport } = host as unknown as {
    transport: { send(message: { k?: string }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let cut = false;
  transport.send = (message, to) => {
    if (message.k === "log" && !cut) {
      cut = true;
      net.disconnect("g0");
    }
    send(message, to);
  };
  return () => cut;
}
