"use client";

import type { ReactNode } from "react";
import { leaveQuietly } from "@/game/screen-history";
import { cn } from "@/lib/cn";
import { useFairBar } from "@/net/fair-bar";

import { KeepJosa } from "./KeepJosa";
import { RichText } from "./tutorial/RichText";

/**
 * 게임 끝 검증 결과 띠(모든 게임이 같은 글). 실패하면 빨간 띠, 도중에 끝났거나 끝까지 확인하지 못했으면(`useFairBar`의
 * `unchecked`) 까닭을 적은 중립 띠다. 방을 나가거나 새 게임을 할 때까지 남는다. 앞 게임을 끝내지 않고 새 게임을 시작한
 * 문제(`invalidBefore`)는 새 게임에서도 보인다
 */
function InvalidBanner({ invalid }: { invalid: string | null }) {
  const unchecked = useFairBar((s) => s.unchecked);
  const before = useFairBar((s) => s.invalidBefore);
  if (!invalid && !before && !unchecked) return null;
  const place =
    "mx-auto w-fit max-w-[92%] rounded-xl px-3 py-1.5 text-center font-semibold text-sm shadow-xl";
  if (!invalid && !before)
    return (
      <div
        role="status"
        data-unchecked-banner
        className={cn(
          place,
          "wrap-anywhere break-keep bg-slate-800/95 text-white",
        )}
      >
        <KeepJosa text={unchecked as string} />
      </div>
    );
  return (
    <div
      role="alert"
      data-invalid-banner
      className={cn(place, "wrap-anywhere break-keep bg-rose-700/95")}
    >
      <KeepJosa
        text={`⚠ 공정성 검증 실패 — ${invalid ? "이" : "앞"} 게임은 무효예요 (${invalid ?? before})`}
      />
    </div>
  );
}

/** 방장이 나가 게임이 끝났을 때: 알림과 「처음으로」 단추 */
function HostLeftNotice({ onExit }: { onExit: () => void }) {
  return (
    <div
      role="alert"
      data-host-left
      className="wrap-anywhere mx-auto flex w-fit max-w-[92%] items-center gap-3 break-keep rounded-2xl bg-black/85 px-4 py-3 text-sm shadow-2xl"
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

/** 방장과 연결이 끊겨 다시 잇는 중 */
function ReconnectingNotice() {
  return (
    <div
      role="status"
      className="wrap-anywhere mx-auto flex w-fit max-w-[92%] items-center gap-2 break-keep rounded-2xl bg-black/85 px-4 py-3 text-sm shadow-2xl"
    >
      <span className="inline-block size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
      방장과 연결이 끊겼어요. 다시 연결하는 중…
    </div>
  );
}

/**
 * 판 게임(BoardTable 알림 자리, 숫자야구·윷놀이·은하)과 화투 셋의 온라인 알림 묶음: 게임 끝 검증 결과 띠와 연결 알림.
 * 무엇을 보일지는 여기서만 정한다. 부르는 쪽은 온라인이면 늘 두고, 감싼 칸은 비면 숨긴다(`empty:hidden`)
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
  const caveat = useFairBar((s) => s.unchecked ?? s.invalidBefore);
  if (!invalid && !caveat && !reconnecting && !hostLeft) return null;
  return (
    <div className="flex w-full flex-col items-center gap-2">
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
 * 카드 판(마이티·하트·원카드) 위쪽 막대 아래에 띄우는 알림 칸. 여럿이 함께 떠도 서로 가리지 않게 위에서부터 쌓는다:
 * 부정 감지 같은 그 게임의 알림(`children`), 게임이 끝난 뒤의 알림 글(`notice`), 검증 결과 띠, 연결 알림
 */
export function TableOnlineAlerts({
  top,
  children,
  notice,
  invalid,
  reconnecting,
  hostLeft,
  onExit,
}: {
  top: number;
  children?: ReactNode;
  notice?: string | null;
  invalid: string | null;
  reconnecting: boolean;
  hostLeft: boolean;
  onExit: () => void;
}) {
  return (
    <div
      className="pointer-events-none absolute inset-x-2 z-[345] flex flex-col items-center gap-1.5 [&>*]:pointer-events-auto"
      style={{ top }}
    >
      {children}
      {notice && (
        <div className="wrap-anywhere w-fit max-w-[92%] break-keep rounded-2xl bg-black/80 px-4 py-1.5 text-center text-sm shadow">
          <RichText text={notice} />
        </div>
      )}
      <InvalidBanner invalid={invalid} />
      <ConnectionNotices
        reconnecting={reconnecting}
        hostLeft={hostLeft}
        onExit={onExit}
      />
    </div>
  );
}

/** 온라인 판의 연결 알림 한 묶음: 방장이 나갔으면 「처음으로」, 끊겼으면 다시 잇는 중 */
function ConnectionNotices({
  reconnecting,
  hostLeft,
  onExit,
}: {
  reconnecting: boolean;
  hostLeft: boolean;
  onExit: () => void;
}) {
  if (hostLeft) return <HostLeftNotice onExit={onExit} />;
  if (reconnecting) return <ReconnectingNotice />;
  return null;
}
