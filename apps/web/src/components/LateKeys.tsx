"use client";

import { cn } from "@/lib/cn";
import {
  type IncidentState,
  lateKeysText,
  OLD_HOST_WAIT,
  PASS_UNKEPT,
  STOPPED_TEXT,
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
    stoppedElsewhere,
  } = useFairBar();
  const text = stoppedElsewhere
    ? STOPPED_TEXT
    : oldHost
      ? OLD_HOST_WAIT
      : passUnkept
        ? PASS_UNKEPT
        : lateKeysText(lateKeys, offline, nameOf);
  if (!text || incident?.halted) return null;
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

/**
 * 다시 이어진 방장의 진행이 전에 본 것과 달라 내 기기가 판을 멈췄다(`mustQuit`). 정직한 방에서도 생기는 일이라 부정 알림과
 * 다르게 보인다. 방장이면 방을 떠나지 않고 게임을 끝낸다
 */
export function StoppedAlert({
  incident,
  onExit,
  className,
}: {
  incident: IncidentState;
  /** 게임이 이미 끝났으면 null */
  onExit: (() => void) | null;
  className: string;
}) {
  const { endGame } = useFairBar();
  return (
    <div role="alert" className={cn(NOTICE_BOX, className)}>
      <div className="min-w-0">
        <div className="font-bold">⚠ 판을 멈췄어요.</div>
        <div>{incident.reason}</div>
      </div>
      {onExit && (
        <button
          type="button"
          onClick={endGame ?? onExit}
          className={cn(NOTICE_BUTTON, "bg-rose-500")}
        >
          그만하기
        </button>
      )}
    </div>
  );
}
