"use client";

import { useEffect, useRef, useState } from "react";

import { QUICK_CHATS, useChat } from "@/net/chat";
import { CHAT_MAX_LENGTH } from "@/net/protocol";

import { awayText } from "./fair-texts";

/** 채팅 기록과 입력. 대기실에 그대로 두거나 게임 화면에서 띄워 쓴다 */
export function ChatBox({
  mySeat,
  emptyText = "아직 아무 말도 없어요.",
  away = [],
}: {
  mySeat: number | null;
  /** 말이 없을 때 글(게임마다 말투가 달라 바꿀 수 있다. 큐브는 해요체) */
  emptyText?: string;
  /** 연결이 끊긴 사람 이름. 알림을 덮는 채팅 창(`TableChat`)에서만 준다 */
  away?: readonly string[];
}) {
  const messages = useChat((s) => s.messages);
  const send = useChat((s) => s.send);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const gone = away.length > 0 ? awayText(away) : null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: 새 말이 오거나 끊긴 사람 줄로 칸이 줄면 맨 아래로 내린다
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, gone]);

  const say = (value: string) => {
    if (!send || !value.trim()) return;
    send(value);
    setText("");
  };

  return (
    <div className="wrap-anywhere flex flex-col gap-2 break-keep">
      <div className="flex h-32 flex-col rounded-xl bg-black/30 text-sm">
        {gone && (
          // 이름이 여럿이어도 대화를 읽을 자리를 남긴다. 칸 높이는 그대로라 아래 입력 칸도 움직이지 않는다
          <p
            data-chat-away
            className="max-h-12 shrink-0 overflow-y-auto border-white/15 border-b px-2 py-1 text-rose-200 text-xs"
          >
            {gone}
          </p>
        )}
        <div
          ref={listRef}
          data-chat-list
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2"
        >
          {messages.length === 0 ? (
            <p className="m-auto text-white/75 text-xs">{emptyText}</p>
          ) : (
            messages.map((m) =>
              m.seat < 0 ? (
                <p key={m.id} className="text-xs leading-snug opacity-70">
                  [{m.name}] {m.text}
                </p>
              ) : (
                <p key={m.id} className="leading-snug">
                  <b
                    className={
                      m.seat === mySeat ? "text-amber-200" : "text-sky-200"
                    }
                  >
                    {m.name}
                  </b>{" "}
                  {m.text}
                </p>
              ),
            )
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {QUICK_CHATS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={!send}
            onClick={() => say(q)}
            className="rounded-full bg-white/10 px-2 py-0.5 text-xs hover:bg-white/20 disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          say(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          placeholder="한마디"
          aria-label="채팅 입력"
          enterKeyHint="send"
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-base sm:text-sm"
        />
        <button
          type="submit"
          disabled={!send || !text.trim()}
          className="rounded-lg bg-amber-400 px-3 font-semibold text-black text-sm disabled:opacity-40"
        >
          보내기
        </button>
      </form>
    </div>
  );
}
