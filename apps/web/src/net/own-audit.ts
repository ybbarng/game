import { markArchive, unmarkInvalid } from "@/review/archive";
import { type CheckedStats, settleStats } from "@/stats/pending";

import { isHostLeftFailure } from "./audit-text";

/**
 * 참가자: 이 기기의 게임 끝 검증 결과를 내 기록과 복기에 반영한다. 모든 게임이 방 화면(`RoomScreen`)에서 부른다.
 * - 통과: 검증이 다시 계산한 판·게임 기록(`checked`)을 내 기록에 넣는다. 끊긴 사이에 끝나 보지 못한 것도 들어간다
 * - 끝까지 확인하지 못함(`unchecked`): 내 기록은 통과한 게임처럼 넣고, 복기에는 확인하지 못한 게임이라고 표시한다
 * - 실패(이 게임은 무효): 그 기록을 버리고, 복기 기록이 있으면 증거로 남기되 무효 표시를 단다
 * - 방장과 이어지지 않아 기록을 받지 못함(`isHostLeftFailure`): 무효 표시만 달고 기다리던 기록은 둔다. 방장이 돌아오면
 *   표시를 지우고(`takeBackOwnAudit`) 게임 끝의 결과를 따른다
 *
 * `key`는 내 기록·복기 기록의 대국 키(`online:방`)
 */
export async function settleOwnAudit(
  key: string,
  failure: string | null,
  unchecked?: string,
  checked: CheckedStats = { rounds: [], games: [] },
): Promise<void> {
  // 앞서 방장이 나간 것으로 봐서 단 표시는 이번 결과로 바꾼다.
  void takeBackOwnAudit(key);
  // 방장이 돌아올 수 있으니 기다리던 기록은 버리지 않고 둔다(돌아오지 않으면 탭과 함께 사라진다).
  if (!isHostLeftFailure(failure))
    settleStats(key, failure === null ? checked : null);
  await markArchive(
    key,
    failure !== null ? { invalid: failure } : { unchecked: unchecked ?? null },
  );
}

/**
 * 참가자: 방에 들어가지 못해 알린 결과를 복기에 표시한다. 끝 기록을 본 결과가 아니라서 앞서 단 표시를 거두지 않고, 다시
 * 앉아 이어 볼 수 있어 기다리던 내 기록은 실패일 때만 버린다
 */
export async function noteRefusedAudit(
  key: string,
  failure: string | null,
  unchecked?: string,
): Promise<void> {
  if (failure !== null) {
    if (!isHostLeftFailure(failure)) settleStats(key, null);
    await markArchive(key, { invalid: failure });
  } else if (unchecked) await markArchive(key, { unchecked });
}

/** 나간 것으로 봤던 방장이 돌아왔다: 그 까닭으로 단 무효 표시만 지운다. 결과는 다시 확인한 뒤에 정한다 */
export function takeBackOwnAudit(key: string): Promise<void> {
  return unmarkInvalid(key, isHostLeftFailure);
}
