// @vitest-environment node
import { heartsBeginnerBot } from "@game/hearts-ai";
import {
  type Action,
  createHeartsScenario,
  type GameEvent,
} from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";

import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";

import { heartsKit } from "./kit";
import {
  HEARTS_LESSONS,
  HEARTS_TUTORIAL_RULES,
  type HeartsLesson,
} from "./tutorial";

type Mission = Extract<HeartsLesson["steps"][number], { kind: "mission" }>;

function runMission(mission: Mission, actions: Action[]) {
  if (!mission.scenario) throw new Error("장면이 없는 미션");
  const match = new LocalMatch({
    kit: heartsKit,
    rules: HEARTS_TUTORIAL_RULES,
    seed: 1,
    humanSeat: 0,
    bot: heartsBeginnerBot,
    initialState: createHeartsScenario({
      rules: HEARTS_TUTORIAL_RULES,
      ...mission.scenario,
    }),
  });
  const events: GameEvent[] = [];
  match.subscribe((s) => events.push(...s.events));
  const before = mission.check({ view: match.current(), events: [] });
  for (const action of actions) {
    const result = match.submit(action);
    if (!result.ok) throw new Error(`${mission.title}: ${result.error}`);
  }
  return { before, after: mission.check({ view: match.current(), events }) };
}

const missions = HEARTS_LESSONS.flatMap((l) =>
  l.steps
    .filter((s): s is Mission => s.kind === "mission" && s.scenario !== null)
    .map((m) => [m.title, m] as const),
);

describe("하트 튜토리얼 미션", () => {
  it("규칙 단원마다 미션이 있다(점수 계산과 문 슛, 남은 카드 세기는 퀴즈만)", () => {
    expect(missions).toHaveLength(3);
  });

  it.each(missions)("%s: 정답이면 성공, 실수면 실패", (_title, mission) => {
    expect(mission.solution && mission.mistake).toBeTruthy();
    const solved = runMission(mission, mission.solution ?? []);
    expect(solved.before).toBeNull();
    expect(solved.after).toBe("success");
    expect(runMission(mission, mission.mistake ?? []).after).toBe("fail");
  });
});

describe("하트 튜토리얼 퀴즈", () => {
  it("정답 번호가 보기 안에 있다", () => {
    for (const lesson of HEARTS_LESSONS)
      for (const step of lesson.steps) {
        if (step.kind !== "quiz") continue;
        expect(step.answer).toBeGreaterThanOrEqual(0);
        expect(step.answer).toBeLessThan(step.options.length);
      }
  });

  it.each([
    "goal",
    "pass",
    "queen",
    "moon",
    "options",
    "hearts-lead",
    "hearts-shape",
    "hearts-odds",
    "hearts-endgame",
    "hearts-moon-shoot",
    "hearts-moon-stop",
  ])("%s: 보기가 셋 이상인 이웃한 두 문제의 정답 글은 다르다", (id) => {
    const quizzes =
      HEARTS_LESSONS.find((l) => l.id === id)?.steps.flatMap((s) =>
        s.kind === "quiz" ? [s] : [],
      ) ?? [];
    expect(quizzes.length).toBeGreaterThan(6);
    expect(repeatedAnswers(quizzes)).toEqual([]);
  });
});

describe("하트 튜토리얼 설명", () => {
  const pages = HEARTS_LESSONS.flatMap((l) =>
    l.steps.flatMap((s) =>
      s.kind === "explain" ? [[l.title, s.title, s] as const] : [],
    ),
  );

  it.each(pages)("%s 「%s」: 한 쪽은 다섯 문단까지다", (_l, _t, page) => {
    expect(page.body.length).toBeLessThanOrEqual(5);
  });
});
