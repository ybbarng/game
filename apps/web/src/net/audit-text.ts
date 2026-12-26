/** 방장이 나간 것으로 봐서 기록 없이 끝낸 결과(`GuestRoom`). 방장이 돌아오면 거두고 다시 확인한다 */
export const HOST_LEFT_UNREAD =
  "방장이 판 끝 기록을 공개하지 않고 나가 검증하지 못했어요.";

/**
 * 같은 결과지만 내 기기의 인터넷이 끊긴 뒤로 방장의 말을 듣지 못했다. 방장이 언제 나갔는지는 모르니 내가 아는 것만
 * 말한다
 */
export const OWN_OFFLINE_UNREAD =
  "내 연결이 끊긴 뒤 방장과 다시 이어지지 않아 기록을 받지 못했어요.";

/** 방장과 더 이어지지 않는 까닭. 내 기기의 인터넷이 끊긴 뒤로 방장의 말을 듣지 못했으면 `offline` */
export type HostLeft = "left" | "offline";

const OFFLINE = "내 연결이 끊긴 뒤 방장과 다시 이어지지 않았어요.";

/** 그 까닭을 알리는 글. 내 연결이 끊긴 때는 방장이 나갔는지 모르고, 다시 이어지면 이어서 할 수 있다 */
export const HOST_LEFT_TEXTS: Readonly<
  Record<HostLeft, { playing: string; lobby: string }>
> = {
  left: {
    playing: "방장이 방을 나가 게임이 끝났어요.",
    lobby: "방장이 방을 나갔어요.",
  },
  offline: { playing: OFFLINE, lobby: OFFLINE },
};

/** 방장이 내보낸 참가자에게 보일 글 */
export const KICKED = "방장이 방에서 내보냈어요.";

/** 방장이 돌아오면 거둘 실패인가(`나: 까닭` 꼴의 글도 본다). 다른 까닭의 실패는 거두지 않는다 */
export const isHostLeftFailure = (failure: string | null | undefined) =>
  failure != null &&
  [HOST_LEFT_UNREAD, OWN_OFFLINE_UNREAD].some((r) => failure.endsWith(r));

/**
 * 판 끝 검증 결과. `unchecked`는 통과했지만 맞춰 보지 못한 것(방장과 컴퓨터 계획 판 번호가 달라 컴퓨터 수를 다시
 * 계산하지 못함 등, net/bot-plan.ts). 부정이 아니라 「확인 못 함」으로 보인다. `midway`는 기록에 문제가 없지만 다시 계산한
 * 마지막 상태가 게임의 끝(`GameKit.isOver`)이 아닌 것이다(일반방 방장이 도중에 나갔다). `folds`는 이 게임 전에 접은
 * 횟수를 알리는 글이고(`foldTally`), 내 화면에만 보인다
 */
export type AuditResult = { folds?: string } & (
  | { ok: true; unchecked?: string; midway?: true }
  | { ok: false; reason: string }
);

/** 한 사람의 판 끝 검증 결과. 내 결과(`AuditResult`)와 남이 알린 결과(`AuditReport`)를 함께 읽는다 */
export interface AuditOutcome {
  ok: boolean;
  reason?: string;
  unchecked?: string;
  midway?: true;
  /** 이 게임 전에 접은 횟수(`foldTally`). 내 결과에만 있다 */
  folds?: string;
}

/** 검증에 실패한 게임을 알리는 띠의 글. `which`는 어느 게임인가(「이」·「앞」·「하던」) */
export const failedText = (which: string, why: string) =>
  `⚠ 공정성 검증 실패 — ${which} 게임은 무효예요 (${why})`;

/** 확인하지 못한 까닭들을 한 글로 잇는다. 하나도 없으면 undefined */
export const joinUnchecked = (
  ...reasons: (string | null | undefined)[]
): string | undefined => reasons.filter(Boolean).join(" ") || undefined;

/**
 * 검증이 실패하지는 않았지만 「문제없음」도 아닌 결과의 글. 도중에 끝난 게임(`midway`)이거나 확인하지 못한 것이
 * 있다(`unchecked`). 확인하지 못한 것이 있으면 기록에 문제가 없다고 하지 않는다. 문제가 없으면 null
 */
export function auditCaveat(result: AuditOutcome): string | null {
  if (!result.ok) return null;
  if (result.midway)
    return `게임이 도중에 끝났어요. ${result.unchecked ?? "여기까지의 기록에는 문제가 없어요."}`;
  return result.unchecked ?? null;
}

/**
 * 다른 사람 기기가 알린 까닭. 그 사람 처지에서 쓴 글이라 「내가 진 것으로 됐어요」의 「내」는 알린 사람이다.
 * 읽는 사람으로 보이지 않게 낫표로 묶는다
 */
export const saidBy = (reason: string): string => `「${reason}」`;

/**
 * 판 끝 검증 결과를 채팅에 남길 한 줄(모든 게임 온라인 화면 공통). `own`이면 내 기기의 검증이고(`who`는 「나」),
 * 다른 사람이 알린 실패는 그 사람의 주장으로만 보인다(모의 침투 B3). 내 검증인지는 이름으로 가리지 않는다:
 * 참가자가 이름을 「나」로 지으면 그 사람의 주장이 내 검증처럼 보인다
 */
export function auditChatText(
  who: string,
  own: boolean,
  { folds, ...result }: AuditOutcome,
): string {
  if (own && folds) return `${auditChatText(who, own, result)} ${folds}`;
  const { ok, midway } = result;
  const told = own ? (text: string) => text : saidBy;
  const reason = told(result.reason ?? "");
  const unchecked = result.unchecked && told(result.unchecked);
  if (ok) {
    if (midway)
      return `${who} — ${auditCaveat(unchecked ? { ...result, unchecked } : result)}`;
    return unchecked
      ? `${who} — 확인하지 못함: ${unchecked}`
      : `${who} — 문제없음\u00a0✓`;
  }
  return own
    ? `${who} — 실패 ⚠ ${reason}`
    : `${who}의 주장 — 실패 ⚠ ${reason} (내 검증과 따로 봐요)`;
}

/**
 * 문제가 없는 게임의 끝에 잠깐 띄우는 알림. 나머지 결과는 띠(`InvalidBanner`)가 알리므로 null. `label`은
 * 「공정성 확인」·「기록 확인」, `fine`은 덧붙이는 문장(마침표까지)
 */
export function auditNotice(
  result: AuditOutcome,
  label: string,
  fine: string,
): string | null {
  return result.ok && auditCaveat(result) === null ? `${label}: ${fine}` : null;
}
