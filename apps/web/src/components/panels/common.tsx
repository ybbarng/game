"use client";

import {
  type Card,
  type Kiruda,
  RANKS,
  type Rank,
  SUITS,
  type Suit,
} from "@game/mighty-engine";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { isRedSuit, kirudaName, kirudaSymbol } from "@/game/terms";
import { playUiCue } from "@/game/ui-sound";
import { cn } from "@/lib/cn";
import { SuitMark } from "../SuitText";

import { TermQuestion } from "../TermHint";
import { RichText } from "../tutorial/RichText";

export function Panel({
  title,
  term,
  children,
}: {
  title: ReactNode;
  /** 제목 옆 "?"를 누르면 이 용어의 뜻을 보여 준다 */
  term?: string;
  children: ReactNode;
}) {
  return (
    // 판 위에 떠서 화면 틀의 줄바꿈을 이어받지 못하니 뿌리에 둔다(고정 규칙 3절)
    <div className="panel wrap-anywhere flex max-h-full min-h-0 w-full flex-col gap-3 overflow-y-auto overscroll-contain break-keep rounded-2xl border border-white/15 bg-black/70 p-4 shadow-2xl backdrop-blur">
      <h2 className="text-center font-bold text-base [@container_panel_(max-height:300px)]:leading-5">
        {typeof title === "string" ? <RichText text={title} /> : title}
        {term && <TermQuestion id={term} />}
      </h2>
      {children}
    </div>
  );
}

/**
 * 패널 맨 아래 단추 줄. 낮은 화면에서 표가 길어 패널이 굴러가도 아래에 붙어 늘 보인다. 뒤로 지나가는
 * 표 글자가 단추와 겹쳐 읽히지 않게 바탕은 불투명하고 위 여백만 흐리다. 낮은 패널은 안쪽 여백이 좁아
 * (globals.css `.panel`) 바깥으로 나가는 만큼도 줄인다. 그대로 두면 패널이 옆으로 밀린다.
 * 단추 아래에 까닭과 친구 줄(`RematchFriends`)이 붙으면 길어져 점수를 가리므로, 그동안은 아래에 붙이지 않는다
 */
export function PanelButtons({ children }: { children: ReactNode }) {
  return (
    <div className="sticky has-[[data-rematch-note]]:static -bottom-4 order-last -mx-4 -mb-4 [@container_panel_(max-height:300px)]:-bottom-2.5 [@container_panel_(max-height:300px)]:-mx-3 [@container_panel_(max-height:300px)]:-mb-2.5 flex flex-wrap justify-center gap-2 bg-gradient-to-t from-[calc(100%-1rem)] from-black to-transparent px-4 pt-4 pb-4 [@container_panel_(max-height:300px)]:from-[calc(100%-0.5rem)] [@container_panel_(max-height:300px)]:pt-2 [@container_panel_(max-height:300px)]:pb-2.5">
      {children}
    </div>
  );
}

