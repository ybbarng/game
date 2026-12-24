"use client";

import type { Suit } from "@game/mighty-engine";
import { Fragment } from "react";

import { useSettings } from "@/game/settings";
import {
  SUIT_GLYPH,
  type SuitStyle,
  splitSuits,
  suitText,
} from "@/game/suit-style";
import { glueParts, suitRanges } from "@/lib/bracket-josa";

import { HOLLOW_CLUB, SUIT_PATHS } from "./card-art/suits";
import { glueGroups } from "./KeepJosa";

/** ◆·♣를 테두리로 그리는가(그림 방식) */
const HOLLOW: Record<Suit, boolean> = { S: false, H: false, D: true, C: true };

/**
 * 글자 크기에 맞춘 무늬 그림. 색은 둘레 글자색을 따른다.
 * 그림은 읽지 않고 옆에 안 보이는 기호 글자를 둔다. 그래야 "♠3"처럼 띄어 쓰지 않은 이름으로 읽히고, 복사해도 기호가 남는다
 */
export function SuitIcon({
  suit,
  hollow = false,
  className,
}: {
  suit: Suit;
  hollow?: boolean;
  className?: string;
}) {
  return (
    <>
      <svg
        viewBox="-8 -8 116 116"
        aria-hidden="true"
        className={className}
        style={{
          display: "inline-block",
          width: "0.92em",
          height: "0.92em",
          verticalAlign: "-0.12em",
        }}
      >
        {hollow ? (
          <>
            <path
              d={suit === "C" ? HOLLOW_CLUB.lobes : SUIT_PATHS[suit]}
              fill="none"
              stroke="currentColor"
              strokeWidth={11}
              strokeLinejoin="round"
            />
            {suit === "C" && <path d={HOLLOW_CLUB.stem} fill="currentColor" />}
          </>
        ) : (
          <path d={SUIT_PATHS[suit]} fill="currentColor" />
        )}
      </svg>
      {/* 줄 높이를 물려받으면 안 보이는 글자가 줄을 키운다(카드 칩이 「조커」 칩보다 커진다) */}
      <span style={{ fontSize: 0, lineHeight: 0 }}>{SUIT_GLYPH[suit]}</span>
    </>
  );
}

/** 설정한 무늬 표기 방식 */
export function useSuitStyle(): SuitStyle {
  return useSettings((s) => s.suitStyle);
}

/**
 * 무늬 기호(♠◆♥♣)가 든 문구를 설정한 방식으로 그린다.
 * 그림 방식이면 기호를 그림으로, 글자 방식이면 이름·첫 글자·기호 글자로 바꾼다.
 * 무늬와 뒤에 붙은 끗수·조사는 줄바꿈 없는 묶음으로 감싼다(「◆ / A예요」, `suitRanges`)
 */
export function SuitText({
  text,
  style: forced,
}: {
  text: string;
  /** 설정과 상관없이 이 방식으로(미리보기) */
  style?: SuitStyle;
}) {
  const setting = useSuitStyle();
  const style = forced ?? setting;
  return (
    <>
      {glueGroups(
        glueParts(text, suitRanges(text)).map((part) => ({
          glue: part.glue,
          node: <SuitPart text={part.text} style={style} />,
        })),
      )}
    </>
  );
}

function SuitPart({ text, style }: { text: string; style: SuitStyle }) {
  if (style !== "outline" && style !== "filled")
    return <>{suitText(text, style)}</>;
  return (
    <>
      {splitSuits(text).map((piece, i) =>
        typeof piece === "string" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: 문구 조각은 순서가 곧 정체다
          <Fragment key={i}>{piece}</Fragment>
        ) : (
          <SuitIcon
            // biome-ignore lint/suspicious/noArrayIndexKey: 문구 조각은 순서가 곧 정체다
            key={i}
            suit={piece.suit}
            hollow={style === "outline" && HOLLOW[piece.suit]}
          />
        ),
      )}
    </>
  );
}

/** 폭이 정해진 좁은 칸의 문구. 이름 방식은 첫 글자로 줄인다(「스페이드 10」 → 「스10」) */
export function ShortSuitText({
  text,
  style,
}: {
  text: string;
  style?: SuitStyle;
}) {
  const setting = useSuitStyle();
  const chosen = style ?? setting;
  return (
    <SuitText text={text} style={chosen === "name" ? "initial" : chosen} />
  );
}

/** 무늬 하나만 그린다(기루다 고르기 단추처럼) */
export function SuitMark({ suit, style }: { suit: Suit; style?: SuitStyle }) {
  return (
    <ShortSuitText text={SUIT_GLYPH[suit]} {...(style ? { style } : {})} />
  );
}
