"use client";

import {
  acceptFrom,
  drandRoundForClose,
  drandTime,
  roundTimes,
  type Schedule,
  type Ticket,
  ticketId,
  toHex,
} from "@game/stardraw-core";
import { useEffect, useState } from "react";
import { AgencyFooter } from "@/stardraw/components/AgencyFooter";
import { HomeLink } from "@/stardraw/components/HomeLink";

import type { LedgerStatus } from "../local-ledger";
import { overdueDraw, overdueHeadline } from "../overdue";
import { roundShort } from "../round-label";
import { useLedger } from "../services";
import { sealedFor } from "../spoiler";
import { Receipt } from "./Receipt";

/** 공유한 응모권 주소: /stardraw/ticket#<회차>-<일련번호 64자> */
export function ticketUrl(origin: string, ticket: Ticket): string {
  return `${origin}/stardraw/ticket#${ticket.round}-${toHex(ticketId(ticket))}`;
}

function parse(hash: string): { round: number; id: string } | null {
  const m = /^#?(\d+)-([0-9a-f]{64})$/.exec(hash);
  return m ? { round: Number(m[1]), id: m[2] as string } : null;
}

/**
 * 아직 기록이 없는 예측서 위의 한 줄. 이 회차나 앞 회차 관측이 늦어지면 남은 시간을 말하지 않는다(overdue.ts).
 * 관측 1분이 지났고 서버에 기록이 있으면(파일만 아직 받지 못함) 할 말이 없어 null
 */
function waitingLine(
  schedule: Schedule,
  status: LedgerStatus,
  round: number,
): string | null {
  const overdue = overdueDraw(schedule, status);
  if (overdue && overdue.round <= round)
    return `${overdueHeadline(schedule, overdue)}.`;
  const drawAt = drandTime(
    drandRoundForClose(roundTimes(schedule, round).closesAt),
  );
  const left = drawAt - status.now;
  if (left > 0) return `관측까지 ${Math.ceil(left / 60)}분`;
  return status.now < acceptFrom(schedule, round + 1)
    ? `지금 ${roundShort(schedule, round)} 관측 중이에요.`
    : null;
}

/**
 * 공유받은 응모권(읽기 전용). 추첨이 끝난 회차는 공개 장부에서 찾아 결과까지 보여 준다.
 * 추첨 전에는 이 기기에서 낸 응모권만 보이고, 다른 기기에서는 장부에 올라온 뒤에 보인다
 */
export function TicketView() {
  const { services, status } = useLedger();
  const [want, setWant] = useState<{ round: number; id: string } | null>(null);
  const [read, setRead] = useState(false);
  useEffect(() => {
    const sync = () => {
      setWant(parse(window.location.hash));
      setRead(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  /**
   * 닫힌 회차의 응모권: 증명 API로 받아 기록의 머클 루트로 확인한다(docs/36 11-30).
   * undefined 아직 찾는 중, null 장부에 없음
   */
  const closedRound = want && services?.ledger.record(want.round) ? want : null;
  const [fromLedger, setFromLedger] = useState<{
    key: string;
    ticket: Ticket | null;
  } | null>(null);
  const wantKey = closedRound ? `${closedRound.round}-${closedRound.id}` : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: 찾을 응모권이 바뀔 때만
  useEffect(() => {
    if (!services || !closedRound) return;
    let alive = true;
    const key = `${closedRound.round}-${closedRound.id}`;
    void services.ledger
      .findTicket(closedRound.round, closedRound.id)
      .catch(() => null)
      .then((ticket) => {
        if (alive) setFromLedger({ key, ticket });
      });
    return () => {
      alive = false;
    };
  }, [services, wantKey]);

  let body: React.ReactNode;
  const looked = fromLedger?.key === wantKey ? fromLedger.ticket : undefined;
  if (!services || !status || !read || (closedRound && looked === undefined)) {
    body = (
      <p className="py-20 text-center text-white/60">하늘을 펴고 있습니다</p>
    );
  } else {
    const same = (t: Ticket) => want && toHex(ticketId(t)) === want.id;
    const record = want ? services.ledger.record(want.round) : undefined;
    const myTickets = services.wallet.loadTickets();
    const mine = myTickets.find((m) => same(m.ticket));
    // 내가 응모한 회차인데 이 기기에서 아직 추첨을 보지 않았으면 결과를 가린다(spoiler.ts)
    const sealed =
      !!want &&
      sealedFor(
        myTickets,
        services.wallet.openedRounds(),
        services.ledger,
      )(want.round);
    const ticket = looked ?? mine?.ticket;
    const waiting = want && !record && want.round <= status.round;
    if (ticket && (record || mine)) {
      const line = record
        ? null
        : waitingLine(services.ledger.schedule, status, ticket.round);
      body = (
        <>
          {line && (
            <p
              role="status"
              className="text-center font-semibold text-amber-100"
            >
              {line}
            </p>
          )}
          <Receipt
            ticket={ticket}
            receivedAt={mine?.receivedAt}
            schedule={services.ledger.schedule}
            record={record}
            sealed={sealed}
            onDraw={() =>
              window.location.assign(`/stardraw/rounds#draw-${ticket.round}`)
            }
          />
        </>
      );
    } else if (waiting) {
      body = (
        <p role="status" className="py-10 text-center text-white/75">
          {status.now <
          roundTimes(services.ledger.schedule, want.round).closesAt
            ? "마감 뒤에 보여요"
            : "관측 뒤에 보여요"}
        </p>
      );
    } else {
      body = (
        <p role="status" className="py-10 text-center text-white/75">
          이 예측서를 찾을 수 없어요.
        </p>
      );
    }
  }

  return (
    <main
      data-game="stardraw"
      className="sd-night min-h-dvh px-4 pt-6 pb-12 text-white"
    >
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <HomeLink />
        <section className="flex flex-col gap-4" aria-label="공유받은 예측서">
          {body}
        </section>
        <a
          href="/stardraw/enter"
          className="sd-cta rounded-2xl py-3 text-center font-bold text-slate-950"
        >
          나도 예측하기
        </a>
        <footer className="pt-4 text-center text-[11px] text-white/40">
          <AgencyFooter />
        </footer>
      </div>
    </main>
  );
}
