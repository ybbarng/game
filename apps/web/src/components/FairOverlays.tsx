"use client";

import type { BusyReason } from "@game/fair-play";

import { useId } from "react";

import { prefersReducedMotion } from "@/game/timing";
import type { Point, Size } from "@/layout/compute-layout";
import { cn } from "@/lib/cn";
import type { EndVoteState, IncidentState } from "@/net/fair-bar";

import { PLAYING_CARD, ShuffleLoop } from "./card-fx";
import { offlineText } from "./fair-texts";
import { KeepJosa } from "./KeepJosa";
import { LateKeys } from "./LateKeys";
import { LiveBox } from "./LiveBox";
import { NOTICE_BOX, NOTICE_BUTTON } from "./notice-size";

/** 부정 감지: 누가, 무엇을. 내 기기가 찾은 것과 방장이 알린 것을 구분한다 */
function IncidentAlert({
  incident,
  whoName,
}: {
  incident: IncidentState | null;
  whoName: (seat: number) => string;
}) {
  if (!incident) return null;
  return (
    <div
      role="alert"
      className="wrap-anywhere flex w-fit max-w-full items-center gap-3 break-keep rounded-xl border border-rose-300/60 bg-rose-800 px-4 py-2 text-sm shadow-2xl"
    >
      <Police searching={incident.pending === true} />
      <div className="min-w-0 text-center">
        <div className="font-bold">
          ⚠ 부정 감지 —{" "}
          {incident.pending
            ? "누가 했는지 확인하는 중…"
            : incident.seat === null
              ? "누군지는 가릴 수 없어요."
              : whoName(incident.seat)}
        </div>
        <div className="mt-0.5 text-xs opacity-90">
          <KeepJosa text={incident.reason} />
        </div>
        <div className="mt-1 text-[11px] opacity-75">
          <KeepJosa
            text={
              incident.own
                ? "내 기기가 직접 확인한 거예요. 이 판을 멈췄어요."
                : "판을 진행하는 방장 기기가 찾아 판을 멈췄어요(내 기기는 따로 확인하지 못했어요)."
            }
          />
        </div>
      </div>
    </div>
  );
}

/**
 * 모두 함께 섞는 동안: 가운데 덱이 갈라졌다 합쳐지기를 되풀이한다. 마이티와 하트가 함께 쓴다. 무엇을 하는지는 위 상태
 * 막대에 쓴다(`FairStatus`)
 */
export function FairShuffle({
  incident,
  shuffling,
  center,
  card,
  deckCount,
}: {
  incident: IncidentState | null;
  /** 섞는 중(나눠 주는 연출 중이면 null로 넘긴다) */
  shuffling: BusyReason | null;
  center: Point;
  card: Size;
  deckCount: number;
}) {
  if (!shuffling || incident || shuffling === "wait" || prefersReducedMotion())
    return null;
  return (
    <ShuffleLoop
      center={center}
      kind={PLAYING_CARD}
      width={card.w}
      count={shuffling === "deal" ? deckCount : 13}
    />
  );
}

/**
 * 멘탈 포커 판의 알림. 마이티와 하트가 손패를 가리지 않게 판 위쪽 알림 칸(`TableOnlineAlerts`)에 넣는다.
 * - 부정 감지(`IncidentAlert`)
 * - 카드가 오래 열리지 않는 까닭(`LateKeys`)
 * - 연결이 끊긴 사람: 컴퓨터가 대신할 수 없어 기다린다. 방장은 게임을 끝낼 수 있고,
 *   오래 기다리면 남은 사람이 투표한다(과반이 끝내기를 고르면 끝난다)
 */
