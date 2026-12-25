"use client";

import { SUITS, type Suit } from "@game/onecard-engine";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/cn";

import { isRedSuit, SUIT_NAMES, SUIT_SYMBOLS } from "../cards";

/**
 * 7을 내며 바꿀 무늬 고르기. 뜨면 첫 무늬로 초점을 옮기고, 고르지 않고 닫으면 있던 곳으로 돌려준다.
 * 숫자 키로도 고른다(`data-key-panel`, hand-controls)
 */
export function SuitPicker({
  onPick,
  onCancel,
}: {
  onPick: (suit: Suit) => void;
  onCancel: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    first.current?.focus({ preventScroll: true });
    return () => {
      if (
        before instanceof HTMLElement &&
        before.isConnected &&
        document.activeElement === document.body
      )
        before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <fieldset
      data-key-panel
      // 7을 낸 Enter를 누른 채 있어도 초점이 옮겨 온 첫 무늬를 고르지 않는다
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.repeat) e.preventDefault();
      }}
      className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-2xl border border-white/15 bg-black/70 p-2 shadow-2xl backdrop-blur"
    >
      <legend className="sr-only">바꿀 무늬</legend>
      <p className="text-sm">7을 내요. 바꿀 무늬를 고르세요.</p>
      <div className="flex gap-1.5">
        {SUITS.map((suit, i) => (
          <button
            key={suit}
            ref={i === 0 ? first : undefined}
            type="button"
            data-choice
            data-pick-suit={suit}
            onClick={() => onPick(suit)}
            className={cn(
              "rounded-xl bg-white px-3 py-2 font-black text-xl focus-visible:outline-3 focus-visible:outline-amber-300 focus-visible:outline-offset-2",
              isRedSuit(suit) ? "text-red-600" : "text-slate-900",
            )}
            aria-label={SUIT_NAMES[suit]}
          >
            {SUIT_SYMBOLS[suit]}
          </button>
        ))}
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl bg-white/10 px-3 py-2 text-sm"
        >
          취소
        </button>
      </div>
    </fieldset>
  );
}
