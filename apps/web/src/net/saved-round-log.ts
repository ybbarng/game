import type { FairItem } from "./host-store";
import type { FairMessage } from "./protocol";

type RoundLog = Extract<FairMessage, { k: "log" }>;
/** 탭에 남긴 판 끝 기록. 행동 대신 게임 기록의 몇째 행동까지인지만 있다 */
type SavedRoundLog = Omit<RoundLog, "log"> & { upTo: number };

/** 칸 `from`을 같은 자리의 칸 `to`로 바꾼다. `FairLog`가 글자까지 같은 메시지를 한 번만 적으므로 칸의 차례를 지킨다 */
const swapField = (
  message: object,
  from: string,
  to: string,
  value: unknown,
): FairMessage =>
  Object.fromEntries(
    Object.entries(message).map((field) =>
      field[0] === from ? [to, value] : field,
    ),
  ) as unknown as FairMessage;

/**
 * 판 끝마다 방장이 보내는 기록(`log`)에는 첫 판부터의 행동이 모두 들어 있다. 그대로 남기면 판 수의 제곱으로 늘어 탭의 저장소가 찬다.
 * 게임 기록은 진행과 함께 이미 남기고 뒤에 덧붙기만 하므로, 그 앞부분이면 길이만 남긴다
 */
export function packRoundLog(
  item: FairItem,
  gameLog: readonly unknown[],
): FairItem {
  const { from, message } = item;
  if (message.k !== "log") return item;
  const upTo = message.log.length;
  if (JSON.stringify(message.log) !== JSON.stringify(gameLog.slice(0, upTo)))
    return item;
  return { from, message: swapField(message, "log", "upTo", upTo) };
}

/** 남긴 것을 보낸 그대로 되돌린다. 행동까지 남긴 예전 것은 그대로 둔다 */
export function unpackRoundLog(
  item: FairItem,
  gameLog: readonly unknown[],
): FairItem {
  const { from, message } = item;
  if (message.k !== "log" || !("upTo" in message)) return item;
  const { upTo } = message as unknown as SavedRoundLog;
  return {
    from,
    message: swapField(message, "upTo", "log", gameLog.slice(0, upTo)),
  };
}