export function ActionButton({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  return (
    <button
      type="button"
      // 패널 키보드: Enter는 첫 번째 주 단추를 누른다(GameTable).
      data-primary={variant === "primary" ? "" : undefined}
      className={cn(
        // 나란한 단추가 길면 줄어들되 가장 긴 낱말보다 좁아지지 않는다(좁은 휴대폰에서 「포 / 기」로 갈렸다)
        "action-button wrap-break-word rounded-xl px-4 py-2 font-semibold text-sm transition disabled:cursor-not-allowed disabled:opacity-40",
        variant === "primary" && "bg-amber-400 text-black hover:bg-amber-300",
        variant === "secondary" && "bg-white/15 hover:bg-white/25",
        variant === "danger" && "bg-red-500/80 hover:bg-red-500",
        className,
      )}
      {...props}
    />
  );
}

/** 고르기 단추: 원작처럼 "삑" 하고 고른다 */
function picked<T>(onChange: (value: T) => void, value: T): void {
  playUiCue("beep");
  onChange(value);
}

export function KirudaPicker({
  value,
  onChange,
  enabled,
}: {
  value: Kiruda;
  onChange: (kiruda: Kiruda) => void;
  enabled: (kiruda: Kiruda) => boolean;
}) {
  const options: Kiruda[] = [...SUITS, "NT"];
  return (
    <div className="flex justify-center gap-1.5">
      {options.map((k) => (
        <button
          key={k}
          type="button"
          data-choice
          title={kirudaName(k)}
          aria-pressed={value === k}
          disabled={!enabled(k)}
          onClick={() => picked(onChange, k)}
          className={cn(
            "h-10 min-w-10 rounded-lg border px-2 font-bold text-lg transition disabled:opacity-25",
            value === k
              ? "border-amber-300 bg-white text-black"
              : "border-white/20 bg-white/10",
            value === k && isRedSuit(k) && "text-red-600",
            k === "NT" && "text-sm",
          )}
        >
          {k === "NT" ? kirudaSymbol(k) : <SuitMark suit={k} />}
        </button>
      ))}
    </div>
  );
}

export function ScoreStepper({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (n: number) => void;
}) {
  const index = options.indexOf(value);
  return (
    <div className="flex items-center justify-center gap-3">
      <button
        type="button"
        aria-label="낮추기"
        data-step="down"
        disabled={index <= 0}
        onClick={() => picked(onChange, options[index - 1] as number)}
        className="h-10 w-10 rounded-full bg-white/15 text-xl disabled:opacity-25"
      >
        −
      </button>
      <span className="panel-number w-12 text-center font-bold text-3xl tabular-nums">
        {value}
      </span>
      <button
        type="button"
        aria-label="올리기"
        data-step="up"
        disabled={index < 0 || index >= options.length - 1}
        onClick={() => picked(onChange, options[index + 1] as number)}
        className="h-10 w-10 rounded-full bg-white/15 text-xl disabled:opacity-25"
      >
        +
      </button>
    </div>
  );
}

/** 무늬 줄 + 숫자 줄로 카드 한 장 고르기 */
export function CardPicker({
  value,
  onChange,
  available,
  allowJoker,
}: {
  value: Card | null;
  onChange: (card: Card) => void;
  available: (card: Card) => boolean;
  allowJoker: boolean;
}) {
  const suit: Suit | null = value && value !== "JK" ? (value[0] as Suit) : null;
  // 아직 아무것도 안 골랐으면 ♠를 고른 것으로 보여 준다(숫자 단추가 ♠ 기준으로 동작한다).
  const currentSuit = suit ?? "S";
  const shownSuit = value === "JK" ? null : currentSuit;
  return (
    <div className="card-picker flex flex-col gap-1.5">
      <div className="flex justify-center gap-1">
        {SUITS.map((s) => (
          <button
            key={s}
            type="button"
            // 처음의 ♠는 아직 고른 것이 아니다. 무늬를 누르면 바로 그 무늬의 카드가 골라진다
            aria-pressed={suit === s}
            onClick={() => {
              const rank =
                value && value !== "JK" ? (value.slice(1) as Rank) : "A";
              picked(onChange, `${s}${rank}`);
            }}
            className={cn(
              "h-8 w-9 rounded-md border text-base",
              shownSuit === s
                ? "border-amber-300 bg-white"
                : "border-white/20 bg-white/10",
              shownSuit === s && (isRedSuit(s) ? "text-red-600" : "text-black"),
            )}
          >
            <SuitMark suit={s} />
          </button>
        ))}
        {allowJoker && (
          <button
            type="button"
            aria-pressed={value === "JK"}
            disabled={!available("JK")}
            onClick={() => picked(onChange, "JK")}
            className={cn(
              "h-8 rounded-md border px-2 text-xs disabled:opacity-25",
              value === "JK"
                ? "border-amber-300 bg-white text-black"
                : "border-white/20 bg-white/10",
            )}
          >
            조커
          </button>
        )}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: 입력 칸 묶음(fieldset)이 아니라 단추 묶음이다 */}
      <div
        role="group"
        aria-label={`${kirudaName(currentSuit)} 카드`}
        className="flex flex-wrap justify-center gap-1"
      >
        {[...RANKS].reverse().map((rank) => {
          const card: Card = `${currentSuit}${rank}`;
          return (
            <button
              key={rank}
              type="button"
              aria-pressed={value === card}
              disabled={!available(card)}
              onClick={() => picked(onChange, card)}
              className={cn(
                "h-8 min-w-8 rounded-md border px-1 text-sm disabled:opacity-25",
                value === card
                  ? "border-amber-300 bg-white text-black"
                  : "border-white/20 bg-white/10",
              )}
            >
              {rank}
            </button>
          );
        })}
      </div>
    </div>
  );
}
