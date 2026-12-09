// @vitest-environment node
// 나이롱뽕 배우기 글이 말하는 숫자가 엔진 규칙(handValue·스톱 한도·바가지)으로 잰 값과 같은지 본다.
import { HWATU_DECK, monthOf } from "@game/hwatu";
import {
  handValue,
  type NyrongppongScenarioOptions,
  STOP_PENALTY,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import {
  isPicture,
  NYRONGPPONG_LESSONS,
  NYRONGPPONG_TUTORIAL_RULES,
  type NyrongppongLesson,
} from "./tutorial";

type NyrongppongScene = NyrongppongScenarioOptions;

type Step = NyrongppongLesson["steps"][number];

const stopLesson = NYRONGPPONG_LESSONS.find((l) => l.id === "stop");
if (!stopLesson) throw new Error("스톱 단원이 없다");
const stopSteps: readonly Step[] = stopLesson.steps;

function explainBody(title: string): string {
  const step = stopSteps.find((s) => s.kind === "explain" && s.title === title);
  if (step?.kind !== "explain") throw new Error(`설명 쪽 「${title}」이 없다`);
  return step.body.join("\n");
}

const quiz = stopSteps.find((s) => s.kind === "quiz");
if (quiz?.kind !== "quiz") throw new Error("스톱 퀴즈가 없다");
const mission = stopSteps.find((s) => s.kind === "mission");
if (
  mission?.kind !== "mission" ||
  !mission.scenario ||
  isPicture(mission.scenario)
)
  throw new Error("스톱 미션 판 장면이 없다");
/** 퀴즈가 묻는 장면: 1월·2월이 남았고 7월로 뽕을 한 번 했다 */
const scene: NyrongppongScene = mission.scenario;
const myHand = scene.hands[0] ?? [];

function numberIn(text: string, pattern: RegExp): number[] {
  const m = text.match(pattern);
  if (!m) throw new Error(`글에 ${pattern}이 없다: ${text}`);
  return m.slice(1).map(Number);
}

/** 내 자리에서 보이지 않는 카드(상대 손패가 될 수 있는 카드) */
function unseenCards(s: NyrongppongScene): string[] {
  const seen = new Set([...(s.hands[0] ?? []), ...(s.melds?.[0] ?? []).flat()]);
  return HWATU_DECK.map((c) => c.id).filter((id) => !seen.has(id));
}

function choose(n: number, k: number): number {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

/**
 * 보이지 않는 카드에서 `size`장을 고르는 모든 경우 가운데 handValue가 `limit` 이하인 경우의 수.
 * 달마다 몇 장을 고를지로 나눠 세고, 각 나눔은 그 달 카드로 만든 손패를 handValue로 잰다.
 */
function countLowHands(unseen: readonly string[], size: number, limit: number) {
  const byMonth = Array.from({ length: 12 }, (_, i) =>
    unseen.filter((id) => monthOf(id) === i + 1),
  );
  let total = 0;
  let low = 0;
  const walk = (month: number, hand: string[], ways: number) => {
    if (hand.length === size) {
      total += ways;
      if (handValue(hand) <= limit) low += ways;
      return;
    }
    if (month === 12) return;
    const cards = byMonth[month] ?? [];
    for (let k = 0; k <= Math.min(cards.length, size - hand.length); k++)
      walk(
        month + 1,
        [...hand, ...cards.slice(0, k)],
        ways * choose(cards.length, k),
      );
  };
  walk(0, [], 1);
  return { low, total };
}

describe("나이롱뽕 스톱 퀴즈 해설", () => {
  it("해설과 미션이 말하는 내 합은 장면 손패를 handValue로 잰 값이다", () => {
    expect(handValue(myHand)).toBe(3);
    expect(numberIn(quiz.explain, /합이 (\d+)이에요/)).toEqual([3]);
    expect(numberIn(mission.objective, /합이 (\d+)이에요/)).toEqual([3]);
  });

  it("자연뽕 예는 이 장면에서 상대가 들 수 있고, 말한 합이 handValue와 같고 내 합 이하다", () => {
    const [triple, pair, sum] = numberIn(
      quiz.explain,
      /(\d+)월 석 장과 (\d+)월 두 장을 들면 합이 (\d+)예요/,
    );
    const unseen = unseenCards(scene);
    const triples = unseen.filter((id) => monthOf(id) === triple).slice(0, 3);
    const pairs = unseen.filter((id) => monthOf(id) === pair).slice(0, 2);
    expect([triples.length, pairs.length]).toEqual([3, 2]);
    expect(handValue([...triples, ...pairs])).toBe(sum);
    expect(sum).toBeLessThanOrEqual(handValue(myHand));
  });

  it("상대 다섯 장이 내 합 이하일 때는 천 번에 한 번도 안 된다(모든 경우를 센다)", () => {
    expect(quiz.explain).toContain(
      "상대 다섯 장이 나와 같거나 낮아질 일은 천 번에 한 번도 안 돼요",
    );
    const { low, total } = countLowHands(
      unseenCards(scene),
      5,
      handValue(myHand),
    );
    expect({ low, total }).toEqual({ low: 521, total: 962598 });
    expect(low / total).toBeLessThan(1 / 1000);
  });
});

describe("나이롱뽕 스톱 단원 글 속 규칙 숫자", () => {
  it("스톱 한도·스톱 바가지는 배우기 판 규칙 값이고, 옵션으로 바뀌는 스톱 한도는 기본 규칙 값이라고 밝힌다", () => {
    const body = explainBody("스톱");
    expect(body).toContain(
      `기본 규칙에서는 뽕을 한 번이라도 했고 손패 **합이 ${NYRONGPPONG_TUTORIAL_RULES.stopLimit} 이하**`,
    );
    expect(body).toContain(`**${STOP_PENALTY}점**`);
  });

  it("박 바가지는 배우기 판 규칙 값이고, 옵션으로 바뀌어 기본 규칙 값이라고 밝힌다", () => {
    expect(explainBody("박(털기)")).toContain(
      `기본 규칙에서 박을 맞은 바가지는 **${NYRONGPPONG_TUTORIAL_RULES.bagaji}점**`,
    );
  });
});
