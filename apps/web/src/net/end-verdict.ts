import { obj } from "@/lib/josa";

import type { FairVerdict } from "./fair-verify";

/** 방장이 낼 수 있었던 제 열쇠를 내지 않았다 */
export const HOST_WITHHELD = "방장 기기가 카드를 열어 주지 않았어요.";

/** 게임 끝에 카드가 열리지 않아 다시 계산이 멈춘 판 */
export interface UnopenedRound {
  /** 판 번호 */
  round: number;
  /** 내가 방장 화면을 믿고 열쇠를 모두 낸 판(새로고침하기 전에 낸 것도) */
  gave: readonly number[];
  /** 끝난 것이 분명한 판이면 그 까닭(`unopenedRoundProblem`) */
  finished: string | null;
  /** 이 판의 열쇠를 다 내지 않았거나, 끝났던 섞기를 다시 보내 주지 않은 다른 기기 */
  owing: readonly number[];
  /** 그만둘 때 아직 다시 섞던 중이었으면, 섞을 차례였던 기기 */
  shuffling: number | null;
  /** 한 게임이 한 판이면 참(판 번호를 말하지 않는다) */
  oneRound: boolean;
  nameOf(seat: number): string;
}

/**
 * 열리지 않은 판이 있는 게임의 결과를 한곳에서 정한다. 결과는 셋이다: 문제없음, 확인하지 못함(`unchecked`), 실패
 *
 * 1. 끝까지 치지 않은 판이고 내가 열쇠를 모두 낸 판도 아니면 문제없음. 뒤 판의 열쇠를 모두 냈는데 이 판이 열리지 않아 거기까지
 *    다시 계산하지 못했으면 문제없음이 아니다
 * 2. 방장의 열쇠가 없으면 실패, 방장 탓. 정직한 방장은 모두의 열쇠를 달라고 할 때 제 열쇠도 낸다
 * 3. 다른 참가자의 열쇠만 없으면 확인하지 못함. 연결이 끊겼을 수 있다
 * 4. 다시 섞던 중에 그만뒀으면 확인하지 못함. 방장도 제 차례를 마치지 못했을 수 있다
 * 5. 열쇠가 다 있는데도 끝난 판이 열리지 않으면 실패. 누구 탓인지는 모른다
 *
 * 새로고침했는지는 보지 않는다. 방장은 새로고침한 참가자에게 지난 판의 열쇠까지 모두 다시 보낸다
 */
export function judgeUnopened(input: UnopenedRound): FairVerdict {
  const { round, owing, shuffling, finished, nameOf } = input;
  const gave = input.gave.some((r) => input.oneRound || r >= round);
  if (finished === null && !gave) return { ok: true };
  if (owing.includes(0)) return { ok: false, seat: 0, reason: HOST_WITHHELD };
  const which = input.oneRound ? "이 판" : `${round}판`;
  const unchecked = (why: string): FairVerdict => ({
    ok: true,
    unchecked: `${why} ${obj(which)} 확인하지 못했어요.`,
  });
  if (owing.length > 0) {
    const names = [...owing].sort((a, b) => a - b).map(nameOf);
    return unchecked(`${names.join("·")}님 기기가 카드를 열어 주지 않아`);
  }
  if (shuffling !== null)
    return unchecked(`${nameOf(shuffling)}님 기기가 카드 섞기를 마치지 못해`);
  if (finished !== null) return { ok: false, seat: null, reason: finished };
  return unchecked("카드가 다 열리지 않아");
}
