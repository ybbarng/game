"use client";

import type { CSSProperties } from "react";
import { leaveQuietly } from "@/game/screen-history";
import { cn } from "@/lib/cn";
import { useFairBar } from "@/net/fair-bar";
import { useLateNotice } from "@/net/late-notice";

import { KeepJosa } from "./KeepJosa";
import { LateNotice } from "./LateNotice";

/**
 * 게임 끝 검증 결과 띠(모든 게임이 같은 글). 실패하면 빨간 띠, 끝까지 확인하지 못했으면(`useFairBar`의 `unchecked`) 까닭을
 * 적은 중립 띠다. 방을 나가거나 새 게임을 할 때까지 남는다. `top`을 주면 판 위 그 높이에 띄우고, 없으면 그 자리에 그린다
 */
export function InvalidBanner({
  invalid,
  top,
}: {
  invalid: string | null;
  top?: number;
}) {
  const unchecked = useFairBar((s) => s.unchecked);
  if (!invalid && !unchecked) return null;
  const style: CSSProperties | undefined =
    top === undefined ? undefined : { top };
  const place = cn(
    "mx-auto w-fit max-w-[92%] rounded-xl px-3 py-1.5 text-center font-semibold text-sm shadow-xl",
    top !== undefined && "absolute inset-x-0 z-[340]",
  );
  if (!invalid)
    return (
      <div
        role="status"
        data-unchecked-banner
        className={cn(
          place,
          "wrap-anywhere break-keep bg-slate-800/95 text-white",
        )}
        style={style}
      >
        <KeepJosa text={unchecked as string} />
      </div>
    );
  return (
    <div
      role="alert"
      data-invalid-banner
      className={cn(place, "wrap-anywhere break-keep bg-rose-700/95")}
      style={style}
    >
      <KeepJosa text={`⚠ 공정성 검증 실패 — 이 게임은 무효예요 (${invalid})`} />
    </div>
  );
}

/** 방장이 나가 게임이 끝났을 때: 알림과 「처음으로」 단추. `floating`이면 판 위에 띄운다 */
export function HostLeftNotice({
  onExit,
  floating = false,
}: {
  onExit: () => void;
  floating?: boolean;
}) {
  return (
    <div
      role="alert"
      data-host-left
      className={cn(
        "wrap-anywhere mx-auto flex w-fit max-w-[92%] items-center gap-3 break-keep rounded-2xl bg-black/85 px-4 py-3 text-sm shadow-2xl",
        floating && "absolute inset-x-0 top-16 z-[350]",
      )}
    >
      방장이 방을 나가 게임이 끝났어요.
      <button
        type="button"
        // 연결이 이미 끝났으니 나갈지 다시 묻지 않는다
        onClick={() => leaveQuietly(onExit)}
        className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 font-semibold text-black"
      >
        처음으로
      </button>
    </div>
  );
}

/** 방장과 연결이 끊겨 다시 잇는 중. 화면 읽기 도구에는 감싼 상자(`ConnectionNotices`)가 알린다 */
function ReconnectingNotice() {
  return (
    <div className="wrap-anywhere mx-auto flex w-fit max-w-[92%] items-center gap-2 break-keep rounded-2xl bg-black/85 px-4 py-3 text-sm shadow-2xl">
      <span className="inline-block size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
      방장과 연결이 끊겼어요. 다시 연결하는 중…
    </div>
  );
}

/** `BoardOnlineAlerts`를 감싼 칸: 알릴 것이 없으면 줄을 차지하지 않되, 화면 읽기 도구가 보는 상자는 남긴다 */
export const ALERT_SLOT =
  "has-[>[data-quiet]]:absolute has-[>[data-quiet]]:size-0";

/**
 * 판 게임(BoardTable 알림 자리, 숫자야구·윷놀이·은하) 온라인 알림 묶음: 게임 끝 검증 결과 띠와 연결 알림.
 * 무엇을 보일지는 여기서만 정한다. 부르는 쪽은 온라인이면 늘 두고, 감싼 칸에 `ALERT_SLOT`을 붙인다
 */
export function BoardOnlineAlerts({
  invalid,
  reconnecting,
  hostLeft,
  onExit,
}: {
  invalid: string | null;
  reconnecting: boolean;
  hostLeft: boolean;
  onExit: () => void;
}) {
  const unchecked = useFairBar((s) => s.unchecked);
  const late = useLateNotice((s) => s.text);
  const quiet = !(invalid || unchecked || reconnecting || hostLeft || late);
  return (
    <div
      data-quiet={quiet || undefined}
      className="flex w-full flex-col items-center gap-2"
    >
      <InvalidBanner invalid={invalid} />
      <ConnectionNotices
        reconnecting={reconnecting}
        hostLeft={hostLeft}
        onExit={onExit}
      />
    </div>
  );
}

/**
 * 온라인 판의 연결 알림 한 묶음: 방장이 나갔으면 「처음으로」, 끊겼으면 다시 잇는 중. 둘 다 아니면 방장이 시작 직전에 바꾼
 * 것을 알린다(끊긴 동안 가려지면 이은 뒤 다시 처음부터 보인다)
 */
export function ConnectionNotices({
  reconnecting,
  hostLeft,
  onExit,
  floating = false,
}: {
  reconnecting: boolean;
  hostLeft: boolean;
  onExit: () => void;
  floating?: boolean;
}) {
  return (
    <>
      {hostLeft && <HostLeftNotice onExit={onExit} floating={floating} />}
      {/* 화면 읽기 도구는 미리 있던 상자에 글이 들어올 때만 어김없이 읽어, 알릴 것이 없어도 상자를 둔다 */}
      <div
        aria-live="polite"
        aria-atomic
        data-connection-notices
        className={cn(
          "pointer-events-none!",
          floating
            ? "absolute inset-x-0 top-16 z-[350]"
            : // 비었을 때 앞 알림과의 틈(`gap`)도 만들지 않는다
              "w-full empty:absolute empty:w-0",
        )}
      >
        {!hostLeft && (reconnecting ? <ReconnectingNotice /> : <LateNotice />)}
      </div>
    </>
  );
}
