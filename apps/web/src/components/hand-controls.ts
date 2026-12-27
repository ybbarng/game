"use client";

import type { Card } from "@game/mighty-engine";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { boardMayAct, boardMayTake } from "@/lib/space-for-focused";

/** 렌더할 때마다 새로 넘기는 손패 상태. `C`는 카드 id(마이티·하트는 서양 카드, 화투는 화투 id) */
export interface HandControlsState<C extends string = Card> {
  /** 게임 화면 전체(패널을 찾고 손가락 위치를 무대 좌표로 바꾼다) */
  stage: HTMLDivElement | null;
  /** 화면에 놓인 순서대로의 손패 */
  hand: readonly C[];
  /** 낼 수 있는 카드. 카드를 낼 차례가 아니면 null */
  playable: ReadonlySet<C> | null;
  selected: C | null;
  setSelected: (card: C | null) => void;
  /** 카드 내기를 받을지(다른 고르기 창이 떠 있으면 false) */
  canPlay: boolean;
  /** 손패 위쪽 끝(무대 좌표)과 카드 높이. 위로 끌어 내는 경계를 정한다 */
  handTop: number;
  cardHeight: number;
  play: (card: C) => void;
  /** Esc: 고르던 것을 내려놓는다 */
  cancel: () => void;
}

/**
 * 손패 조작(마이티·하트·화투 공통). 이벤트 처리기는 늘 마지막 상태를 본다.
 * - 터치: 손패 위를 훑으면 손가락 아래 카드를 고르고, 위로 끌어 올려 놓으면 낸다.
 * - 키보드: ←→로 고르고 Enter로 내기, Esc로 취소. 판 가운데 패널은 숫자 키로 n번째 선택지,
 *   ↑↓·+−로 숫자, Enter로 주 단추.
 */
export function useHandControls<C extends string = Card>() {
  const state = useRef<HandControlsState<C> | null>(null);
  // 손을 떼기 전까지 카드 단추의 누르기를 대신한다.
  const gesture = useRef<{
    /** 짚은 손가락. 다른 손가락의 움직임과 떼기는 받지 않는다 */
    id: number;
    x: number;
    y: number;
    moved: boolean;
    /** 처음 움직임이 위쪽이었다(들어 올리기). 손패가 두 줄로 겹치면 아래 줄 카드를 올리는 손가락이
     * 위 줄 카드를 지나가므로, 이때는 훑어 고르기를 하지 않는다 */
    lift: boolean;
    /** 처음 짚은 카드 */
    card: C;
    /** 지금 들고 있는 카드. 화면이 다시 그려지기 전에 손을 떼도 이 카드를 낸다 */
    held: C | null;
  } | null>(null);
  /** 끌기를 다른 손가락에 넘겼거나 끄는 동안 더해진 손가락. 떼어도 카드를 누른 것이 아니다 */
  const idle = useRef(new Set<number>());
  /** 지금 떼는 손가락이 `idle`이다(떼기를 다 처리할 때까지) */
  const idleUp = useRef(false);
  const [dragArmed, setDragArmedState] = useState(false);
  const armed = useRef(false);
  const setDragArmed = (next: boolean) => {
    armed.current = next;
    setDragArmedState(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 카드 단추가 Enter를 이미 처리했으면 두 번 내지 않는다.
      if (e.defaultPrevented || !boardMayTake(e)) return;
      const s = state.current;
      if (s) handleKey<C>(e, s);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** 손가락 아래 손패 카드 */
  const cardAt = (s: HandControlsState<C>, x: number, y: number): C | null => {
    const el = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-card]");
    const card = el?.dataset.card as C | undefined;
    return card && s.hand.includes(card) ? card : null;
  };

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      const s = state.current;
      if (e.pointerType !== "touch" || !s?.canPlay || !s.playable) return;
      // 화면에 다른 손가락이 없으면(`isPrimary`) 앞의 것은 이미 뗀 것이다
      if (e.isPrimary) idle.current.clear();
      // 끄는 동안 더해진 손가락은 받지 않는다
      else if (gesture.current?.moved) {
        idle.current.add(e.pointerId);
        return;
      }
      const card = cardAt(s, e.clientX, e.clientY);
      if (!card) return;
      // 짚고만 있던 손가락은 나중에 짚은 손가락에 끌기를 넘긴다
      if (gesture.current && !e.isPrimary) idle.current.add(gesture.current.id);
      setDragArmed(false);
      gesture.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        lift: false,
        card,
        held: null,
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const g = gesture.current;
      const s = state.current;
      if (g?.id !== e.pointerId || !s) return;
      if (!g.moved) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 10) return;
        g.moved = true;
        g.lift = g.y - e.clientY > Math.abs(e.clientX - g.x);
      }
      // 고른 카드 없이 바로 끌면 처음 짚은 카드를 낸다.
      const held =
        g.held ?? s.selected ?? (s.playable?.has(g.card) ? g.card : null);
      g.held = held;
      if (held !== s.selected) s.setSelected(held);
      // 무대의 안전 영역 테두리(SAFE_STAGE)만큼 안쪽이 손패 자리의 기준이다
      const top = s.stage
        ? s.stage.getBoundingClientRect().top + s.stage.clientTop
        : 0;
      // 손패 위쪽 끝보다 카드 반 장 넘게 올라가면 낼 준비
      const up = e.clientY - top < s.handTop - s.cardHeight * 0.5;
      setDragArmed(up && held !== null);
      if (up || g.lift) return;
      // 손패 위를 훑으면 손가락 아래의 낼 수 있는 카드를 고른다.
      const under = cardAt(s, e.clientX, e.clientY);
      if (under && s.playable?.has(under) && under !== held) {
        g.held = under;
        s.setSelected(under);
      }
    },
    /** 카드 단추가 떼기를 받기 전에 본다 */
    onPointerUpCapture: (e: React.PointerEvent) => {
      idleUp.current = idle.current.delete(e.pointerId);
    },
    onPointerUp: (e: React.PointerEvent) => {
      idleUp.current = false;
      const g = gesture.current;
      const s = state.current;
      if (g?.id !== e.pointerId) return;
      gesture.current = null;
      if (!g.moved) return;
      const held = g.held ?? s?.selected ?? null;
      if (armed.current && held && s?.playable?.has(held)) s.play(held);
      setDragArmed(false);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (gesture.current?.id !== e.pointerId) return;
      gesture.current = null;
      setDragArmed(false);
    },
  };

  return {
    /** 위로 끌어 낼 준비가 됐다(고른 카드를 더 높이 들어 올려 보인다) */
    dragArmed,
    /** 훑거나 끈 것은 손을 뗄 때 따로 처리하므로 카드 단추의 누르기는 무시한다. 끌기를 넘긴 손가락을 떼는 것도 같다 */
    gestureMoved: () => idleUp.current || (gesture.current?.moved ?? false),
    handlers,
    /** 이번 렌더의 손패 상태를 넘긴다 */
    update: (next: HandControlsState<C>) => {
      state.current = next;
    },
  };
}

