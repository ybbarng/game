import { type Clock, realClock } from "@game/fair-play/clock";
import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/cn";
import { mainPress } from "@/lib/pressed-here";
import { useLater } from "@/lib/use-later";

/** 창이 뜬 뒤 답을 받기까지. 창이 다 나타나는 시간(`pop-in` 0.35초)보다 길다 */
export const ANSWER_AFTER_MS = 400;

/**
 * 물음 창(고·스톱, 고르기, 흔들기·폭탄). 가운데 판부터 아래(`top`부터 `height`)만 덮는다: 답을 정하는 동안에도 상대 자리 판을
 * 눌러 먹은 패를 펼쳐 볼 수 있고(`HwatuCapturedOpen`은 이 위에 뜬다), 그 자리를 누르다가 답 단추를 누를 일이 없다.
 *
 * 손패를 두 번 눌러 내던 손가락이 막 뜬 창의 답을 누르지 않게, 창이 다 나타난 뒤에 이 창에서 시작한 누름만 답으로 받는다.
 * 그 전에는 답 단추가 포인터를 받지 않고 바탕이 대신 받는다. 움직임을 줄여 창이 바로 보일 때도 같은 시간을 둔다. 키보드와
 * 화면 읽기 도구는 막지 않는다: 창은 초점을 가져오지 않아, 단추로 옮겨 가야만 누를 수 있다
 */
export function Prompt({
  label,
  top,
  height,
  clock = realClock,
  children,
}: {
  label: string;
  top: number;
  height: number;
  /** 시험에서 시각을 정하려고 바꿔 끼운다 */
  clock?: Clock;
  children: ReactNode;
}) {
  const later = useLater(clock);
  const [ready, setReady] = useState(false);
  useEffect(() => later(ANSWER_AFTER_MS, () => setReady(true)), [later]);
  /** 마지막 누름이 답을 받을 때 이 창에서 시작했나. 손가락은 손패에서 누르고 창 위에서 떼도 클릭이 올 수 있다 */
  const pressed = useRef(false);
  const onlyPressedHere = (e: MouseEvent) => {
    // 키보드와 화면 읽기 도구로 누르면 누른 횟수가 0이다
    if (e.detail !== 0 && !pressed.current) e.stopPropagation();
    pressed.current = false;
  };
  // 눕힌 휴대폰은 자리가 낮아 창을 넓고 낮게 둔다
  const low = height < 240;
  return (
    <div
      className={cn(
        "absolute inset-x-0 z-[240] flex justify-center overflow-y-auto bg-[linear-gradient(transparent,rgb(0_0_0/0.5)_24px)]",
        low ? "p-1.5" : "p-4",
      )}
      style={{ top, height }}
      onPointerDownCapture={(e) => {
        pressed.current = ready && mainPress(e);
      }}
      onClickCapture={onlyPressedHere}
    >
      <div
        role="dialog"
        aria-label={label}
        data-low={low || undefined}
        className={cn(
          "group pop-in wrap-anywhere m-auto flex w-full flex-col items-center break-keep rounded-2xl border border-amber-300/50 bg-[#0a3622] text-center shadow-2xl",
          low ? "max-w-lg gap-1.5 p-2.5" : "max-w-xs gap-3 p-4",
          !ready && "pointer-events-none",
        )}
      >
        {children}
      </div>
    </div>
  );
}
