"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import type { MissionStatus } from "@/tutorial/types";

import { ActionButton } from "../panels/common";
import { RichText } from "./RichText";

export interface MissionProps {
  title: string;
  objective: string;
  hint: string;
  status: MissionStatus;
  successText: string;
  failText: string;
  onNext: () => void;
  onRetry: () => void;
  /** 띠를 다른 자리로 옮겨 다시 만드는 게임(화투)이 띠 밖에 두는 상태(`useBarMission`). 없으면 띠가 갖는다 */
  strip?: MissionStripState;
}

/** 띠의 상태: 힌트를 펼쳤는지, 결과 창을 접고 판을 보는지 */
export interface MissionStripState {
  showHint: boolean;
  setShowHint: (show: boolean) => void;
  peek: boolean;
  setPeek: (peek: boolean) => void;
}

export function useMissionStrip(): MissionStripState {
  const [showHint, setShowHint] = useState(false);
  // 성공 안내를 잠시 접고 뒤에 깔린 판 결과를 볼 수 있다.
  const [peek, setPeek] = useState(false);
  return { showHint, setShowHint, peek, setPeek };
}

/** 띠 자리로 비울 높이를 알리는 CSS 변수(띠를 둔 부모에 붙는다) */
const MISSION_PAD = "--mission-pad";
const MISSION_PAD_MIN = 64;
/**
 * 띠 자리를 비우는 위 여백 클래스. 띠가 높아지면 그만큼 늘어난다(없을 때 64px).
 * 화면마다 넓은 화면용 여백(`lg:py-5` 등)이 있어도 덮이지 않게 important로 둔다(윷·숫자야구 PC에서 띠가 머리줄을 덮었다)
 */
export const MISSION_PAD_TOP = "pt-[var(--mission-pad,4rem)]!";
/** 같은 높이를 CSS 값으로(계산식에 넣을 때) */
export const MISSION_PAD_VALUE = "var(--mission-pad, 4rem)";

/** 게임 화면 위의 미션 목표 띠와 성공·실패 안내 */
export function MissionOverlay({
  mission,
  top,
  span,
  inline = false,
}: {
  mission: MissionProps;
  top: number;
  /** 가로 자리(왼쪽, 너비). 없으면 가운데에 둔다 */
  span?: { left: number; width: number };
  /** 띠를 띄우지 않고 위 막대 안에 줄지어 둔다(화투의 낮은 가로 화면). 작은 글 두 줄까지 든다 */
  inline?: boolean;
}) {
  const own = useMissionStrip();
  const { showHint, setShowHint, peek, setPeek } = mission.strip ?? own;
  const { status } = mission;
  const strip = useRef<HTMLDivElement>(null);
  // 띠를 화면 위에 띄우는 게임은 띠 자리를 비워 둔다. 목표 글이 길어 띠가 높아지면 그만큼 더 비우게
  // 부모에 `--mission-pad`(띠 아래 끝 + 8px, 적어도 64px)를 알린다. 고정 64px만 비우면 긴 글의 띠가 판을 덮었다.
  useLayoutEffect(() => {
    const el = strip.current;
    const host = el?.parentElement;
    if (!el || !host || span || inline) return;
    const set = () =>
      host.style.setProperty(
        MISSION_PAD,
        `${Math.max(MISSION_PAD_MIN, top + el.offsetHeight + 8)}px`,
      );
    set();
    const observer = new ResizeObserver(set);
    observer.observe(el);
    return () => {
      observer.disconnect();
      host.style.removeProperty(MISSION_PAD);
    };
  }, [top, span, inline]);

  return (
    <>
      <div
        ref={strip}
        data-mission-strip
        className={cn(
          // 낱말 중간에서 줄이 바뀌지 않게(미션 띠가 「내 / 가」로 끊겼다)
          "flex gap-2 whitespace-normal break-keep wrap-anywhere",
          inline
            ? "min-w-0 flex-1 items-center text-xs"
            : "absolute z-[260] items-start rounded-2xl border border-amber-300/40 bg-black/75 px-3 py-2 text-sm shadow-xl backdrop-blur",
          !inline && !span && "inset-x-0 mx-auto w-[min(92%,30rem)]",
        )}
        style={inline ? undefined : { top, ...span }}
      >
        <span className="shrink-0 rounded-md bg-amber-400 px-1.5 py-0.5 font-bold text-black text-xs">
          미션
        </span>
        <p
          className={cn(
            "min-w-0 flex-1",
            inline ? "leading-[15px]" : "leading-snug",
          )}
        >
          <RichText text={showHint ? mission.hint : mission.objective} />
        </p>
        <button
          type="button"
          onClick={() => setShowHint(!showHint)}
          className="shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-xs hover:bg-white/20"
        >
          {showHint ? "목표" : "힌트"}
        </button>
      </div>

      {status && peek && (
        <button
          type="button"
          onClick={() => setPeek(false)}
          className={cn(
            "pop-in inset-x-0 z-[400] mx-auto w-fit rounded-full bg-amber-400 px-4 py-2 font-bold text-black text-sm shadow-xl",
            inline ? "fixed" : "absolute",
          )}
          style={{ top: top + 52 }}
        >
          미션 결과로 돌아가기
        </button>
      )}

      {status && !peek && (
        <div
          className={cn(
            "inset-0 z-[400] flex items-center justify-center whitespace-normal bg-black/50 p-4 backdrop-blur-sm",
            inline ? "fixed" : "absolute",
          )}
        >
          <div
            role="dialog"
            aria-label={status === "success" ? "미션 성공" : "미션 실패"}
            className={cn(
              "pop-in flex w-full max-w-sm flex-col gap-3 break-keep rounded-3xl border p-5 shadow-2xl wrap-anywhere",
              status === "success"
                ? "border-emerald-300/60 bg-emerald-950/95"
                : "border-rose-300/60 bg-rose-950/95",
            )}
          >
            <h2 className="font-black text-2xl">
              {status === "success" ? "성공! 🎉" : "다시 해 볼까요?"}
            </h2>
            <p className="text-[15px] leading-relaxed">
              <RichText
                text={
                  status === "success" ? mission.successText : mission.failText
                }
              />
            </p>
            {status === "success" ? (
              <>
                <ActionButton
                  className="py-3 text-base"
                  onClick={mission.onNext}
                >
                  다음
                </ActionButton>
                <ActionButton variant="secondary" onClick={() => setPeek(true)}>
                  판 보기
                </ActionButton>
              </>
            ) : (
              <ActionButton
                className="py-3 text-base"
                onClick={mission.onRetry}
              >
                다시 하기
              </ActionButton>
            )}
          </div>
        </div>
      )}
    </>
  );
}
