"use client";

import type React from "react";

import { LiveBox } from "@/components/LiveBox";
import { cn } from "@/lib/cn";

import { ballColor, type SkyStar, starOf } from "../sky";

/** 번호 공 하나(스스로 빛나는 별처럼, 숫자). 색은 그 별의 빛깔, 모양은 globals.css .sd-ball */
export function LottoBall({
  n,
  size = "md",
  dim = false,
  ring = false,
  className,
}: {
  n: number;
  size?: "sm" | "md" | "lg";
  dim?: boolean;
  /** 맞힌 번호 강조(고리 대신 더 밝고 크게 빛난다) */
  ring?: boolean;
  className?: string;
}) {
  return (
    <span
      data-ball={n}
      className={cn(
        "sd-ball inline-grid shrink-0 place-items-center rounded-full font-bold text-neutral-900 tabular-nums",
        size === "sm" && "size-7 text-xs",
        size === "md" && "size-9 text-sm",
        size === "lg" && "size-12 text-lg",
        dim && "opacity-35",
        ring && "sd-ball-hit",
        className,
      )}
      style={
        {
          "--ball": ballColor(n),
          // 공마다 반짝임 박자와 표면 얼룩 자리를 어긋나게(같은 무늬로 함께 움직이지 않게)
          "--twinkle-delay": `-${((n * 0.73) % 2.7).toFixed(2)}s`,
          "--boil-delay": `-${((n * 7.3) % 44).toFixed(1)}s`,
        } as React.CSSProperties
      }
    >
      {n}
    </span>
  );
}

