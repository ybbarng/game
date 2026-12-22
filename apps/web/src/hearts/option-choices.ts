/*
 * 하트 옵션 화면에서 고를 수 있는 값. 화면(`components/HeartsApp.tsx`)과 「옵션 규칙」 단원 시험(`option-lessons.test.ts`)이 함께
 * 쓴다. 값을 더하면 단원이 그 값을 가르칠 때까지 시험이 실패한다. 넘기는 장수(`passCount`)만 화면에서 고르지 않는다.
 */
import type { HeartsRules } from "@game/hearts-engine";

export type HeartsOptionKey = Exclude<keyof HeartsRules, "passCount">;

const ON_OFF = [
  { value: true, label: "켜기" },
  { value: false, label: "끄기" },
];

export const HEARTS_OPTION_CHOICES: {
  readonly [K in HeartsOptionKey]: readonly {
    value: HeartsRules[K];
    label: string;
  }[];
} = {
  passing: [
    { value: "cycle", label: "왼·오른·맞은편·안 넘김" },
    { value: "left", label: "늘 왼쪽" },
    { value: "none", label: "안 넘김" },
  ],
  moon: [
    { value: "others", label: "다른 사람 +26" },
    { value: "self", label: "내 점수 −26" },
    { value: "off", label: "없음" },
  ],
  heartsBreak: ON_OFF,
  queenBreaksHearts: ON_OFF,
  firstTrickPoints: ON_OFF,
  jackOfDiamonds: ON_OFF,
  endScore: [
    { value: 50, label: "50점" },
    { value: 100, label: "100점" },
    { value: 150, label: "150점" },
  ],
};
