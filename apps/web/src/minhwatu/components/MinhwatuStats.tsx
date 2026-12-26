"use client";

import { YAK_NAMES, type YakId } from "@game/minhwatu-engine";

import { minusOnly, signed } from "@/lib/signed";
import { measured, summarizeOwn } from "@/stats/own-play";
import type { StatsBook } from "@/stats/records";
import { Card, Counts, pct, StatTile, TrendLine } from "@/stats/widgets";

import { summarizeMinhwatu } from "../stats";

/** 내 기록의 민화투 탭: 판 평균 점수·1등·약 */
export function MinhwatuStats({ book }: { book: StatsBook }) {
  const s = summarizeOwn(summarizeMinhwatu, book, ["rounds", "firsts"]);
  if (s.rounds === 0 && s.games === 0)
    return <Card title="아직 기록이 없어요" />;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="판 평균 점수"
          value={measured(s.own, signed(s.average))}
          sub={`${s.own.rounds}판`}
        />
        <StatTile
          label="판 1등"
          value={pct(s.firsts, s.rounds)}
          sub={`${s.firsts}판`}
        />
        <StatTile
          label="게임 1등"
          value={pct(s.wins, s.games)}
          sub={`${s.wins}승 / ${s.games}게임`}
        />
        <StatTile
          label="평균 카드 점수"
          value={measured(s.own, s.averageCards.toFixed(0))}
          sub={`가장 높은 판 ${measured(s.own, `${minusOnly(s.best ?? 0, 0)}점`)}`}
        />
      </div>
      <Card title="이룬 약">
        <Counts
          items={(Object.keys(YAK_NAMES) as YakId[]).map((id) => ({
            label: YAK_NAMES[id],
            value: s.yaks[id] ?? 0,
          }))}
        />
      </Card>
      <Card title={`최근 ${s.recent.length}판 점수`}>
        <TrendLine values={s.recent} unit="점" label="판 점수" />
      </Card>
    </>
  );
}
