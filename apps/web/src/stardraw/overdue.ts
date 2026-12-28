import { acceptFrom, type Schedule } from "@game/stardraw-core";

import { obj } from "@/lib/josa";

import type { LedgerStatus } from "./local-ledger";
import { roundShort } from "./round-label";

/**
 * 관측 1분이 끝나기 이만큼 전(초)부터 들은 답이면 「늦어진다」고 한다. 화면은 서버에 몇 초마다 묻기 때문에, 1분이
 * 끝난 뒤의 답만 치면 글이 몇 초 만에 두 번 바뀐다
 */
export const ASK_GAP = 10;

/** 관측 1분이 지났는데 기록이 없는 회차 */
export interface Overdue {
  /** 기록이 없는 가장 앞 회차 */
  round: number;
  /** 밀린 관측이 끝나면 예측할 수 있는 회차(지금 회차, 그 마감도 지났으면 다음 회차) */
  next: number;
  /** 관측 1분이 끝날 무렵이나 그 뒤에 서버가 「아직 기록이 없다」고 답했다. 아니면 아직 묻지 못했다(방금 깨어난 화면, 연결 끊김) */
  late: boolean;
}

/**
 * 관측이 늦어지고 있는지(docs/36 11-80). 관측 1분(`acceptFrom`)까지는 평소이고, 그때까지 기록이 없으면 다음 회차
 * 접수 시각을 말할 수 없다. 기록은 보통 관측 시각 2~11초 뒤에 나와 그 전에 글이 바뀌었다 돌아오지 않는다
 */
export function overdueDraw(
  schedule: Schedule,
  s: Pick<
    LedgerStatus,
    "round" | "times" | "now" | "nextDrawRound" | "checkedAt"
  >,
): Overdue | null {
  const round = s.nextDrawRound;
  if (round >= s.round) return null;
  const until = acceptFrom(schedule, round + 1);
  if (s.now < until) return null;
  return {
    round,
    next: s.now < s.times.entryDeadline ? s.round : s.round + 1,
    late: s.checkedAt >= until - ASK_GAP,
  };
}

/** 「1회 관측이 늦어지고 있어요」(마침표 없이). 우주국 말(접수처·관측지)이면 「~습니다」 */
export function overdueHeadline(
  schedule: Schedule,
  o: Overdue,
  bureau = false,
): string {
  const end = bureau ? "있습니다" : "있어요";
  const name = roundShort(schedule, o.round);
  return o.late
    ? `${name} 관측이 늦어지고 ${end}`
    : `${name} 관측 기록을 기다리고 ${end}`;
}

/** 밀린 관측이 여럿인지 */
const several = (o: Overdue) => o.next - o.round > 1;

/**
 * 「관측이 끝나야 2회를 예측할 수 있어요.」 여럿 밀렸으면 「모두 끝나야」. 언제 열릴지는 말하지 않는다.
 * 서버에 묻지 못했으면 null: 연결이 끊긴 사이 이미 끝났을 수 있다
 */
export function overdueNext(
  schedule: Schedule,
  o: Overdue,
  bureau = false,
): string | null {
  if (!o.late) return null;
  const done = several(o) ? "관측이 모두 끝나야" : "관측이 끝나야";
  return `${done} ${obj(roundShort(schedule, o.next))} 예측할 수 ${bureau ? "있습니다" : "있어요"}.`;
}

/** 등록 전 상태 줄. 서버에 묻지 못했으면 앞 말만 */
export function overdueLine(schedule: Schedule, o: Overdue): string {
  const head = overdueHeadline(schedule, o);
  if (!o.late) return `${head}.`;
  const done = several(o) ? "관측이 모두 끝난 뒤부터" : "관측이 끝난 뒤부터";
  return `${head} · ${roundShort(schedule, o.next)} 예측은 ${done}`;
}
