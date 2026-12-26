import { cn } from "@/lib/cn";
import { HOST_LEFT_TEXTS, type HostLeft } from "@/net/audit-text";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";

import { ChatBox } from "./ChatBox";
import { awayText, HOST_AWAY_TEXT } from "./fair-texts";

/**
 * 카드 판(마이티·하트·화투 셋·원카드) 위에 뜨는 채팅 창. 위쪽 막대 아래 알림을 덮으므로 방장이나 다른 사람이 끊긴 것을 창
 * 안에도 보인다. 다른 게임은 채팅을 판 아래나 옆에 둬 알림을 가리지 않는다
 */
export function TableChat({
  mySeat,
  top,
  tone,
  reconnecting,
  hostLeft,
}: {
  mySeat: number;
  /** 창의 위쪽 자리(px) */
  top: number;
  /** 그 게임 판의 색 */
  tone: string;
  /** 방장과 연결이 끊겨 다시 잇는 중 */
  reconnecting: boolean;
  hostLeft: HostLeft | false;
}) {
  const open = useChat((s) => s.open);
  const setOpen = useChat((s) => s.setOpen);
  const names = useFairBar((s) => s.names);
  const offline = useFairBar((s) => s.offline);
  if (!open) return null;
  /** 한 줄만 보인다. 방장이 끊기면 다른 사람 소식도 오지 않아 방장 것이 먼저다 */
  const gone = () => {
    if (hostLeft) return HOST_LEFT_TEXTS[hostLeft].playing;
    if (reconnecting) return HOST_AWAY_TEXT;
    if (offline.length === 0) return null;
    return awayText(offline.map((seat) => names[seat] ?? `${seat + 1}번 자리`));
  };
  return (
    <div
      className={cn(
        "absolute right-3 z-[380] w-[min(92%,22rem)] rounded-2xl border border-white/15 p-3 shadow-2xl backdrop-blur",
        tone,
      )}
      style={{ top }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-sm">채팅</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded bg-white/10 px-2 text-xs"
        >
          닫기
        </button>
      </div>
      <ChatBox mySeat={mySeat} gone={gone()} />
    </div>
  );
}
