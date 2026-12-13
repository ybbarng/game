import type { GostopRules, GukjinRule } from "@game/gostop-engine";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { hydrateAfterFirstPaint } from "@/lib/persist-hydration";

/** 0 입문, 1 중수, 2 고수 */
export type GostopLevel = 0 | 1 | 2;

/** 옵션 화면의 국진 기본값(배우기 점수 세기 단원도 이 값으로 센다) */
export const DEFAULT_GUKJIN: GukjinRule = "best";

/** 고스톱만의 설정. 첫 그리기 뒤에 저장값을 읽는다(StoreHydration) */
interface GostopSettings {
  players: 2 | 3;
  rounds: number;
  gukjin: GukjinRule;
  level: GostopLevel;
  set(patch: Partial<Omit<GostopSettings, "set">>): void;
}

export const useGostopSettings = hydrateAfterFirstPaint(
  create<GostopSettings>()(
    persist(
      (set) => ({
        players: 2,
        rounds: 3,
        gukjin: DEFAULT_GUKJIN,
        level: 0,
        set: (patch) => set(patch),
      }),
      {
        name: "gostop-settings",
        storage: createJSONStorage(() => localStorage),
        skipHydration: true,
      },
    ),
  ),
);

/** 지금 설정으로 만든 규칙 */
export function gostopRulesOf(s: {
  players: 2 | 3;
  rounds: number;
  gukjin: GukjinRule;
}): GostopRules {
  return { players: s.players, rounds: s.rounds, gukjin: s.gukjin };
}

export const GOSTOP_LEVELS: readonly {
  value: GostopLevel;
  label: string;
  description: string;
}[] = [
  {
    value: 0,
    label: "입문",
    description: "짝 맞는 카드를 자주 내지만 무엇을 먹을지는 따지지 않아요.",
  },
  {
    value: 1,
    label: "중수",
    description:
      "점수가 나는 카드를 모으고, 상대가 모으는 것을 막아요. 손에 남은 카드가 적거나 상대가 고·스톱을 부를 점수에 가까우면 스톱해요.",
  },
  {
    value: 2,
    label: "고수",
    description:
      "박을 피하고, 남은 카드가 어떻게 나올지 여러 번 셈해 보고 고·스톱을 골라요.",
  },
];

export const PLAYER_OPTIONS = [
  { value: 2, label: "맞고(2명)" },
  { value: 3, label: "고스톱(3명)" },
] as const;

export const ROUND_OPTIONS = [1, 3, 5, 10] as const;

export const GUKJIN_INFO: readonly {
  value: GukjinRule;
  label: string;
  description: string;
}[] = [
  {
    value: "best",
    label: "국진은 유리하게",
    description:
      "9월 국진(술잔)을 열끗과 쌍피 가운데 점수가 더 나는 쪽으로 세요. 졌을 때는 피박을 피하는 쪽으로 세요.",
  },
  {
    value: "animal",
    label: "국진은 열끗만",
    description: "9월 국진은 늘 열끗으로 세요.",
  },
];
