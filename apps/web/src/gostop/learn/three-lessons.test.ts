// 고스톱 「셋이 하는 고스톱」 단원(three-lessons.ts): 글 속 숫자를 엔진으로 다시 세고, 독박 예시가 엔진 정산과 맞는지,
// 미션 장면이 셋이서 처음 나눈 판이고 입문 컴퓨터와 끝까지 두면 성공하는지 본다.
import { createRng } from "@game/core/rng";
import { gostopBeginnerBot, sensibleGo } from "@game/gostop-ai";
import {
  createGostopScenario,
  createMatch,
  type GameEvent,
  GOSTOP3_RULES,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  settlementFor,
  viewOf,
} from "@game/gostop-engine";
import { monthOf } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";
import { toneProblems } from "@/study/tone";

import { gostopKit } from "../kit";
import { GOSTOP_LESSONS, tutorialRulesOf } from "../tutorial";
import {
  DOKBAK_CAPTURED,
  dokbakExample,
  THREE_SEED,
  THREE_STEP_FACTS,
  type ThreeFact,
  threeDeal,
  threeLesson,
  toldThree,
} from "./three-lessons";

const LESSON = threeLesson();
const FACTS = LESSON.steps.flatMap((s) =>
  s.kind === "explain" ? (THREE_STEP_FACTS.get(s) ?? []) : [],
);

/** 근거 항목의 값을 엔진으로 따로 센다 */
function computed(f: ThreeFact): string {
  const three = createMatch({ ...GOSTOP3_RULES, rounds: 1 }, 3).state;
  const two = createMatch({ ...MATGO_RULES, rounds: 1 }, 3).state;
  switch (f.kind) {
    case "hand":
      return `${three.hands[0]?.length}장`;
    case "floor":
      return `${three.floor.length}장`;
    case "deck":
      return `${three.deck.length}장`;
    case "matgoHand":
      return `${two.hands[0]?.length}장`;
    case "matgoFloor":
      return `${two.floor.length}장`;
    case "threshold":
      return `${goThreshold(GOSTOP3_RULES)}점`;
    case "matgoThreshold":
      return `${goThreshold(MATGO_RULES)}점`;
    case "points":
    case "other":
      return `${dokbakExample().points}점`;
    case "paid":
      return `${dokbakExample().paid}점`;
    case "goLoser":
      return `${dokbakExample().points * 2}점`;
    case "midOpp": {
      // 컴퓨터 중수가 셋이서 고를 부르는 가장 높은 상대 점수: 상대 점수를 올려 가며 고가 스톱으로 바뀌기 바로 앞
      const goesAt = (opp: number) => sensibleGo(viewOf(goStopState(opp), 0));
      const limit = [0, 1, 2, 3].filter(goesAt).at(-1);
      return `${limit}점`;
    }
  }
}

/** 셋이서 내 점수 3점(광 셋)으로 고·스톱을 고르는 판: 손패 넷, 1번 자리 상대 점수가 `opp`점(피 열 장부터 1점) */
function goStopState(opp: number) {
  const pis = [
    "02p",
    "02q",
    "04p",
    "04q",
    "05p",
    "05q",
    "06p",
    "06q",
    "07p",
    "07q",
    "09p",
    "09q",
    "10p",
  ];
  const s = createGostopScenario({
    rules: { ...GOSTOP3_RULES, gukjin: "best" },
    hands: [["10q", "12a", "12r", "11p"], ["01p"], ["01q"]],
    floor: [],
    deck: ["11q", "12d", "10a", "10r"],
    captured: [["01g", "03g", "08g"], pis.slice(0, 9 + opp), []],
  });
  return { ...s, stage: "goStop" as const };
}

