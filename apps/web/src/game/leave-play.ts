import { endOnlineSession } from "@/net/session";

import { useGame } from "./store";

/**
 * 판·방을 떠날 때(나가기 단추든 뒤로가기든) 하는 정리. 온라인 대국은 방보다 화면을 먼저 뗀다: 암호화방 방장이 나가며
 * 기록에 남기는 끝내기가 내 기록과 복기에 그만둔 게임으로 남지 않는다
 */
export function leaveMighty(): void {
  if (useGame.getState().network) useGame.getState().leave();
  endOnlineSession();
  useGame.setState({
    seatNames: null,
    audit: null,
    hostLeft: false,
    reconnecting: false,
    offlineSeats: [],
  });
}