/** 별 한 줄 정보: "7 베텔게우스 · 오리온자리"와 한 줄 문구 */
export function StarLine({
  star,
  compact = false,
}: {
  star: SkyStar;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <LottoBall n={star.n} size={compact ? "sm" : "md"} />
      <div className="flex min-w-0 flex-col">
        <span
          className={cn("font-semibold", compact ? "text-sm" : "text-base")}
        >
          {star.ko}{" "}
          <span className="font-normal text-white/55 text-xs">{star.con}</span>
        </span>
        <span
          className={cn(
            "break-keep text-white/70",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {star.fact}
        </span>
      </div>
    </div>
  );
}

/**
 * 누른 별의 정보 칸. 응모 화면은 하늘 아래 자리를 늘 비워 두고, 다른 하늘(영수증·추첨)은 `className`으로
 * 하늘 위에 띄운다(SkyBoard `info`). 고르기 전에도 그려 둔다(알리는 상자가 먼저 있어야 첫 별부터 읽힌다). 다른 별을
 * 고르면 바뀐 글만 읽어, 링크와 닫기 단추를 별마다 되풀이하지 않는다
 */
export function StarInfo({ n, ...box }: { n: number | null } & StarBoxProps) {
  return (
    <LiveBox partly>
      {n !== null ? (
        <StarBox n={n} {...box} />
      ) : box.onClose ? null : (
        <div className="min-h-20 rounded-xl border border-white/10 bg-white/5" />
      )}
    </LiveBox>
  );
}

type StarBoxProps = {
  className?: string | undefined;
  /** 좁은 하늘(영수증): 공·글씨를 한 단계 작게, 여백을 줄여 줄 수를 줄인다(2026-11-01 사용자) */
  compact?: boolean;
  /** 하늘 위에 띄운 칸: 오른쪽 위에 ✕ 닫기 단추(칸이 누르기를 아래로 넘겨도 단추는 받는다) */
  onClose?: (() => void) | undefined;
};

function StarBox({
  n,
  className,
  onClose,
  compact = false,
}: { n: number } & StarBoxProps) {
  return (
    <div
      data-star-info={n}
      className={cn(
        "rounded-xl border border-white/10 bg-white/5",
        compact ? "px-3 py-2" : "min-h-20 px-4 py-3",
        onClose && (compact ? "pr-9" : "pr-10"),
        className,
      )}
    >
      <StarLine star={starOf(n)} compact={compact} />
      {/* 별 이야기의 그 별 자리로(2026-11-02 사용자). 칸이 누르기를 아래로 넘겨도 링크는 받는다 */}
      <a
        href={`/stardraw/stars#star-${n}`}
        data-star-more={n}
        className={cn(
          "pointer-events-auto mt-1 block text-right text-amber-100/75 underline-offset-2 hover:text-amber-100 hover:underline",
          compact ? "text-[11px]" : "text-xs",
        )}
      >
        별 이야기에서 더 보기
      </a>
      {onClose && (
        <button
          type="button"
          aria-label="설명 닫기"
          onClick={onClose}
          className="group pointer-events-auto absolute top-0.5 right-0.5 flex size-9 items-center justify-center text-white/45 hover:text-white"
        >
          {/* 누르는 범위(36px)는 손가락에 맞게 두고, 보이는 것은 작게(2026-11-01 사용자: 닫기 단추가 과하게 커 보임) */}
          <span
            aria-hidden="true"
            className={cn(
              "flex items-center justify-center rounded-full leading-none [@media(hover:hover)]:group-hover:bg-white/10",
              compact ? "size-5 text-[11px]" : "size-6 text-xs",
            )}
          >
            ✕
          </span>
        </button>
      )}
    </div>
  );
}

export const RANK_LABEL: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "1등",
  2: "2등",
  3: "3등",
  4: "4등",
  5: "5등",
};

/** 응모권 id를 사람이 읽기 좋게(앞 12글자를 넷씩) */
export function shortId(hex: string): string {
  return hex.slice(0, 12).replace(/(.{4})(?=.)/g, "$1 ");
}

const TIME = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function formatTime(seconds: number): string {
  return TIME.format(new Date(seconds * 1000));
}

/** 남은 시간 "42:13", 한 시간 넘으면 "1:02:03" */
export function formatLeft(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** 회차 시각 안내. 마감은 늘 추첨 5분 전(docs/36 3절) */
export function scheduleLine(length: number): string {
  if (length === 3600) return "매시 정각 관측 · 55분 마감";
  const every =
    length % 3600 === 0 ? `${length / 3600}시간` : `${length / 60}분`;
  return `${every}마다 관측 · 관측 5분 전 마감`;
}

/** 머리 한 줄: 우주국의 목적(docs/41). 「로또 1등과 …」는 들어오자마자 정체가 드러나 바꿨다(2026-11-03 사용자) */
export const TAGLINE = "다음에 빛날 별을 가장 잘 예측하는 우주인을 찾습니다.";

/** 제목과 소개 문구(첫 화면·응모 화면이 같은 머리말을 쓴다) */
export function StardrawTitle() {
  return (
    <div className="sd-title flex flex-col gap-1 text-center">
      <h1 className="font-black text-3xl tracking-tight">하늘의 별 따기</h1>
      <p className="break-keep text-sm text-white/65">{TAGLINE}</p>
    </div>
  );
}

/**
 * 추첨을 아직 열어 보지 않은 내 회차의 결과 자리(spoiler.ts). 숫자 대신 이 단추 하나만 둔다.
 * `onDraw`가 없으면 단추 모양만 그린다(바깥이 이미 누를 수 있는 단추일 때)
 */
export function DrawFirst({
  round,
  onDraw,
  className,
}: {
  round: number;
  onDraw?: (() => void) | undefined;
  className?: string;
}) {
  const look = cn(
    "inline-flex items-center justify-center rounded-lg border border-amber-200/50 bg-amber-200/10 px-3 py-1.5 font-semibold text-amber-100 text-sm",
    onDraw && "hover:bg-amber-200/20",
    className,
  );
  return onDraw ? (
    <button
      type="button"
      onClick={onDraw}
      data-draw-first={round}
      className={look}
    >
      관측 보기
    </button>
  ) : (
    <span data-draw-first={round} className={look}>
      관측 보기
    </span>
  );
}
