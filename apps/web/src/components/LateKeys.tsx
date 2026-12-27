"use client";

import { cn } from "@/lib/cn";
import {
  type IncidentState,
  lateKeysText,
  mustQuit,
  OLD_HOST_WAIT,
  PASS_UNKEPT,
  stoppedText,
  useFairBar,
} from "@/net/fair-bar";

import { NOTICE_BOX, NOTICE_BUTTON } from "./notice-size";

/**
 * 암호화방: 판을 멈춘 다른 참가자 기기, 카드 열쇠가 오래 오지 않는 사람, 예전 화면인 방장, 넘길 카드를 건네지 못하는 나를
 * 알린다. 방장은 게임을 끝낼 수 있다. `LiveBox` 안에 둔다
 */
export function LateKeys({
  nameOf,
  className,
}: {
  nameOf: (seat: number) => string;
  className: string;
}) {
  const {
    lateKeys,
    offline,
    incident,
    endGame,
    oldHost,
    passUnkept,
    stoppedSeats,
  } = useFairBar();
  const text =
    stoppedText(stoppedSeats, nameOf) ??
    (oldHost
      ? OLD_HOST_WAIT
      : passUnkept
        ? PASS_UNKEPT
        : lateKeysText(lateKeys, offline, nameOf));
  if (!text || incident) return null;
  return (
    <div data-fair-notice="late" className={cn(NOTICE_BOX, className)}>
      <span>{text}</span>
      {endGame && (
        <button
          type="button"
          onClick={endGame}
          className={cn(NOTICE_BUTTON, "bg-rose-500")}
        >
          그만하기
        </button>
      )}
    </div>
  );
}

/** 부정 알림 안: 이 기기가 멈춰 더 할 수 있는 것이 없으면 그만두는 단추 */
export function QuitStopped({
  incident,
  onExit,
}: {
  incident: IncidentState;
  /** 게임이 이미 끝났으면 null */
  onExit: (() => void) | null;
}) {
  if (!onExit || !mustQuit(incident)) return null;
  return (
    <button
      type="button"
      onClick={onExit}
      className={cn(NOTICE_BUTTON, "mt-1 bg-rose-500 text-sm")}
    >
      그만하기
    </button>
  );
}
