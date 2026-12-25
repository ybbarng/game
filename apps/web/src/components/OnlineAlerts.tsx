"use client";

import type { ReactNode } from "react";
import { leaveQuietly } from "@/game/screen-history";
import { cn } from "@/lib/cn";
import { HOST_LEFT_TEXTS, type HostLeft } from "@/net/audit-text";
import { useFairBar } from "@/net/fair-bar";
import { useLateNotice } from "@/net/late-notice";

import { KeepJosa } from "./KeepJosa";
import { LateNotice } from "./LateNotice";
import { LiveBox } from "./LiveBox";
import { RichText } from "./tutorial/RichText";

/** 온라인 알림을 모은 상자. 안의 단추가 사라지면 초점을 여기로 옮긴다 */
const ALERT_BOX = {
  role: "group",
  "aria-label": "게임 알림",
  "data-alert-box": true,
  tabIndex: -1,
} as const;

/**
 * 게임 끝 검증 결과 띠(모든 게임이 같은 글). 실패하면 빨간 띠, 도중에 끝났거나 끝까지 확인하지 못했으면(`useFairBar`의
 * `unchecked`) 까닭을 적은 중립 띠다. 이 게임 전에 여러 번 접었으면(`folds`) 결과와 상관없이 따로 알린다. 방을 나가거나
 * 새 게임을 할 때까지 남는다. 앞 게임의 문제(`invalidBefore`)는 새 게임의 결과가 나와도 따로 보인다. 언제 내리는지는
 * `FairBarState.invalidBefore`에 있다
 */
function InvalidBanner({ invalid }: { invalid: string | null }) {
  const unchecked = useFairBar((s) => s.unchecked);
  const folds = useFairBar((s) => s.folds);
  const before = useFairBar((s) => s.invalidBefore);
  const place =
    "mx-auto w-fit max-w-[92%] rounded-xl px-3 py-1.5 text-center font-semibold text-sm shadow-xl";
  const neutral = cn(place, "bg-slate-800/95 text-white");
  const failed = (which: string, why: string) =>
    `⚠ 공정성 검증 실패 — ${which} 게임은 무효예요 (${why})`;
  return (
    <>
      {invalid && (
        <div
          role="alert"
          data-invalid-banner
          className={cn(place, "wrap-anywhere break-keep bg-rose-700/95")}
        >
          <KeepJosa text={failed("이", invalid)} />
        </div>
      )}
      <LiveBox className="pointer-events-none flex w-full flex-col gap-1.5">
        {!invalid && unchecked && (
          <div
            data-unchecked-banner
            className={cn(neutral, "wrap-anywhere break-keep")}
          >
            <KeepJosa text={unchecked} />
          </div>
        )}
        {folds && (
          <div
            data-folds-banner
            className={cn(neutral, "wrap-anywhere break-keep")}
          >
            <KeepJosa text={folds} />
          </div>
        )}
      </LiveBox>
      {before && (
        <div
          data-invalid-before
          className={cn(place, "flex items-center gap-2 bg-rose-700/95 pr-1.5")}
        >
          <span role="alert" className="wrap-anywhere break-keep">
            <KeepJosa text={failed("앞", before)} />
          </span>
          <button
            type="button"
            aria-label="앞 게임 알림 닫기"
            onClick={(e) => {
              e.currentTarget
                .closest<HTMLElement>("[data-alert-box]")
                ?.focus({ preventScroll: true });
              useFairBar.setState({ invalidBefore: null });
            }}
            className="min-h-11 shrink-0 rounded-lg bg-white/15 px-3"
          >
            닫기
          </button>
        </div>
      )}
    </>
  );
}

/** 방장과 더 이어지지 않을 때: 까닭과 「처음으로」 단추 */
function HostLeftNotice({
  why,
  onExit,
}: {
  why: HostLeft;
  onExit: () => void;
}) {
  return (
    <div
      role="alert"
      data-host-left
      className="wrap-anywhere mx-auto flex w-fit max-w-[92%] items-center gap-3 break-keep rounded-2xl bg-black/85 px-4 py-3 text-sm shadow-2xl"
    >
      {HOST_LEFT_TEXTS[why].playing}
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
 * 판 게임(BoardTable 알림 자리, 숫자야구·윷놀이·은하)과 화투 셋의 온라인 알림 묶음: 게임 끝 검증 결과 띠와 연결 알림.
 * 무엇을 보일지는 여기서만 정한다. 부르는 쪽은 온라인이면 늘 두고, 줄을 차지하는 칸에는 `ALERT_SLOT`을 붙인다
 */
export function BoardOnlineAlerts({
  invalid,
  reconnecting,
  hostLeft,
  onExit,
}: {
  invalid: string | null;
  reconnecting: boolean;
  hostLeft: HostLeft | false;
  onExit: () => void;
}) {
  const caveat = useFairBar((s) => s.unchecked ?? s.folds ?? s.invalidBefore);
  const late = useLateNotice((s) => s.text);
  const quiet = !(invalid || caveat || reconnecting || hostLeft || late);
  return (
    <div
      {...ALERT_BOX}
      data-quiet={quiet || undefined}
      // 화투 결과 상자(`HwatuEndBox`)처럼 위아래로 쌓는 칸에서도 비었으면 틈을 만들지 않는다
      className={cn(
        "outline-none",
        quiet ? "absolute size-0" : "flex w-full flex-col items-center gap-2",
      )}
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
 * 카드 판(마이티·하트·원카드) 위쪽 막대 아래에 띄우는 알림 칸. 여럿이 함께 떠도 서로 가리지 않게 위에서부터 쌓는다:
 * 부정 감지 같은 그 게임의 알림(`children`), 게임이 끝난 뒤의 알림 글(`notice`), 검증 결과 띠, 연결 알림. 단추만 눌리고
 * 나머지는 아래 카드가 눌린다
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
  hostLeft: HostLeft | false;
  onExit: () => void;
}) {
  return (
    <div
      {...ALERT_BOX}
      className="pointer-events-none absolute inset-x-2 z-[345] flex outline-none flex-col items-center gap-1.5 [&_button]:pointer-events-auto"
      style={{ top }}
    >
      {children}
      {/* 화면 낭독기가 새 글을 읽게 바깥 상자는 늘 둔다 */}
      <div
        role="status"
        className="wrap-anywhere w-full break-keep empty:absolute empty:w-0"
      >
        {notice && (
          <div className="mx-auto w-fit max-w-[92%] rounded-2xl bg-black/80 px-4 py-1.5 text-center text-sm shadow">
            <RichText text={notice} />
          </div>
        )}
      </div>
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
}: {
  reconnecting: boolean;
  hostLeft: HostLeft | false;
  onExit: () => void;
}) {
  return (
    <>
      {hostLeft && <HostLeftNotice why={hostLeft} onExit={onExit} />}
      {/* 화면 읽기 도구는 미리 있던 상자에 글이 들어올 때만 어김없이 읽어, 알릴 것이 없어도 상자를 둔다 */}
      <div
        aria-live="polite"
        aria-atomic
        data-connection-notices
        // 비었을 때 앞 알림과의 틈(`gap`)도 만들지 않는다
        className="pointer-events-none w-full empty:absolute empty:w-0"
      >
        {!hostLeft && (reconnecting ? <ReconnectingNotice /> : <LateNotice />)}
      </div>
    </>
  );
}
