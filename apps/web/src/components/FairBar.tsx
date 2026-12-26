"use client";

import { useFairBar } from "@/net/fair-bar";

import { offlineText } from "./fair-texts";
import { KeepJosa } from "./KeepJosa";
import { LateKeys } from "./LateKeys";
import { LiveBox } from "./LiveBox";

/**
 * 암호화방 띠: 함께 섞는 중, 부정 감지(누가·무엇을), 끊긴 사람을 기다리는 동안 끝내기·투표.
 * 화투 셋·원카드의 온라인 대국 화면 위쪽에 놓는다(마이티·하트는 `FairNotices`)
 */
export function FairBar({
  me,
  over,
}: {
  me: number;
  /** 게임이 끝났거나 방장이 나갔다. 섞기와 끊긴 사람을 기다리지 않는다 */
  over: boolean;
}) {
  const {
    incident,
    shuffling,
    fair,
    endGame,
    endVote,
    voteEnd,
    names,
    offline,
  } = useFairBar();
  const nameOf = (seat: number) =>
    seat === me ? "내 자리" : (names[seat] ?? `${seat + 1}번 자리`);
  const waiting = over ? [] : offline.map(nameOf);
  return (
    <>
      {fair && incident && (
        <div
          role="alert"
          className="wrap-anywhere w-full max-w-3xl break-keep rounded-xl border border-rose-300/60 bg-rose-800 px-3 py-2 text-center text-sm short-landscape:col-span-2"
        >
          <div className="font-bold">
            ⚠ 부정 감지 —{" "}
            {incident.pending
              ? "누가 했는지 확인하는 중…"
              : incident.seat === null
                ? "누군지는 가릴 수 없어요."
                : nameOf(incident.seat)}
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
      )}
      <LiveBox
        partly
        // 알림이 둘이면 놓인 자리의 틈을 그대로 쓴다
        className="flex w-full max-w-3xl flex-col gap-[inherit] short-landscape:col-span-2"
      >
        {fair && !over && shuffling && shuffling !== "wait" && !incident && (
          <p
            data-fair-notice="shuffling"
            className="wrap-anywhere break-keep rounded-xl bg-black px-3 py-1.5 text-center text-sm"
          >
            🔐{" "}
            {shuffling === "redeal"
              ? "바닥에 같은 달 넉 장이 깔려 다시 섞는 중…"
              : "모두 함께 섞고 나누는 중…"}
          </p>
        )}
        {fair && !over && (
          <LateKeys
            nameOf={(seat) => names[seat] ?? `${seat + 1}번 자리`}
            className="rounded-xl bg-black px-3 py-2"
          />
        )}
        {fair && waiting.length > 0 && !incident && (
          <div
            data-fair-notice="offline"
            // 좁은 휴대폰에서는 긴 이름 여럿이 줄을 늘려 바닥 패까지 내려오지 않게 작게 쓴다
            className="wrap-anywhere flex flex-wrap items-center justify-center gap-2 break-keep rounded-xl bg-black px-3 py-2 text-center text-sm short-landscape:flex-nowrap max-[359px]:gap-1 max-[359px]:py-1.5 max-[359px]:text-xs"
          >
            <span>{offlineText(waiting)}</span>
            {endVote && voteEnd ? (
              <span className="flex shrink-0 items-center gap-1">
                {endVote.voters.includes(me) &&
                !endVote.votes.some((v) => v.seat === me) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => voteEnd(true)}
                      className="rounded-lg bg-rose-500 px-2 py-0.5 font-semibold"
                    >
                      그만하기
                    </button>
                    <button
                      type="button"
                      onClick={() => voteEnd(false)}
                      className="rounded-lg bg-white/15 px-2 py-0.5"
                    >
                      더 기다리기
                    </button>
                  </>
                ) : (
                  <span className="text-xs opacity-70">
                    {/* 글 하나로 두어야 수가 바뀔 때 숫자만 읽지 않는다 */}
                    {`투표 ${endVote.votes.filter((v) => v.end).length}/${endVote.voters.length}`}
                  </span>
                )}
              </span>
            ) : endGame ? (
              <button
                type="button"
                onClick={endGame}
                className="shrink-0 rounded-lg bg-rose-500 px-3 py-1 font-semibold"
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
