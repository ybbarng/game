import { endHeartsSession } from "./session";
import { useHearts } from "./store";

/** 판·방을 떠날 때(나가기 단추든 뒤로가기든) 하는 정리. 온라인 대국은 방보다 화면을 먼저 뗀다(까닭은 `leaveMighty`) */
export function leaveHearts(): void {
  if (useHearts.getState().network) useHearts.getState().leave();
  endHeartsSession();
  useHearts.setState({
    seatNames: null,
    audit: null,
    hostLeft: false,
    reconnecting: false,
    offlineSeats: [],
  });
}
