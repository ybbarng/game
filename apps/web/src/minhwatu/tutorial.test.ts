// @vitest-environment node
import { HWATU_DECK } from "@game/hwatu";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import {
  type Action,
  cardPoints,
  createMinhwatuScenario,
  type GameEvent,
  viewOf,
} from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";

import { minhwatuKit } from "./kit";
import {
  isPicture,
  MINHWATU_LESSON_IDS,
  type MinhwatuBoardScene,
  type MinhwatuLesson,
  minhwatuLessons,
  tutorialRulesOf,
} from "./tutorial";

type Mission = Extract<MinhwatuLesson["steps"][number], { kind: "mission" }>;

/** 장면의 판(인원은 장면 손패 줄 수, 화면과 같은 `tutorialRulesOf`) */
const sceneState = (scene: MinhwatuBoardScene) =>
  createMinhwatuScenario({ rules: tutorialRulesOf(scene), ...scene });

function runMission(mission: Mission, actions: Action[]) {
  if (!mission.scenario || isPicture(mission.scenario))
    throw new Error("판 장면이 없는 미션");
  const match = new LocalMatch({
    kit: minhwatuKit,
    rules: tutorialRulesOf(mission.scenario),
    seed: 1,
    humanSeat: 0,
    bot: minhwatuBeginnerBot,
    initialState: sceneState(mission.scenario),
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

const withScene = minhwatuLessons().flatMap((l) =>
  l.steps.filter(
    (s): s is Mission => s.kind === "mission" && s.scenario !== null,
  ),
);
/** 정답·실수 수가 있는 미션(「인원에 따라」의 둘이서·넷이서 한 판은 판을 끝까지 두는 미션이라 없다) */
const missions = withScene
  .filter((m) => m.solution)
  .map((m) => [m.title, m] as const);

describe("민화투 튜토리얼 미션", () => {
  it("장면이 있는 미션이 일곱(정답 수가 있는 다섯, 둘이서·넷이서 한 판 둘)이고, 마지막 단원은 처음부터 한 판이다", () => {
    expect(missions).toHaveLength(5);
    expect(
      withScene
        .filter((m) => !m.solution)
        .map((m) =>
          m.scenario && !isPicture(m.scenario) ? m.scenario.hands.length : 0,
        ),
    ).toEqual([2, 4]);
    const last = minhwatuLessons()
      .at(-1)
      ?.steps.find((s) => s.kind === "mission");
    expect(last?.kind === "mission" && last.scenario).toBeNull();
  });

  it.each(missions)("%s: 정답이면 성공, 실수면 실패", (_title, mission) => {
    expect(mission.solution && mission.mistake).toBeTruthy();
    const solved = runMission(mission, mission.solution ?? []);
    expect(solved.before).toBeNull();
    expect(solved.after).toBe("success");
    expect(runMission(mission, mission.mistake ?? []).after).toBe("fail");
  });
});

describe("민화투 튜토리얼 장면", () => {
  it("모든 판 장면은 카드가 겹치지 않고 내 차례다(카드 그림은 판 점수 단원 시험이 본다)", () => {
    for (const lesson of minhwatuLessons())
      for (const step of lesson.steps) {
        const scene =
          step.kind === "mission" ? step.scenario : (step.scene ?? null);
        if (!scene || isPicture(scene)) continue;
        const all = [
          ...scene.hands.flat(),
          ...scene.floor,
          ...(scene.deck ?? []),
          ...(scene.captured ?? []).flat(),
        ];
        expect(new Set(all).size).toBe(all.length);
        expect(viewOf(sceneState(scene), 0).decision).toEqual({
          kind: "play",
        });
      }
  });

  it("첫 화면이 단원 수를 세는 id 목록은 만든 단원의 id와 같다(카드 점수 세기는 「카드 점수」 뒤, 나누기와 뒤집기는 「뒤집기와 고르기」 뒤, 약 알아보기와 판 점수 세 단원은 「약」 뒤, 「무엇을 먹을까」는 「약 막기」 앞, 「바닥에 둘 때」와 남은 패 세기·확률은 「약 막기」 뒤, 「광 먼저냐 약 먼저냐」와 「마지막 두 장」은 확률 뒤, 「인원에 따라」와 「복기」는 그 뒤)", () => {
    expect(MINHWATU_LESSON_IDS).toEqual(minhwatuLessons().map((l) => l.id));
    expect(MINHWATU_LESSON_IDS).toEqual([
      "intro",
      "points",
      "points-count",
      "flip",
      "turn-cases",
      "yak",
      "yak-names",
      "settle-base",
      "settle-yak",
      "settle-yaks",
      "strategy-eat",
      "block",
      "strategy-floor",
      "count-left",
      "count-odds",
      "strategy-order",
      "last-two",
      "players",
      "review",
      "real",
    ]);
  });

  it("퀴즈 정답 번호가 보기 안에 있다", () => {
    for (const lesson of minhwatuLessons())
      for (const step of lesson.steps) {
        if (step.kind !== "quiz") continue;
        expect(step.answer).toBeGreaterThanOrEqual(0);
        expect(step.answer).toBeLessThan(step.options.length);
      }
  });

  it("첫 단원은 어떤 게임인지, 마지막은 실전이다", () => {
    expect(minhwatuLessons()[0]?.title).toBe("민화투는 어떤 게임?");
    expect(minhwatuLessons().at(-1)?.title).toBe("실전");
  });

  it("카드 점수 단원은 쌍피·국진을 엔진(cardPoints)이 세는 대로 알린다(화투패 익히기가 「각 게임 단원에서 배워요」라고 넘긴 것)", () => {
    const body = minhwatuLessons()
      .find((l) => l.id === "points")
      ?.steps.flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");
    const ssangpi = HWATU_DECK.filter((c) => c.piValue === 2).map((c) => c.id);
    expect(ssangpi.map(cardPoints)).toEqual([0, 0]);
    expect(cardPoints("09a")).toBe(10);
    expect(body).toContain(
      `**쌍피**도 피라서 ${cardPoints(ssangpi[0] as string)}점이에요`,
    );
    expect(body).toContain(
      `(**국진**)도 다른 열끗처럼 ${cardPoints("09a")}점이에요`,
    );
  });
});
