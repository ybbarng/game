"use client";

import {
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useFlightHidden } from "@/components/card-fx";
import { HIT_AREA } from "@/components/hit-area";
import { cn } from "@/lib/cn";
import { boardMayTake } from "@/lib/space-for-focused";

import { OPEN_HEAD_H, OPEN_INSET, openBox } from "../captured-open";
import type { HwatuLayout } from "../table-layout";
import { HwatuCardView } from "./HwatuCard";
import { capturedGroups } from "./HwatuLayout";
import { at } from "./HwatuTable";

/*
 * 자리 판을 누르면 그 사람이 먹은 패를 겹치지 않게 펼쳐 보인다(고스톱·민화투). 휴대폰의 자리 판은 좁아 먹은 패가 서로
 * 가린다. 판이 진행돼도 닫지 않고, 새로 먹은 패를 더해 보인다
 */

const PANEL_ID = "hwatu-captured-open";
/** 온라인 판 위쪽 알림(`HwatuOnlineNotes`) */
const NOTES = "[data-hwatu-notes]";

/** 마우스로 누른 단추에 초점을 주지 않는다. 초점이 남으면 이어서 카드를 내려고 누른 Enter가 그 단추를 누른다 */
const keepFocus = (e: MouseEvent) => e.preventDefault();

export interface OpenedSeat {
  seat: number | null;
  /** 키보드로 펼쳤나 */
  byKey: boolean;
  /** 펼치거나, 이미 펼친 자리면 접는다 */
  toggle: (seat: number, byKey: boolean) => void;
  /** 펼친 채 다른 사람의 패로 바꾼다 */
  show: (seat: number) => void;
  close: () => void;
}

/** 펼친 자리. 장면(`scene`)이 바뀌어도 그대로 두고, 새 판을 나눠 주는 장면(`started`)이 오면 접는다 */
export function useOpenedSeat(scene: unknown, started: boolean): OpenedSeat {
  const [opened, setOpened] = useState<{
    scene: unknown;
    seat: number;
    byKey: boolean;
  } | null>(null);
  const redealt = opened !== null && started && opened.scene !== scene;
  if (redealt) setOpened(null);
  const seat = redealt ? null : (opened?.seat ?? null);
  const byKey = opened?.byKey ?? false;
  return {
    seat,
    byKey,
    toggle: (next, key) =>
      setOpened(next === seat ? null : { scene, seat: next, byKey: key }),
    show: (next) => setOpened({ scene, seat: next, byKey }),
    close: () => setOpened(null),
  };
}

/** 자리 판 전체를 덮는 단추. `SeatPlateFrame` 안 맨 끝에 둔다 */
export function HwatuCapturedButton({
  seat,
  name,
  opened,
  mine,
}: {
  seat: number;
  name: string;
  opened: OpenedSeat;
  mine: boolean;
}) {
  const open = opened.seat === seat;
  return (
    <button
      type="button"
      data-open-captured={seat}
      aria-label={`${mine ? "내" : name} 먹은 패 펼치기`}
      aria-expanded={open}
      aria-controls={open ? PANEL_ID : undefined}
      // 펼친 상자가 남의 자리 판을 덮는 동안에는 상자의 이름 단추로 바꿔 본다
      tabIndex={opened.seat !== null && !mine ? -1 : undefined}
      onMouseDown={keepFocus}
      // 키보드와 화면 읽기 도구로 누르면 누른 횟수가 0이다
      onClick={(e) => opened.toggle(seat, e.detail === 0)}
      className="absolute inset-0 rounded-xl outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-sky-300"
    />
  );
}

/** 펼친 카드 한 장. 날아오는 중이면 자리 판에 내려앉을 때까지 가린다 */
function OpenCard({
  id,
  x,
  y,
  width,
}: {
  id: string;
  x: number;
  y: number;
  width: number;
}) {
  const arriving = useFlightHidden(id);
  return (
    <HwatuCardView
      id={id}
      width={width}
      style={{
        position: "absolute",
        left: x,
        top: y,
        ...(arriving ? { visibility: "hidden" as const } : {}),
      }}
    />
  );
}

