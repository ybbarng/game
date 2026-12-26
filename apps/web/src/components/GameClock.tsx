"use client";

import type { PlayerClock, TimeControl } from "@game/mighty-engine";
import { useEffect, useState } from "react";

import { NAME_DOT } from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";

/** 남은 시간을 그리는 데 쓰는 값: 기본 시간이 남았나, 초읽기 몇 초·몇 번 남았나 */
export function clockDisplay(
  clock: PlayerClock,
  control: TimeControl,
  elapsed: number,
): { main: number; byoyomi: number | null; periods: number } {
  const main = clock.main - elapsed;
  if (main > 0) return { main, byoyomi: null, periods: clock.periods };
  const over = -main;
  const lost = Math.floor(over / control.byoyomi);
  const periods = Math.max(0, clock.periods - lost);
  const byoyomi =
    periods === 0 ? 0 : control.byoyomi - (over % control.byoyomi);
  return { main: 0, byoyomi, periods };
}

const twoDigits = (n: number) => String(n).padStart(2, "0");

/**
 * 판 게임 자리 표의 개인 시간(docs/24). 내 차례(`running`)에만 줄어든다.
 * 엔진 상태의 남은 시간을 받은 때부터 이 기기에서 거꾸로 센다(온라인 참가자도 방장이 보낸 값에서 센다)
 */
export function GameClock({
  clock,
  control,
  running,
  large = false,
}: {
  clock: PlayerClock;
  control: TimeControl;
  running: boolean;
  /** 마주 앉은 대국 자리판의 큰 시계. 좁은 화면에서 이름 자리가 남게 초읽기를 두 줄로 쓴다 */
  large?: boolean;
}) {
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  // 시계 값이 바뀌거나(수가 오감) 차례가 바뀌면 그때부터 다시 센다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 값이 바뀔 때만 다시 센다
  useEffect(() => {
    const t = Date.now();
    setSince(t);
    setNow(t);
  }, [clock.main, clock.periods, running]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const shown = clockDisplay(clock, control, running ? now - since : 0);
  const seconds = Math.ceil(
    (shown.byoyomi === null ? shown.main : shown.byoyomi) / 1000,
  );
  const low =
    running && (shown.byoyomi !== null ? seconds <= 10 : shown.main <= 30_000);
  const twoLines = large && shown.byoyomi !== null;
  return (
    <span
      data-clock
      className={cn(
        "inline-block rounded-md px-1.5 py-0.5 text-right font-mono text-xs tabular-nums",
        // 남은 시간은 「3:0 / 0」으로 갈리지 않게 하고, 긴 초읽기는 좁은 칸에서 낱말마다 줄을 바꾼다
        (large || shown.byoyomi === null) && "whitespace-nowrap",
        large && "px-2.5 py-1 text-lg",
        // 두 줄도 자리판의 이름 줄 높이(36px)를 넘지 않는다
        twoLines && "block py-0.5 text-center text-base",
        running ? "bg-white/15 text-white" : "bg-black/30 text-white/60",
        low && "animate-pulse bg-rose-600 text-white",
      )}
    >
      {twoLines ? (
        <>
          <span className="block font-sans text-[10px] leading-3">
            초읽기 {shown.periods}번{" "}
          </span>
          <span className="block leading-5">{seconds}초</span>
        </>
      ) : shown.byoyomi === null ? (
        `${Math.floor(seconds / 60)}:${twoDigits(seconds % 60)}`
      ) : (
        `초읽기 ${seconds}초${NAME_DOT}${shown.periods}번`
      )}
    </span>
  );
}
