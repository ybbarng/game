"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useRef,
  useState,
} from "react";
import { mainPress } from "@/lib/pressed-here";
import { swipeResult } from "../broadcast-swipe";

/** 우주국 방송(`BroadcastToast`)의 끌기 판정. 손을 떼면 민 거리로 치울지 관측지로 갈지 정해 알린다 */
export function useSwipeAway(
  onEnd: (result: NonNullable<ReturnType<typeof swipeResult>>) => void,
) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const drop = () => {
    start.current = null;
    setDrag(null);
  };
  return {
    drag,
    handlers: {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (!mainPress(e) || (start.current && !e.isPrimary)) return;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        setDrag({ x: 0, y: 0 });
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const s = start.current;
        if (s?.id !== e.pointerId) return;
        setDrag({ x: e.clientX - s.x, y: e.clientY - s.y });
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        if (start.current?.id !== e.pointerId) return;
        drop();
        const result = drag && swipeResult(drag);
        if (result) onEnd(result);
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
        if (start.current?.id === e.pointerId) drop();
      },
    },
  };
}
