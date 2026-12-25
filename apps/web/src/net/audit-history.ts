import { isHostLeftFailure } from "./audit-text";

/** 온라인 게임의 판 끝 검증 결과를 이 기기에 남긴다 */
export interface AuditRecord {
  at: number;
  room: string;
  /** 모두 문제없음 */
  ok: boolean;
  /** 실패를 알린 사람과 이유 */
  failures: string[];
  /** 끝까지 확인하지 못한 까닭 */
  unchecked?: string;
  /** 게임이 도중에 끝났다 */
  midway?: true;
}

const KEY = "mighty-audit-history";
const KEEP = 20;

export function loadAuditHistory(): AuditRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuditRecord[]) : [];
  } catch {
    return [];
  }
}

/**
 * 한 게임(`room`)의 기록은 하나다. 실패는 남기고, 확인하지 못했던 게임을 끝까지 확인했으면 그 결과로 바꾼다. `refused`는
 * 방에 들어가지 못해 알린 결과다. 새로고침할 때마다 다시 보이므로, 이미 기록이 있으면 새 실패만 더한다
 */
export function recordAudit(
  room: string,
  failure: string | null,
  { unchecked, midway }: { unchecked?: string; midway?: true } = {},
  refused = false,
): void {
  try {
    const history = loadAuditHistory();
    const before = history.find((r) => r.room === room);
    const record: AuditRecord = before ?? {
      at: Date.now(),
      room,
      ok: true,
      failures: [],
    };
    if (failure) {
      record.ok = false;
      if (!record.failures.includes(failure)) record.failures.push(failure);
    } else if (!before || !refused) {
      delete record.unchecked;
      delete record.midway;
      if (unchecked) record.unchecked = unchecked;
      if (midway) record.midway = true;
    }
    const next = before ? history : [record, ...history].slice(0, KEEP);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못해도 게임에는 지장이 없다.
  }
}

/** 나간 것으로 봤던 방장이 돌아왔다: 그 까닭의 실패만 거둔다. 다른 실패가 없으면 아직 결과가 없는 게임이다 */
export function takeBackHostLeft(room: string): void {
  try {
    const next = loadAuditHistory().flatMap((r) => {
      if (r.room !== room || !r.failures.some(isHostLeftFailure)) return [r];
      const failures = r.failures.filter((f) => !isHostLeftFailure(f));
      return failures.length > 0 ? [{ ...r, failures }] : [];
    });
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장하지 못해도 게임에는 지장이 없다.
  }
}
