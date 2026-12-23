"use client";

import {
  type Action,
  createGostopScenario,
  type GameEvent,
  type GostopView,
} from "@game/gostop-engine";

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

import { useGostopTutorialProgress } from "../progress";
import { useGostop } from "../store";
import {
  GOSTOP_LESSONS,
  GOSTOP_TUTORIAL_RULES,
  type GostopScene,
  isPicture,
  tutorialRulesOf,
} from "../tutorial";
import { GostopTable } from "./GostopTable";

/**
 * 설명·퀴즈에 보이는 화투 그림. 판 장면은 내 먹은 패, 바닥, 내 손패(있는 것만), 카드 그림은 줄마다 카드(점수 세기).
 * 누를 수 없다
 */
function GostopSceneView({ scenario }: { scenario: GostopScene }) {
  if (isPicture(scenario)) return <HwatuPictureView scenario={scenario} />;
  const captured = scenario.captured?.[0] ?? [];
  const hand = scenario.hands[0] ?? [];
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-2 rounded-2xl bg-[#0a3622] p-3">
      {captured.length > 0 && (
        <HwatuCaptured ids={captured} width={30} label="내" />
      )}
      {scenario.floor.length > 0 && (
        <HwatuFloor ids={scenario.floor} width={40} />
      )}
      {hand.length > 0 && <HwatuHand ids={hand} width={44} />}
    </div>
  );
}

/** 고스톱 배우기. 미션 상대는 입문 컴퓨터, 장면이 없으면 맞고 한 판 */
export const gostopTutorial: TutorialKit<
  GostopView,
  GameEvent,
  GostopScene,
  Action
> = {
  title: "고스톱 배우기",
  background: "bg-[radial-gradient(ellipse_at_center,#166534_0%,#0a3622_80%)]",
  lessons: GOSTOP_LESSONS,
  progress: useGostopTutorialProgress,
  glossary: false,
  startMission(scenario) {
    if (scenario && isPicture(scenario))
      throw new Error("미션 장면은 판 장면이어야 해요.");
    const rules = scenario ? tutorialRulesOf(scenario) : GOSTOP_TUTORIAL_RULES;
    const seed = seedFromUrl();
    useGostop
      .getState()
      .startPractice(
        scenario ? createGostopScenario({ rules, ...scenario }) : null,
        { rules, ...(seed === undefined ? {} : { seed }) },
      );
  },
  subscribe: (listener) =>
    useGostop.subscribe((state, prev) => {
      if (state.view !== prev.view && state.view)
        listener(state.view, state.events);
    }),
  Scene: GostopSceneView,
  endMission: () => useGostop.getState().leave(),
  Table: ({ onExit, mission }) => (
    <GostopTable
      onExit={() => {
        useGostop.getState().leave();
        onExit();
      }}
      mission={mission}
    />
  ),
};

/** 고스톱 배우기 맨 앞 화투패 익히기(민화투와 같은 단원) */
export const gostopCardTutorial = cardTutorial(gostopTutorial, {
  ids: HWATU_CARD_IDS,
  lessons: hwatuCardLessons,
  shared: HWATU_TUTORIAL_PROGRESS,
});
