"use client";

import { BAK_NAMES, type Bak } from "@game/gostop-engine";

import { signed } from "@/lib/signed";
import { measured, summarizeOwn } from "@/stats/own-play";
import type { StatsBook } from "@/stats/records";
import { Card, pct, RateBar, ResultStrip, StatTile } from "@/stats/widgets";

import { summarizeGostop } from "../kit";

/** 내 기록의 고스톱 탭(`stats/ProfilePage.tsx`가 탭을 더해 그린다) */
export function GostopStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeGostop, book, [
    "rounds",
    "wins",
    "losses",
    "nagari",
    "recent",
  ]);
  if (s.rounds === 0) return <Card title="아직 기록이 없어요" />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 승률"
          value={pct(s.wins, s.rounds)}
          sub={`${s.wins}승 ${s.losses}패 · 나가리 ${s.nagari}`}
        />
        <StatTile
          label="판마다 점수"
          value={measured(s.own, signed(s.average))}
        />
        <StatTile
          label="가장 크게 이긴 판"
          value={measured(s.own, `${s.best}점`)}
        />
        <StatTile
          label="고 부른 판"
          value={s.went.n}
          sub={`그중 이김 ${s.went.won}판`}
        />
      </div>
      <Card title="고를 불렀을 때">
        <RateBar label="고 성공" won={s.went.won} n={s.went.n} />
      </Card>
      <Card title="진 판에서 쓴 박">
        <ul className="grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">
          {(Object.keys(s.baks) as Bak[]).map((b) => (
            <li key={b} className="rounded-lg bg-white/5 px-3 py-2">
              {BAK_NAMES[b]} <b className="tabular-nums">{s.baks[b]}</b>번
            </li>
          ))}
        </ul>
      </Card>
      <Card title={`최근 ${s.recent.length}판`}>
        <ResultStrip
          title="최근 판 결과"
          results={s.recent.filter((r) => r !== 0).map((r) => ({ won: r > 0 }))}
        />
      </Card>
    </>
  );
}