/** 원카드 더미는 Enter로 하는 일이 없는 단추다. 쳐서 외친 뒤 초점이 남아 있어도 Enter는 고른 카드의 것이다 */
const onPile = (e: KeyboardEvent): boolean =>
  e.target instanceof Element && e.target.closest("[data-pile]") !== null;

function handleKey<C extends string>(
  e: KeyboardEvent,
  s: HandControlsState<C>,
): void {
  if (e.key === "Escape") {
    s.cancel();
    return;
  }
  // 화살표와 +·−는 누르고 있으면 이어서 옮기고 바꾼다
  const mayAct =
    boardMayAct(e, { held: /^(?:Arrow\w+|[+=-])$/.test(e.key) }) ||
    (e.key === "Enter" && !e.repeat && onPile(e));
  const panel = s.stage?.querySelector(".panel-area, [data-key-panel]");
  // 숫자는 단추가 받는 키가 아니라, 초점이 단추에 있어도 선택지를 고른다
  const digit = /^[1-9]$/.test(e.key) && !e.repeat;
  if (panel && (mayAct || digit)) {
    const press = (selector: string, index = 0) => {
      const button = panel.querySelectorAll<HTMLButtonElement>(
        `${selector}:not([disabled])`,
      )[index];
      if (!button) return false;
      e.preventDefault();
      button.click();
      return true;
    };
    if (/^[1-9]$/.test(e.key) && press("[data-choice]", Number(e.key) - 1))
      return;
    if (
      (e.key === "ArrowUp" || e.key === "+" || e.key === "=") &&
      press('[data-step="up"]')
    )
      return;
    if ((e.key === "ArrowDown" || e.key === "-") && press('[data-step="down"]'))
      return;
    if (e.key === "Enter" && !s.selected && press("[data-primary]")) return;
  }
  if (!s.canPlay || !s.playable) return;
  const options = s.hand.filter((c) => s.playable?.has(c));
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    const i = s.selected ? options.indexOf(s.selected) : -1;
    const step = e.key === "ArrowRight" ? 1 : -1;
    const next = options[(i + step + options.length) % options.length];
    if (next) s.setSelected(next);
    // 이제 Enter는 고른 카드의 것이다. 앞서 누른 단추나 다른 카드에 남은 초점을 거둔다
    if (!mayAct) (e.target as HTMLElement).blur();
  } else if (
    e.key === "Enter" &&
    mayAct &&
    s.selected &&
    s.playable.has(s.selected)
  ) {
    e.preventDefault();
    s.play(s.selected);
  }
}
