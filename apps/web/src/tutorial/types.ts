import type { Card } from "@game/mighty-engine";

import type { RuleList } from "@/components/rules/rule-list";

import type { TrickRecord } from "./trick-record";

/** 모든 게임 튜토리얼이 함께 쓰는 단원 형식 */

export type MissionStatus = "success" | "fail" | null;

export interface MissionContext<View, Event> {
  view: View;
  /** 미션을 시작한 뒤 생긴 모든 이벤트 */
  events: readonly Event[];
}

/** 화면에 보여 줄 짧은 글. `**굵게**`만 쓴다 */
export type Text = string;

/** 수를 견주는 작은 표. 줄의 첫 칸은 그 줄의 이름이다 */
export interface StepTable {
  /** 표 위에 적는, 칸 속 수의 뜻 */
  caption: string;
  columns: string[];
  rows: string[][];
  /** 표 아래 적는, 표를 읽을 기준 */
  note?: string;
}

export type Step<View, Event, Scenario, Action> =
  | {
      kind: "explain";
      title: string;
      body: Text[];
      cards?: Card[];
      /** 판 게임: 이 장면을 그림으로 보인다(TutorialKit.Scene) */
      scene?: Scenario;
      /** 한 장씩 내는 게임: 지난 턴 기록과 내 손을 표로 보인다(`trick-record.ts`) */
      record?: TrickRecord;
      /** 방 화면(대기실·게임 중 설정)과 같은 규칙 목록 */
      room?: RuleList;
      table?: StepTable;
      terms?: string[];
    }
  | {
      kind: "quiz";
      question: Text;
      cards?: Card[];
      scene?: Scenario;
      record?: TrickRecord;
      room?: RuleList;
      table?: StepTable;
      /** 원래 차례의 보기. 화면은 `tutorial/answer-slots.ts`가 정한 차례로 섞어 보인다(정답 자리를 고르게) */
      options: string[];
      /** 원래 차례에서 정답 보기 */
      answer: number;
      /**
       * 보기가 차례 있는 값(수, 「늘어나요·그대로예요·줄어요」 같은 크기 말)이라 화면에서 차례를 깨지 않는다(원래 차례나 거꾸로).
       * 수만 든 보기가 작은 수부터나 큰 수부터면 반드시 적는다(차례가 아닌 수, 예를 들어 좌표·물을 수면 false).
       * 시험 `orderFlagFaults`가 빠진 것을 막는다
       */
      ordered?: boolean;
      explain: Text;
      /**
       * 보기마다(원래 차례) 그것을 골랐을 때 이어지는 판. 있으면 고른 보기의 글과 표를 풀이 자리에 보인다. 정답 보기의 글은
       * `explain`과 같다
       */
      outcomes?: { text: Text; record: TrickRecord }[];
      /**
       * 보기 차례를 단원 글이 이미 `answerSlots`로 정했다(그 묶음 이름). 보기 글이 그림 글자(가·나·다)처럼 자리에 묶인 문제.
       * 화면에서 다시 섞지 않는다
       */
      placed?: string;
    }
  | {
      kind: "mission";
      title: string;
      objective: Text;
      hint: Text;
      /** 정해진 장면. 없으면 처음부터 한 판 */
      scenario: Scenario | null;
      check: (ctx: MissionContext<View, Event>) => MissionStatus;
      success: Text;
      fail: Text;
      /** 테스트용: 성공해야 하는 행동과 실패해야 하는 행동 */
      solution?: Action[];
      mistake?: Action[];
    };

export interface Lesson<View, Event, Scenario, Action> {
  id: string;
  title: string;
  summary: string;
  /** 단원을 마친 화면에서 바로 갈 곳(배운 것을 쓰는 화면) */
  after?: { label: string; href: string };
  steps: Step<View, Event, Scenario, Action>[];
}
