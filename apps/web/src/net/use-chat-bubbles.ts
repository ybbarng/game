import { useRecent } from "@/lib/use-recent";

import { useChat } from "./chat";

/** 채팅 말풍선이 떠 있는 시간 */
const CHAT_BUBBLE_MS = 4000;

/** 자리마다 4초 안에 한 마지막 말(없으면 null) */
export function useChatBubbles(): (seat: number) => string | null {
  const recent = useRecent(
    useChat((s) => s.messages),
    CHAT_BUBBLE_MS,
  );
  return (seat) => recent.findLast((m) => m.seat === seat)?.text ?? null;
}
