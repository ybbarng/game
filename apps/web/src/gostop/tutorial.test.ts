// @vitest-environment node
import { gostopBeginnerBot } from "@game/gostop-ai";
import {
  type Action,
  createGostopScenario,
  type GameEvent,
} from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";

import { gostopKit } from "./kit";
import {
  GOSTOP_LESSONS,
  GOSTOP_TUTORIAL_RULES,
  type GostopLesson,
  isPicture,
  scenarioCards,
  tutorialRulesOf,
} from "./tutorial";

type Mission = Extract<GostopLesson["steps"][number], { kind: "mission" }>;

/** 판을 끝까지 치는 실전 미션(정답·실수 수가 없다) */
const WHOLE_GAMES = new Set(["셋이서 한 판"]);

function runMission(mission: Mission, actions: Action[]) {
  if (!mission.scenario) throw new Error("장면이 없는 미션");
  if (isPicture(mission.scenario)) throw new Error("판 장면이 아닌 미션");
  const match = new LocalMatch({
    kit: gostopKit,
    rules: GOSTOP_TUTORIAL_RULES,
    seed: 1,
    humanSeat: 0,
    bot: gostopBeginnerBot,
    initialState: createGostopScenario({
      rules: GOSTOP_TUTORIAL_RULES,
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

/**
 * 정해 둔 장면에서 한 수를 겨루는 미션(정답·실수 수가 있다). 판을 끝까지 치는 실전 미션(맞고 한 판, 셋이서 한 판)은 빼고
 * 그 미션은 단원 시험(learn/three-lessons.test.ts 등)이 판 끝까지 둬 본다
 */
const missions = GOSTOP_LESSONS.flatMap((l) =>
  l.steps
    .filter(
      (s): s is Mission =>
        s.kind === "mission" &&
        s.scenario !== null &&
        !WHOLE_GAMES.has(s.title),
    )
    .map((m) => [m.title, m] as const),
);

describe("고스톱 튜토리얼", () => {
  it("짝 맞추기 → 한 차례 → 점수 → 피 받기 → 약 → 점수 세기 셋 → 고·스톱 → 묻는 때와 나가리 → 박 → 정산 셋 → 실전 → 기본 전략 셋 → 못 본 카드 세기 → 확률 → 고급 판단 둘 순서", () => {
    expect(GOSTOP_LESSONS.map((l) => l.id)).toEqual([
      "goal",
      "turn-cases",
      "points",
      "turn-special",
      "yak",
      "score-gwang",
      "score-sets",
      "score-yak",
      "gostop",
      "turn-gostop",
      "bak",
      "settle-double",
      "settle-bak",
      "settle-three",
      "real",
      "strategy-eat",
      "strategy-floor",
      "strategy-bak",
      "count-left",
      "count-odds",
      "judge-shake",
      "judge-go",
      "judge-three",
      "review",
    ]);
    expect(missions).toHaveLength(8);
    // 규칙 단원은 실전(입문 컴퓨터와 처음부터 한 판)으로 끝난다
    const last = GOSTOP_LESSONS.find((l) => l.id === "real")?.steps.at(-1);
    expect(last?.kind === "mission" && last.scenario).toBeNull();
  });

  it.each(missions)("%s: 정답이면 성공, 실수면 실패", (_title, mission) => {
    expect(mission.solution && mission.mistake).toBeTruthy();
    const solved = runMission(mission, mission.solution ?? []);
    expect(solved.before).toBeNull();
    expect(solved.after).toBe("success");
    expect(runMission(mission, mission.mistake ?? []).after).toBe("fail");
  });

  it("판 장면은 모두 만들 수 있고, 같은 카드가 두 번 나오지 않는다(카드 그림은 미션에 쓰지 않는다)", () => {
    for (const lesson of GOSTOP_LESSONS)
      for (const step of lesson.steps) {
        const scene =
          step.kind === "mission" ? step.scenario : (step.scene ?? null);
        if (!scene) continue;
        if (isPicture(scene)) {
          expect(step.kind).not.toBe("mission");
          continue;
        }
        const cards = scenarioCards(scene);
        expect(new Set(cards).size).toBe(cards.length);
        expect(() =>
          createGostopScenario({ rules: tutorialRulesOf(scene), ...scene }),
        ).not.toThrow();
      }
  });

  it("퀴즈 정답 번호가 보기 안에 있다", () => {
    for (const lesson of GOSTOP_LESSONS)
      for (const step of lesson.steps) {
        if (step.kind !== "quiz") continue;
        expect(step.answer).toBeGreaterThanOrEqual(0);
        expect(step.answer).toBeLessThan(step.options.length);
      }
  });
});