describe("글 속 숫자는 근거 항목이 채우고 엔진으로 다시 센다", () => {
  it.each(FACTS.map((f, i) => [`${i} ${f.kind} ${toldThree(f)}`, f] as const))(
    "%s",
    (_n, f) => {
      expect(f.shown).toBe(computed(f));
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    for (const st of LESSON.steps) {
      if (st.kind !== "explain") continue;
      let rest = [st.title, ...st.body].join("\n");
      for (const f of THREE_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldThree(f), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });
});

describe("독박 예시", () => {
  it("고를 부르고 진 사람이 진 두 사람 몫(고박 곱절 + 다른 사람 몫)을 혼자 내고, 다른 사람은 내지 않는다", () => {
    const ex = dokbakExample();
    expect(ex.payer).toBe(1);
    expect(ex.baks[1]).toEqual(["go"]);
    expect(ex.baks[2]).toEqual([]);
    expect(ex.other).toBe(0);
    expect(ex.paid).toBe(ex.points * 2 + ex.points);
  });

  it("고를 부른 사람은 그때 기준 점수에 닿아 있었다(먹은 패 점수가 셋이서 기준 이상)", () => {
    expect(
      scoreCaptured(DOKBAK_CAPTURED[1] ?? [], "best").total,
    ).toBeGreaterThanOrEqual(goThreshold(GOSTOP3_RULES));
  });

  it("고박이 없는 셋이서 판이면 진 두 사람이 이긴 사람 점수만큼 따로 낸다(독박 예시와 견줄 바탕)", () => {
    const s = createGostopScenario({
      rules: { ...GOSTOP3_RULES },
      hands: [[], [], []],
      floor: [],
      deck: [],
      captured: DOKBAK_CAPTURED,
    });
    const r = settlementFor(s, 0);
    expect(r.payer).toBeNull();
    expect([r.deltas[1], r.deltas[2]]).toEqual([-r.points, -r.points]);
  });
});

describe("미션 「셋이서 한 판」", () => {
  const mission = LESSON.steps.find((s) => s.kind === "mission");

  it("장면은 셋이서 처음 나눈 판이고 처음 손패에 같은 달 넉 장(총통)이 없다", () => {
    const deal = threeDeal();
    expect(deal.hands).toHaveLength(3);
    const s = createMatch({ ...GOSTOP3_RULES, rounds: 1 }, THREE_SEED).state;
    expect(deal.hands).toEqual(s.hands);
    for (const h of deal.hands)
      for (let m = 1; m <= 12; m++)
        expect(h.filter((id) => monthOf(id) === m).length).toBeLessThan(4);
    expect(tutorialRulesOf({ ...deal, captured: [[], [], []] }).players).toBe(
      3,
    );
  });

  it("입문 컴퓨터와 판 끝까지 두면 성공이다(판이 끝나기 전에는 아직 정하지 않는다)", () => {
    if (mission?.kind !== "mission" || !mission.scenario)
      throw new Error("미션이 없다");
    const scenario = mission.scenario as ReturnType<typeof threeDeal>;
    const rules = tutorialRulesOf(scenario);
    const match = new LocalMatch({
      kit: gostopKit,
      rules,
      seed: 1,
      humanSeat: 0,
      bot: gostopBeginnerBot,
      initialState: createGostopScenario({ rules, ...scenario }),
    });
    const events: GameEvent[] = [];
    match.subscribe((s) => events.push(...s.events));
    expect(mission.check({ view: match.current(), events: [] })).toBeNull();
    for (let guard = 0; guard < 200; guard++) {
      const view = match.current();
      if (view.phase !== "play") break;
      if (view.decision === null) continue;
      const r = match.submit(
        gostopBeginnerBot.decide(view, createRng(guard + 1)),
      );
      if (!r.ok) throw new Error(r.error);
    }
    expect(events.some((e) => e.type === "roundEnded")).toBe(true);
    expect(mission.check({ view: match.current(), events })).toBe("success");
  });
});

describe("글", () => {
  it("설명·미션 글은 해요체 마침표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain"
        ? s.body
        : s.kind === "mission"
          ? [s.objective, s.hint, s.success]
          : [],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("단원 자리: 고 할까 스톱할까 뒤, 복기 앞", () => {
    const ids = GOSTOP_LESSONS.map((l) => l.id);
    expect(ids.indexOf("judge-three")).toBe(ids.indexOf("judge-go") + 1);
    expect(ids.indexOf("review")).toBe(ids.indexOf("judge-three") + 1);
  });
});
