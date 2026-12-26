import type { Card } from "@game/mighty-engine";

import type { FairLogged } from "./audit";
import type { EndPromise, StepPromise } from "./key-release";

/** 방장이 참가자에게 묻는 것 */
export type FairQuery =
  /** 6·7마: 주공이 이 카드를 불렀다. 가진 사람은 증명한다 */
  | { kind: "kill"; deal: number; card: Card }
  /** 이 턴을 딴 `seat`가 숨은 프렌드인가. `slot`은 턴을 끝낸 카드의 자리(열쇠가 이미 공개됨) */
  | { kind: "friend"; deal: number; seat: number; slot: number };

/** 방장 ↔ 참가자 멘탈 포커 제어 메시지(device.ts의 FairWire와 함께 오간다) */
export type FairControl =
  /**
   * 마이티: 죽이기와 프렌드 물음. `by`는 이 답을 쓰는 걸음의 약속이다. 방장은 물은 뒤 그 걸음으로만 이어 가고, 참가자는
   * 게임 끝 기록에서 그 걸음을 찾는다(`unusedQuery`). 예전 화면의 방장은 싣지 않는다
   */
  | { t: "fp"; k: "query"; id: string; query: FairQuery; by?: StepPromise }
  /** 물음에 한 답. `query`는 무엇에 답했는지다(다른 참가자도 듣는다). 예전 화면의 참가자는 싣지 않는다 */
  | {
      t: "fp";
      k: "answer";
      id: string;
      from: number;
      have: boolean;
      slot?: number;
      query?: FairQuery;
    }
  /** 마지막 턴: 판 전체를 다시 계산하도록 행동 기록을 보낸다 */
  | { t: "fp"; k: "log"; deal: number; log: FairLogged[] }
  /**
   * 화투: 더미 다음 자리를 연다(방장이 엔진을 한 걸음 미리 돌려 본 결과). `to`가 −1이면 모두에게(뒤집기),
   * 기기 번호면 그 기기에게만(나이롱뽕 가져오기). 판 끝에 진짜 카드로 다시 계산해 맞았는지 본다.
   * `by`는 이 카드를 쓰는 걸음의 약속이다. 방장은 더미를 연 뒤 그 걸음으로만 이어 가고, 참가자는 판 끝 기록과 견준다.
   * 예전 화면의 방장은 싣지 않는다. 원카드에서 처음 카드를 다시 펼 때도 싣지 않는다(쓰는 걸음이 없다)
   */
  | {
      t: "fp";
      k: "deck";
      deal: number;
      slot: number;
      to: number;
      by?: StepPromise;
    }
  /**
   * 나이롱뽕·원카드: 판이 끝나는 걸음 전에 모든 열쇠를 공개한다(끝 화면에 모든 손패가 보인다). `end`는 다음 기록이
   * 무엇일지의 약속이다(`EndPromise`). 약속을 모르는 예전 화면의 방장은 싣지 않고, 참가자는 그런 요청을 따르지 않는다
   */
  | { t: "fp"; k: "all"; deal: number; end?: EndPromise }
  /** 화투: 내 패를 다 열었다(고스톱 총통이면 그 넉 장을 먼저 공개했다). 방장은 모두 준비되면 판을 시작한다 */
  | { t: "fp"; k: "ready"; deal: number; from: number; shown?: number[] }
  /**
   * 원카드: 더미가 바닥나 모두에게 열린 카드(맨 위를 뺀 버린 더미, 파산한 사람이 연 패)를 덱 조각 `segment`로 다시 섞는다
   * (`OnecardDeck.reshuffle`). `deal`은 새 조각의 기기 판 번호 `onecardDealId(round, segment)`이고 뒤따르는
   * `deck`의 `deal`도 이것이다. 다른 메시지처럼 `deal`이 있어야 방 코드가 판별로 기록을 정리할 때(방장
   * `fairDealOf`, 참가자 `rememberOwn`) 0번 판으로 잘못 모이지 않는다. 만들 때는 `onecardReshuffleMessage`,
   * 받을 때는 `isOnecardReshuffle`로 셋이 맞는지 본다
   */
  | {
      t: "fp";
      k: "reshuffle";
      deal: number;
      round: number;
      segment: number;
      cards: Card[];
    };
