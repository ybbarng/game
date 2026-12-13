"use client";

import {
  type Action,
  type BaseballView,
  type GameEvent,
  score,
} from "@game/baseball-engine";

import type { TutorialKit } from "@/components/tutorial/kit";

import { useBaseballTutorialProgress } from "../progress";
import { useBaseball } from "../store";
import {
  BASEBALL_LESSONS,
  BASEBALL_TUTORIAL_RULES,
  type BaseballScene,
  missionStart,
} from "../tutorial";
import { seedFromUrl } from "../url-seed";
import { BaseballGame } from "./BaseballGame";
import { GuessLog, NumberBoxes } from "./parts";
import "@/baseball/components/baseball.css";

/** 설명·퀴즈에 보이는 그림: 물어본 수와 답(비밀은 보일 때만) */
function BaseballSceneView({ scenario }: { scenario: BaseballScene }) {
  // 서로 맞히기 미션은 그림이 없다(설명·퀴즈 그림은 모두 퍼즐 장면)
  if (scenario.duel) return null;
  const { secret } = scenario;
  const digits = BASEBALL_TUTORIAL_RULES.digits;
  const entries = (scenario.guesses ?? []).map(
    (guess, i) =>
      [i, { seat: 0, guess, ...score(secret, guess) }] as [
        number,
        { seat: number; guess: string; strikes: number; balls: number },
      ],
  );
  return (
    <div className="mx-auto flex w-full max-w-xs flex-col gap-2">
      {scenario.showSecret && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <span className="text-white/70">비밀 수</span>
          <NumberBoxes value={scenario.secret} digits={digits} size="sm" />
        </div>
      )}
      <GuessLog
        title="물음 → 답"
        entries={entries}
        digits={digits}
        wrongAt={null}
        empty="아직 묻지 않았어요."
        seat={0}
      />
    </div>
  );
}

/** 숫자야구 배우기. 미션은 컴퓨터 수 맞히기(퍼즐), 장면이 없으면 처음부터 */
export const baseballTutorial: TutorialKit<
  BaseballView,
  GameEvent,
  BaseballScene,
  Action
> = {
  title: "숫자야구 배우기",
  background: "ballpark",
  lessons: BASEBALL_LESSONS,
  progress: useBaseballTutorialProgress,
  glossary: false,
  startMission(scenario) {
    // 주소 `?seed=`가 있으면 그 씨앗으로(화면 시험이 같은 판을 다시 한다), 없으면 판마다 새로
    const seed = seedFromUrl() ?? Math.floor(Math.random() * 2 ** 31);
    const { state, level } = missionStart(scenario, seed);
    useBaseball.getState().startPractice(state, { level, seed });
  },
  subscribe: (listener) =>
    useBaseball.subscribe((state, prev) => {
      if (state.view !== prev.view && state.view)
        listener(state.view, state.events);
    }),
  Scene: BaseballSceneView,
  endMission: () => useBaseball.getState().leave(),
  Table: ({ onExit, mission }) => (
    <BaseballGame
      onExit={() => {
        useBaseball.getState().leave();
        onExit();
      }}
      mission={mission}
    />
  ),
};