export function FairNotices({
  incident,
  shuffling,
  fair,
  offlineNames,
  endGame,
  endVote,
  voteEnd,
  mySeat,
  whoName,
}: {
  incident: IncidentState | null;
  /** 섞는 중(나눠 주는 연출 중이면 null로 넘긴다) */
  shuffling: BusyReason | null;
  fair: boolean;
  offlineNames: string[];
  endGame: (() => void) | null;
  endVote: EndVoteState | null;
  voteEnd: ((end: boolean) => void) | null;
  mySeat: number;
  whoName: (seat: number) => string;
}) {
  return (
    <>
      <IncidentAlert incident={incident} whoName={whoName} />
      <LiveBox partly className="flex w-full flex-col items-center">
        {/* 상태 막대(`FairStatus`)는 섞을 때만 생기는 칸이라 여기서 알린다 */}
        {shuffling && !incident && shuffling !== "wait" && (
          <span className="sr-only">
            {shuffling === "redeal"
              ? "다시 섞는 중…"
              : "모두 함께 섞고 나누는 중…"}
          </span>
        )}
        {fair && offlineNames.length === 0 && (
          <LateKeys
            nameOf={whoName}
            className="w-fit max-w-full rounded-2xl shadow-2xl"
          />
        )}
        {fair && offlineNames.length > 0 && !incident && (
          <div
            data-fair-notice="offline"
            className={cn(
              NOTICE_BOX,
              "w-fit max-w-full rounded-2xl shadow-2xl",
            )}
          >
            <span>{offlineText(offlineNames)}</span>
            {endVote && voteEnd ? (
              <EndVote
                vote={endVote}
                mySeat={mySeat}
                onVote={voteEnd}
                host={endGame !== null}
              />
            ) : endGame ? (
              <button
                type="button"
                onClick={endGame}
                className={cn(NOTICE_BUTTON, "bg-rose-500")}
              >
                그만하기
              </button>
            ) : null}
          </div>
        )}
      </LiveBox>
    </>
  );
}

/**
 * 부정 감지 팝업의 경찰관. 머리 위 경광등이 빨강·파랑으로 번갈아 켜진다.
 * 누가 했는지 확인하는 중이면 돋보기를 들고, 찾았으면 손전등으로 이쪽을 비춘다
 */
