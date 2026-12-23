"use client";

import { type Card, isJoker } from "@game/mighty-engine";

import { SuitText } from "@/components/SuitText";
import { SUIT_SYMBOL } from "@/game/terms";
import { CardChip } from "@/review/CardChip";
import type { RecordedTrick, TrickRecord } from "@/tutorial/trick-record";

/** 낸 카드 위 작은 글: 선, 조커로 부른 무늬, 조커콜 */
function playNote(trick: RecordedTrick, seat: number, card: Card): string {
  if (seat !== trick.leader) return "";
  if (trick.called) return "조커콜";
  if (isJoker(card) && trick.leadSuit)
    return `선 ${SUIT_SYMBOL[trick.leadSuit]}`;
  return "선";
}

function CardLine({
  label,
  cards,
  penalties,
}: {
  label: string;
  cards: readonly Card[];
  penalties: readonly Card[];
}) {
  return (
    <div className="flex items-start gap-2 text-xs" data-record-cards={label}>
      <span className="w-12 shrink-0 pt-0.5 text-white/70">{label}</span>
      <span className="flex flex-wrap gap-1">
        {cards.map((card) => (
          <CardChip key={card} card={card} penalty={penalties.includes(card)} />
        ))}
      </span>
    </div>
  );
}

/**
 * 지난 턴 기록 표: 한 줄이 한 턴, 칸은 자리 순서대로 모든 사람(나부터), 이긴(하트는 먹은) 카드는 노란 테두리, 하트의 점수 카드는
 * 분홍 바탕. 아래에 내 손과 묻은 카드(마이티 주공)·넘긴 카드(하트). 모든 손이 보이는 판(`open`)은 손을 맨 위 줄에 자리마다 세로로
 * 보인다. 320px 화면에서도 다섯 칸이 한 화면에 들어온다
 */
export function TrickRecordTable({ record }: { record: TrickRecord }) {
  const penalties = record.penalties ?? [];
  return (
    <div
      data-trick-record
      className="flex flex-col gap-3 rounded-2xl bg-black/25 p-2 sm:p-3"
    >
      {/* 「·」는 항목마다 앞에 두고, 줄 첫머리에 온 것은 왼쪽 밖으로 잘린다. 그래서 줄이 바뀌어도 「·」가 줄 끝이나 첫머리에 남지 않는다 */}
      <div className="mx-1 overflow-hidden font-bold text-amber-200 text-xs">
        <ul className="-ml-3 flex flex-wrap" data-record-facts>
          {record.facts.map((fact) => (
            <li
              key={fact}
              className="relative pl-3 before:absolute before:left-0 before:w-3 before:text-center before:content-['·']"
            >
              <SuitText text={fact} />
            </li>
          ))}
        </ul>
      </div>
      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr className="align-top text-[11px] leading-tight">
            <th scope="col" className="w-5 font-normal">
              <span className="sr-only">턴</span>
            </th>
            {record.seats.map((seat) => (
              <th key={seat.name} scope="col" className="pb-1 font-semibold">
                {seat.name}
                {seat.role && (
                  <span className="block font-normal text-amber-200">
                    {seat.role}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {record.open && (
            <tr className="border-white/10 border-t" data-open-hands>
              <th
                scope="row"
                className="pt-1.5 align-top font-normal text-[11px] text-white/60"
              >
                손
              </th>
              {record.seats.map(({ name }, seat) => (
                <td key={name} className="py-1.5 align-top">
                  <span className="flex flex-col items-center gap-1">
                    {record.open?.[seat]?.map((card) => (
                      <CardChip key={card} card={card} />
                    ))}
                  </span>
                </td>
              ))}
            </tr>
          )}
          {record.tricks.map((trick, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 턴은 차례가 곧 이름이다
            <tr key={i} className="border-white/10 border-t">
              <th
                scope="row"
                className="font-normal text-[11px] text-white/60 tabular-nums"
              >
                {(record.from ?? 1) + i}
              </th>
              {record.seats.map(({ name }, seat) => {
                const play = trick.plays.find((p) => p.seat === seat);
                const won = trick.winner === seat;
                return (
                  <td key={name} className="py-1 align-bottom">
                    {play && (
                      <span className="flex flex-col items-center">
                        <span className="mb-0.5 h-3.5 whitespace-nowrap text-[10px] text-white/70 leading-[14px]">
                          <SuitText text={playNote(trick, seat, play.card)} />
                        </span>
                        <CardChip
                          card={play.card}
                          strong={won}
                          penalty={penalties.includes(play.card)}
                        />
                        {won && (
                          <span className="sr-only">
                            {record.wonWord ?? "이김"}
                          </span>
                        )}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {!record.open && record.hand.length > 0 && (
        <CardLine label="내 손" cards={record.hand} penalties={penalties} />
      )}
      {record.buried && (
        <CardLine
          label="묻은 카드"
          cards={record.buried}
          penalties={penalties}
        />
      )}
      {record.passed && (
        <CardLine
          label="넘긴 카드"
          cards={record.passed}
          penalties={penalties}
        />
      )}
    </div>
  );
}
