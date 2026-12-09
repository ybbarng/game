import { useGostopTutorialProgress } from "@/gostop/progress";
import { useMinhwatuTutorialProgress } from "@/minhwatu/progress";
import { useNyrongppongTutorialProgress } from "@/nyrongppong/progress";
import type { TutorialProgressStore } from "@/tutorial/progress";

/**
 * 화투패 익히기 진도를 함께 보는 세 게임의 배우기 진행 기록. 세 게임 배우기 화면이 화투패 익히기(`hwatu/learn/kit.tsx`)에
 * 넘긴다: 어느 게임에서 마친 화투패 익히기 단원이든 마친 것으로 보인다
 */
export const HWATU_TUTORIAL_PROGRESS: readonly TutorialProgressStore[] = [
  useGostopTutorialProgress,
  useMinhwatuTutorialProgress,
  useNyrongppongTutorialProgress,
];
