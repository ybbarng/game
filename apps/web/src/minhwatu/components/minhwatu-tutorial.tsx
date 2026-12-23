"use client";

import {
  type Action,
  createMatch,
  createMinhwatuScenario,
  type GameEvent,
  type MinhwatuView,
} from "@game/minhwatu-engine";

import type { TutorialKit } from "@/components/tutorial/kit";
import {
  HwatuCaptured,
  HwatuFloor,
  HwatuHand,
} from "@/hwatu/components/HwatuLayout";
import { hwatuCardLessons } from "@/hwatu/learn/card-lessons";
import { HWATU_CARD_IDS } from "@/hwatu/learn/ids";
import { cardTutorial, HwatuPictureView } from "@/hwatu/learn/kit";
import { HWATU_TUTORIAL_PROGRESS } from "@/hwatu/progress-group";
import { seedFromUrl } from "@/lib/url-seed";

import { useMinhwatuTutorialProgress } from "../progress";
import { useMinhwatu } from "../store";
import {
  isPicture,
  MINHWATU_LESSON_IDS,
  MINHWATU_TUTORIAL_RULES,
  type MinhwatuScene,
  minhwatuLessons,
  tutorialRulesOf,
} from "../tutorial";
import { MINHWATU_BG, MinhwatuTable } from "./MinhwatuTable";

/**
 * 설명·퀴즈에 보이는 장면. 판 장면은 바닥, 내 먹은 패, 내 손패, 카드 그림은 줄마다 카드(판 점수 단원의 판 끝 먹은 패).
 * 누를 수 없다
 */
function MinhwatuSceneView({ scenario }: { scenario: MinhwatuScene }) {
  if (isPicture(scenario)) return <HwatuPictureView scenario={scenario} />;
  const mine = scenario.captured?.[0] ?? [];
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#14532d] p-3">
      <span className="text-[10px] text-white/60">바닥</span>
      <HwatuFloor ids={scenario.floor} width={40} />
      {mine.length > 0 && (
        <HwatuCaptured piCount="cards" ids={mine} width={20} label="나" />
      )}
      <span className="text-[10px] text-white/60">내 손패</span>
      <HwatuHand ids={scenario.hands[0] ?? []} width={40} />
    </div>
  );
}

/**
 * 민화투 배우기. 미션 상대는 입문 컴퓨터이고, 인원은 장면의 손패 줄 수다(대개 셋이서라 둘, 「인원에 따라」 미션은 하나·셋).
 * 장면이 없으면 처음부터 셋이서 한 판
 */
export const minhwatuTutorial: TutorialKit<
  MinhwatuView,
  GameEvent,
  MinhwatuScene,
  Action
> = {
  title: "민화투 배우기",
  background: MINHWATU_BG,
  // 배우기 목록을 열 때 처음 만든다(첫 화면 단원 수는 `minhwatuLessonCount`가 id로 센다)
  get lessons() {
    return minhwatuLessons();
  },
  progress: useMinhwatuTutorialProgress,
  glossary: false,
  startMission(scenario) {
    if (scenario && isPicture(scenario))
      throw new Error("미션 장면은 판 장면이어야 해요.");
    const state = scenario
      ? createMinhwatuScenario({
          rules: tutorialRulesOf(scenario),
          ...scenario,
        })
      : {
          ...createMatch(
            MINHWATU_TUTORIAL_RULES,
            seedFromUrl() ?? Date.now() % 2 ** 31,
          ).state,
        };
    // 처음부터 한 판도 내가 선으로 시작한다(바로 내 차례).
    if (!scenario) {
      state.dealer = 0;
      state.turn = 0;
    }
    useMinhwatu.getState().startPractice(state);
  },
  subscribe: (listener) =>
    useMinhwatu.subscribe((state, prev) => {
      if (state.view !== prev.view && state.view)
        listener(state.view, state.events);
    }),
  Scene: MinhwatuSceneView,
  endMission: () => useMinhwatu.getState().leave(),
  Table: ({ onExit, mission, hints }) => (
    <MinhwatuTable
      onExit={() => {
        useMinhwatu.getState().leave();
        onExit();
      }}
      mission={mission}
      hints={hints}
    />
  ),
};

/** 첫 화면 「배우기」 칸의 단원 수를 셀 때 쓰는 것: 진행 기록과 단원 id(단원 글은 만들지 않는다) */
export const minhwatuLessonCount = {
  progress: useMinhwatuTutorialProgress,
  lessons: MINHWATU_LESSON_IDS.map((id) => ({ id })),
};

/** 민화투 배우기 맨 앞 화투패 익히기(고스톱과 같은 단원) */
export const minhwatuCardTutorial = cardTutorial(minhwatuTutorial, {
  ids: HWATU_CARD_IDS,
  lessons: hwatuCardLessons,
  shared: HWATU_TUTORIAL_PROGRESS,
});
