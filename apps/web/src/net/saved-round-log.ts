import type { FairItem } from "./host-store";
import type { FairMessage, HostMessage } from "./protocol";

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

/** 두 기록은 거의 언제나 같은 행동 객체를 나눠 가진다. 판이 많아도 빠르게 다른 것만 글자로 견준다 */
const startsWith = (
  gameLog: readonly unknown[],
  log: readonly unknown[],
): boolean =>
  log.every(
    (action, i) =>
      action === gameLog[i] ||
      JSON.stringify(action) === JSON.stringify(gameLog[i]),
  );

/**
 * 판 끝마다 방장이 보내는 기록(`log`)에는 첫 판부터의 행동이 모두 들어 있다. 그대로 남기면 판 수의 제곱으로 늘어 탭의 저장소가 찬다.
 * 게임 기록은 진행과 함께 이미 남기고 뒤에 덧붙기만 하므로, 그 앞부분이면 길이만 남긴다
 */
export function packRoundLog(
  item: FairItem,
  gameLog: readonly unknown[],
): FairItem {
  const { from, message } = item;
  if (message.k !== "log" || !startsWith(gameLog, message.log)) return item;
  const upTo = message.log.length;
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

type Swap = typeof packRoundLog;

/** 앞 게임의 끝(`HostSaved.endings`)에 든 판 끝 기록을 바꾼다. 진행은 이미 지웠지만 함께 보낼 `audit`에 게임 기록이 있다 */
function swapInEnding(messages: readonly unknown[], swap: Swap): unknown[] {
  const all = messages as readonly HostMessage[];
  const log = all.find((message) => message.t === "audit")?.log;
  if (!log) return [...messages];
  return all.map((message) =>
    message.t === "fpRelay"
      ? { ...message, items: message.items.map((item) => swap(item, log)) }
      : message,
  );
}

export const packEndingLogs = (messages: readonly unknown[]): unknown[] =>
  swapInEnding(messages, packRoundLog);

export const unpackEndingLogs = (messages: readonly unknown[]): unknown[] =>
  swapInEnding(messages, unpackRoundLog);