export function HwatuCapturedOpen({
  opened,
  seats,
  captured,
  name,
  layout,
  piCount,
  asking,
}: {
  opened: OpenedSeat;
  /** 이름을 늘어놓는 차례 */
  seats: readonly number[];
  captured: readonly (readonly string[])[];
  name: (seat: number) => string;
  layout: HwatuLayout;
  piCount: "value" | "cards";
  /** 내가 가운데 판에서 답을 정해야 한다(바닥 패 고르기, 물음 창) */
  asking: boolean;
}) {
  const { seat, byKey, close, show } = opened;
  const panel = useRef<HTMLElement>(null);
  const shut = useRef(close);
  shut.current = close;
  const open = seat !== null;

  // 키보드로 펼치면 초점을 상자 안 이름으로 옮기고, 접으면 그 자리 판으로 돌려준다. 마우스·손가락으로 열었을 때 옮기면
  // 이어서 카드를 내려고 누른 스페이스를 상자 단추가 받는다
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (seat !== null) {
      if (byKey && last.current === null)
        panel.current
          ?.querySelector<HTMLElement>('[aria-pressed="true"]')
          ?.focus({ preventScroll: true });
      last.current = byKey ? seat : null;
    } else if (last.current !== null) {
      if (document.activeElement === document.body)
        document
          .querySelector<HTMLElement>(`[data-open-captured="${last.current}"]`)
          ?.focus({ preventScroll: true });
      last.current = null;
    }
  }, [seat, byKey]);

  // Esc는 상자부터 접는다. 손패 조작이 같은 키로 고른 카드를 내려놓지 않게 먼저 받는다
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !boardMayTake(e)) return;
      e.preventDefault();
      shut.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  // 끊긴 사람을 기다리는 알림은 위 막대 아래에 뜬다. 그 높이만큼 상자를 낮춰 놓는다. 알림이 사라져도 접을 때까지 그 자리에
  // 둔다: 상자가 올라가면 ✕를 누르려던 손가락이 그 아래 바닥 패를 누른다
  const [notes, setNotes] = useState(0);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(NOTES);
    // 단위 시험의 jsdom에는 ResizeObserver가 없다(`useStageSize`와 같다)
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setNotes(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const width = layout.table.w;
  const [held, setHeld] = useState({ width, height: 0 });
  // 화면을 돌리면 알림의 줄 수가 달라진다. 새 폭에서 다시 잰다. 재기 전의 높이로는 접을지 정하지 않는다
  const turned = held.width !== width;
  const room = !open ? 0 : turned ? notes : Math.max(held.height, notes);
  if (!turned && room !== held.height) setHeld({ width, height: room });
  useLayoutEffect(() => {
    setNotes(document.querySelector<HTMLElement>(NOTES)?.offsetHeight ?? 0);
    setHeld({ width, height: 0 });
  }, [width]);

  const box =
    seat === null
      ? null
      : openBox(layout, room, capturedGroups(captured[seat] ?? [], piCount));

  // 상자가 가운데 판에 걸친 채로 판에서 답을 정할 때가 오면 접는다. 그 뒤에 일부러 다시 펼치면 그대로 둔다
  const overBoard = !turned && (box?.overBoard ?? false);
  const shown = useRef<number | null>(null);
  useEffect(() => {
    if (asking && overBoard && shown.current === seat) shut.current();
    shown.current = seat;
  }, [asking, overBoard, seat]);

  if (!box) return null;
  const { rect, placed } = box;
  return (
    <section
      ref={panel}
      id={PANEL_ID}
      aria-label="펼친 먹은 패"
      onMouseDown={keepFocus}
      className={cn(
        "absolute flex flex-col justify-between rounded-xl border border-white/25 bg-[#0a3622] text-white shadow-2xl",
        // 판에 걸쳐도 이름 줄과 ✕가 물음 창(`gostop/components/Prompt`, 240)에 가리지 않게 그 위에 둔다
        asking ? "z-[241]" : "z-50",
      )}
      style={{ ...at(rect), padding: OPEN_INSET - 1 }}
    >
      {placed.cards.length === 0 ? (
        <p className="m-auto text-center text-sm text-white/60">
          아직 먹은 패가 없어요.
        </p>
      ) : (
        <div className="relative" style={{ height: placed.height }}>
          {placed.labels.map(({ key, count, x, y, w }) => (
            <span
              key={key}
              data-open-label={key}
              className="absolute whitespace-nowrap text-center text-[10px] text-white/75 leading-[13px]"
              style={{ left: x, top: y, width: w }}
            >
              {key}
              <br />
              {count}
            </span>
          ))}
          {placed.cards.map(({ id, x, y }) => (
            <OpenCard key={id} id={id} x={x} y={y} width={placed.card} />
          ))}
        </div>
      )}
      <div className="flex gap-1" style={{ height: OPEN_HEAD_H }}>
        {seats.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === seat}
            onClick={() => show(s)}
            className={cn(
              HIT_AREA,
              "h-full min-w-0 flex-1 rounded-lg px-1 text-xs",
              s === seat
                ? "bg-amber-300 font-semibold text-black"
                : "bg-white/10 text-white/80 hover:bg-white/20",
            )}
          >
            <span className="block truncate">{name(s)}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label="먹은 패 접기"
          onClick={close}
          className={cn(
            HIT_AREA,
            "h-full w-11 shrink-0 rounded-lg bg-white/10 text-sm hover:bg-white/20",
          )}
        >
          ✕
        </button>
      </div>
    </section>
  );
}