function Police({ searching }: { searching: boolean }) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 64 64"
      className="size-14 shrink-0"
      role="img"
      aria-label={searching ? "경찰이 조사하는 중" : "경찰 출동"}
    >
      {/* 경광등 */}
      <rect x="22" y="15.5" width="20" height="4" rx="1.5" fill="#1f2937" />
      <path
        d="M24 6 a8 8 0 0 1 8 -8 v8 z"
        className="siren-red"
        fill="#ef4444"
        transform="translate(0 10)"
      />
      <path
        d="M32 6 v-8 a8 8 0 0 1 8 8 z"
        className="siren-blue"
        fill="#3b82f6"
        transform="translate(0 10)"
      />
      {/* 얼굴 */}
      <circle cx="32" cy="40" r="15" fill="#f4c7a1" />
      <circle cx="26.5" cy="40" r="1.8" fill="#1f2937" />
      <circle cx="37.5" cy="40" r="1.8" fill="#1f2937" />
      {/* 찌푸린 눈썹과 입 */}
      <path
        d="M23.5 36 l5 1.2 M40.5 36 l-5 1.2"
        stroke="#1f2937"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M28 47 q4 -2 8 0"
        stroke="#7c2d12"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      {/* 모자 */}
      <path d="M16 31 q16 -22 32 0 z" fill="#1e3a8a" />
      <rect x="14" y="29.5" width="36" height="4" rx="2" fill="#0f172a" />
      <path
        d="M32 18.5 l1.6 3.2 3.5.5 -2.5 2.5.6 3.5 -3.2 -1.7 -3.2 1.7.6 -3.5 -2.5 -2.5 3.5 -.5z"
        fill="#facc15"
      />
      {!searching && (
        <g>
          {/* 범인을 찾았다: 얼굴 오른쪽 아래에서 손전등이 이쪽(정면)을 비춘다 */}
          <defs>
            <radialGradient id={`${id}-flash`}>
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.35" stopColor="#fef9c3" stopOpacity="0.9" />
              <stop offset="1" stopColor="#fde047" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx="50"
            cy="51"
            r="13"
            fill={`url(#${id}-flash)`}
            className="flash-glow"
          />
          <path
            d="M50 51 L62 63"
            stroke="#374151"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="50" cy="51" r="5.5" fill="#9ca3af" />
          <circle cx="50" cy="51" r="4" fill="#fffbeb" />
          <path
            d="M50 42.5 v-3 M50 59.5 v3 M41.5 51 h-3 M44 45 l-2 -2 M56 45 l2 -2 M44 57 l-2 2"
            stroke="#fef08a"
            strokeWidth="1.4"
            strokeLinecap="round"
            className="flash-glow"
          />
        </g>
      )}
      {searching && (
        <g>
          {/* 돋보기 */}
          <circle
            cx="50"
            cy="50"
            r="7"
            fill="#e0f2fe"
            fillOpacity="0.35"
            stroke="#e5e7eb"
            strokeWidth="2.5"
          />
          <path
            d="M55 55 l6 6"
            stroke="#e5e7eb"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}

/** 끝내기 투표: 더 기다리기 / 끝내기. 연결된 사람의 과반이 끝내기를 고르면(방장은 혼자서도) 끝난다 */
function EndVote({
  vote,
  mySeat,
  onVote,
  host,
}: {
  vote: EndVoteState;
  mySeat: number;
  onVote: (end: boolean) => void;
  host: boolean;
}) {
  const mine = vote.votes.find((v) => v.seat === mySeat)?.end;
  const ends = vote.votes.filter(
    (v) => v.end && vote.voters.includes(v.seat),
  ).length;
  const need = Math.floor(vote.voters.length / 2) + 1;
  return (
    <span className="flex w-full flex-wrap items-center justify-center gap-[inherit] short-landscape:w-auto short-landscape:shrink-0 short-landscape:flex-nowrap">
      <span
        className="text-[12px] opacity-80 max-[359px]:text-[11px] short-landscape:max-[639px]:text-[11px]"
        data-testid="end-vote-count"
      >
        {/* 글 하나로 두어야 수가 바뀔 때 숫자만 읽지 않는다 */}
        {`끝내기 ${ends}/${need}표`}
        {host && (
          // 눕힌 휴대폰에서는 이 글까지 두면 낸 카드를 가린다
          <span className="short-landscape:max-[799px]:hidden">
            {" · 방장은 바로 끝낼 수 있어요."}
          </span>
        )}
      </span>
      <span className="flex shrink-0 gap-[inherit]">
        <button
          type="button"
          aria-pressed={mine === false}
          onClick={() => onVote(false)}
          className={cn(
            NOTICE_BUTTON,
            mine === false ? "bg-emerald-500" : "bg-white/15",
          )}
        >
          더 기다리기
        </button>
        <button
          type="button"
          aria-pressed={mine === true}
          onClick={() => onVote(true)}
          className={cn(
            NOTICE_BUTTON,
            mine === true ? "bg-rose-500 ring-2 ring-white" : "bg-rose-500/70",
          )}
        >
          그만하기
        </button>
      </span>
    </span>
  );
}

/**
 * 위 상태 막대에 쓰는 멘탈 포커 진행 상황. 섞는 동안은 지난 판 정보 대신 이것을 보인다. 화면 읽기 도구에는 섞는 것만
 * `FairNotices`가 알린다(「카드 여는 중」은 카드를 열 때마다 나와 알리지 않는다)
 */
export function FairStatus({ shuffling }: { shuffling: BusyReason }) {
  return (
    <span
      data-shuffling={shuffling}
      className="flex shrink-0 items-center gap-1.5 text-amber-200"
    >
      <span
        aria-hidden
        className="inline-block size-3 animate-spin rounded-full border-2 border-white/30 border-t-white"
      />
      {shuffling === "wait"
        ? "카드 여는 중"
        : shuffling === "redeal"
          ? "다시 섞는 중"
          : "섞는 중"}
    </span>
  );
}
