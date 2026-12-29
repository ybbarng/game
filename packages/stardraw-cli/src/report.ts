import {
  type CheckResult,
  displayRound,
  drandTime,
  type PublicLedger,
  problemText,
  RANKS,
  roundTimes,
  type Schedule,
  scheduleFromRecords,
  type TicketFinding,
  type WalkedLedger,
} from "@game/stardraw-core";

/** 검사 결과를 터미널 글로 옮긴다(시험하기 쉽게 문자열만 만든다) */

const STATUS: Record<string, string> = {
  pass: "통과  ",
  fail: "실패  ",
  skip: "건너뜀",
  warn: "주의  ",
};

const PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 한국 시각 "10/30 11:55" */
export function kst(seconds: number): string {
  const p = Object.fromEntries(
    PARTS.formatToParts(new Date(seconds * 1000)).map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

/**
 * 회차의 시각과 번호를 정하는 일정표. 취소된 일정 바꾸기를 뺀 지금 일정표로 모든 회차를 센다(바뀐 줄 앞 회차의 시각은 그대로다).
 * 처음 일정표가 틀려 장부를 따라가지 않았으면 null
 */
const followedSchedule = (
  result: CheckResult,
  ledger: PublicLedger,
): Schedule | null =>
  result.stopped ? null : scheduleFromRecords(ledger.genesis, ledger.records);

const roundLabel = (schedule: Schedule | null, round: number) =>
  schedule ? displayRound(schedule, round).label : `${round}회`;

/** 회차마다 한 줄: 보이는 회차, 마감, 응모 수, 당첨 번호(또는 무효), 그 회차의 실패·건너뜀 */
export function roundLines(
  result: CheckResult,
  ledger: PublicLedger,
): string[] {
  const lines: string[] = [];
  const schedule = followedSchedule(result, ledger);
  for (const [i, record] of ledger.records.entries()) {
    const round = i + 1;
    // 일정표가 틀리면 마감 시각도 정해지지 않는다
    const closes = schedule
      ? ` 마감 ${kst(roundTimes(schedule, round).closesAt)}`
      : "";
    const label = roundLabel(schedule, round);
    const count = ledger.tickets[i]?.length ?? 0;
    const winners = RANKS.map((r) => record.winners[r].length);
    const draw = record.void
      ? "무효 회차(입상자 없음)"
      : `빛난 별 ${record.numbers.join(" ")} + ${record.bonus} · 입상 ${
          winners
            .map((n, k) => (n > 0 ? `${k + 1}등 ${n}` : ""))
            .filter(Boolean)
            .join(", ") || "없음"
        }`;
    const problems = result.problems.filter((p) => p.round === round);
    const skipped = result.skipped.filter((s) => s.startsWith(`${round}회차:`));
    const state = result.stopped
      ? "건너뜀"
      : problems.length > 0
        ? "실패"
        : "통과";
    lines.push(
      `${state}  ${label}(사슬 ${round})${closes} · 예측서 ${count}장 · ${draw}`,
    );
    for (const p of problems) lines.push(`        문제: ${p.message}`);
    for (const s of skipped)
      lines.push(`        건너뜀: ${s.slice(`${round}회차: `.length)}`);
  }
  return lines;
}

/** 결과 줄. 주의가 있으면 어느 갈래에서도 모든 확인을 통과했다고 하지 않는다 */
export function resultText({
  failed,
  compare,
  ticketFailed,
  warned,
}: {
  failed: boolean;
  compare: "differs" | "unread" | null;
  ticketFailed: boolean;
  warned: number;
}): string {
  if (failed) return "규칙에 어긋나는 곳이 있습니다";
  if (compare === "differs") return "두 원천의 장부가 다릅니다";
  const but =
    warned > 0
      ? `장부에 실패한 항목은 없고 주의할 것이 ${warned}개 있지만`
      : "장부는 모든 확인을 통과했지만";
  if (ticketFailed)
    return `${but}, 확인하려던 예측서를 장부에서 찾지 못했습니다`;
  if (compare === "unread")
    return `이 ${but}, 다른 원천을 받지 못해 대조하지 못했습니다`;
  return warned > 0
    ? `실패한 항목은 없지만 주의할 것이 ${warned}개 있습니다`
    : "모든 확인을 통과했습니다(건너뜀은 확인할 수단이 없거나, 받지 못했거나, 표본 밖인 것)";
}

export function ledgerReport(
  base: string,
  result: CheckResult & { ledger: PublicLedger },
  findings: { query: string; finding: TicketFinding }[] = [],
  /** 원천에 대한 줄(아직 앵커에 오르지 않은 회차, 두 원천 대조) */
  notes: string[] = [],
  /** 두 원천 대조가 어긋났거나(differs) 다른 원천을 받지 못했을 때(unread) */
  compare: "differs" | "unread" | null = null,
): string {
  const failed = result.items.some((i) => i.status === "fail");
  const warns = result.items.filter((i) => i.status === "warn");
  const ticketFailed = findings.some(
    ({ finding }) => !finding.found || !finding.included,
  );
  const out: string[] = [];
  out.push(`하늘의 별 따기 공개 장부 검사 · ${base}`);
  out.push(
    `${result.stopped ? "" : result.mode === "trial" ? "시험 " : "정식 "}장부 · 닫힌 회차 ${result.rounds}개 · 예측서 ${result.tickets}장 · 열쇠 등록 ${result.registrations}개 · 작업 증명 계산 ${result.powChecked}장`,
  );
  out.push(...notes);
  out.push("");
  out.push("[회차별]");
  const rounds = roundLines(result, result.ledger);
  out.push(...(rounds.length > 0 ? rounds : ["  닫힌 회차가 없습니다"]));
  out.push("");
  out.push("[항목별]");
  for (const item of result.items) {
    out.push(`${STATUS[item.status]}  ${item.label}`);
    if (item.detail) out.push(`        ${item.detail}`);
  }
  const whole = result.problems.filter((p) => p.round === 0);
  for (const p of whole) out.push(`        문제: ${problemText(p)}`);
  // 회차에 묶이지 않은 건너뜀(회차에 묶인 것은 [회차별]에 보인다)
  for (const s of result.skipped)
    if (!/^\d+회차:/.test(s)) out.push(`        건너뜀: ${s}`);
  // 장부를 따라가지 않았으면 내력도 끝 해시도 구하지 못한 것이라 보이지 않는다
  if (!result.stopped) {
    out.push("");
    out.push(...directorLines(result));
    out.push(...sealLines(result));
    out.push(...qualificationLines(result));
  }
  if (findings.length > 0) {
    out.push("");
    out.push("[내 예측서]");
    for (const { query, finding } of findings)
      out.push(...ticketLines(query, finding, result));
  }
  out.push("");
  if (!result.stopped) out.push(`장부 끝 해시 ${result.head}`);
  out.push(
    `결과: ${resultText({ failed, compare, ticketFailed, warned: warns.length })}`,
  );
  // 주의(예: 무효 회차)는 끝 상태를 바꾸지 않지만 결과 줄에 묻히지 않게 한 번 더 적는다
  for (const w of warns)
    out.push(`주의: ${w.label}${w.detail ? ` — ${w.detail}` : ""}`);
  return out.join("\n");
}

export function ticketLines(
  query: string,
  finding: TicketFinding,
  checked: CheckResult & { ledger: PublicLedger },
): string[] {
  if (!finding.found) return [`못 찾음  ${query}: ${finding.reason}`];
  const { ledger } = checked;
  const label = roundLabel(followedSchedule(checked, ledger), finding.round);
  const pow = checked.stopped
    ? "작업 증명은 계산하지 않았습니다"
    : "작업 증명도 전부 계산했습니다";
  const record = ledger.records[finding.round - 1];
  const drawAt = record ? kst(drandTime(record.drandRound)) : "";
  const result = finding.void
    ? "무효 회차라 결과를 정하지 않았습니다"
    : finding.rank
      ? `${finding.rank}등`
      : "등수 밖";
  return [
    `${finding.included ? "찾음  " : "실패  "}  ${label}(사슬 ${finding.round}) 예측서 ${finding.id}`,
    `        고른 번호 ${finding.ticket.numbers.join(" ")} · 관측 ${drawAt} · ${result}`,
    finding.included
      ? `        머클 증명: 그 회차 기록의 예측서 루트에 들어 있습니다(${pow})`
      : "        머클 증명: 기록의 예측서 루트와 맞지 않습니다",
  ];
}

/**
 * 국장 열쇠 내력(docs/36 11-12): 언제 어느 열쇠(지문)가 누구 서명으로 지정·빼기됐는지.
 * 서버 설정으로 국장 열쇠를 몰래 바꿔도 장부의 지정 기록으로 여기 드러난다
 */
export function directorLines(result: WalkedLedger): string[] {
  const out = ["[국장 패스키 내력]"];
  if (result.directors.length === 0) {
    out.push(
      "  국장 패스키 지정 기록이 없습니다(운영 기록을 낼 수 있는 국장이 없음)",
    );
    return out;
  }
  const STATUS_TEXT = {
    pending: "예고 중",
    applied: "효력",
    cancelled: "취소됨",
  };
  for (const d of result.directors)
    out.push(
      `  사슬 ${d.round} 기록 · ${d.action} ${d.fingerprint} · 서명 ${d.signedBy} · ${d.effectiveRound}회차부터 · ${STATUS_TEXT[d.status]}${d.cancelledIn ? `(사슬 ${d.cancelledIn}에서)` : ""}`,
    );
  const others = result.operations.operations.filter(
    (o) => o.kind !== "director-add" && o.kind !== "director-remove",
  );
  if (others.length > 0) {
    out.push("[운영 기록]");
    for (const o of others)
      out.push(
        `  사슬 ${o.round} 기록 · ${o.summary} · 서명 ${o.signedBy} · ${o.kind === "cancel" ? "바로" : `${o.effectiveRound}회차부터`} · ${STATUS_TEXT[o.status]}`,
      );
  }
  return out;
}

/**
 * 관인 내력(docs/36 11-25): 처음 관인과 관인 교체(누가, 언제, 어느 열쇠로). 서버가 몰래 열쇠를 바꾸면
 * 영수증·관인 기록이 이 내력과 맞지 않아 드러난다
 */
export function sealLines(result: WalkedLedger): string[] {
  const out = ["[관인 내력]"];
  const seals = result.operations.seals;
  if (seals.length === 0) {
    out.push("  관인 기록이 아직 없습니다");
    return out;
  }
  const STATUS_TEXT = {
    pending: "예고 중",
    applied: "효력",
    cancelled: "취소됨",
  };
  for (const s of seals)
    out.push(
      s.round === null
        ? `  처음 관인 ${s.fingerprint} · ${s.from}회차부터`
        : `  사슬 ${s.round} 기록 · 관인 교체 ${s.fingerprint} · 서명 ${s.signedBy} · ${s.from}회차부터 · ${STATUS_TEXT[s.status]}${s.cancelledIn ? `(사슬 ${s.cancelledIn}에서)` : ""}`,
    );
  return out;
}

/** 소속과 상품 자격(docs/36 11-13): 자격 기간마다 발급 수와 응모권에 쓰인 서로 다른 자격 수 */
export function qualificationLines(result: WalkedLedger): string[] {
  if (result.qualification.length === 0) return [];
  const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
  return [
    "[소속]",
    ...result.qualification.map(
      (p) =>
        `  ${p.affiliationName} ${p.number}기 · ${day(p.startsAt)}~${day(p.endsAt)} · ${p.from}회차부터 · 도장 열쇠 ${p.fingerprint} · 발급 ${p.issued}${p.reissued ? ` · 다시 발급 ${p.reissued}` : ""} · 쓰인 증서 ${p.used}`,
    ),
  ];
}
