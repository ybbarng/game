import { cn } from "@/lib/cn";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";

import { ChatBox } from "./ChatBox";

/**
 * 카드 판(마이티·하트·화투 셋·원카드) 위에 뜨는 채팅 창. 위쪽 막대 아래 알림을 덮으므로 끊긴 사람을 창 안에도 보인다. 다른
 * 게임은 채팅을 판 아래나 옆에 둬 알림을 가리지 않는다
 */
export function TableChat({
  mySeat,
  top,
  tone,
}: {
  mySeat: number;
  /** 창의 위쪽 자리(px) */
  top: number;
  /** 그 게임 판의 색 */
  tone: string;
}) {
  const open = useChat((s) => s.open);
  const setOpen = useChat((s) => s.setOpen);
  const names = useFairBar((s) => s.names);
  const offline = useFairBar((s) => s.offline);
  if (!open) return null;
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
      <ChatBox
        mySeat={mySeat}
        away={offline.map((seat) => names[seat] ?? `${seat + 1}번 자리`)}
      />
    </div>
  );
}
