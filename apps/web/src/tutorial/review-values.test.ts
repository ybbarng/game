// 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)가 적어 둔 평균 돈과 판의 결과를 믿지 않고, 판을 엔진으로 나눠 준 패부터 다시 두고
// 해설 셈을 돌려 다시 구한다. 글과 지름길은 `review-lessons.test.ts`, 추측을 새로 한 답은 `review-again.test.ts`가 본다.
import { fullDeck, STARTING_MONEY } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { shownMoney } from "@/game/shown-money";

import { ME } from "./mighty-record";
import {
  bestOf,
  chosenOf,
  gapOf,
  gradeIndex,
  worstGap,
} from "./review-lessons";
import {
  choseOf,
  explained,
  GRADE_ORDER,
  indexOf,
  lossIn,
  MONEY_ROUNDS,
  MOVES,
  meansOf,
  myLosses,
  playedOf,
  ROUNDS,
  realGrade,
  valuesOf,
} from "./review-rounds-suite";
import { EXAMPLE_ROUND, ROUND_SCENES } from "./review-scenes";

describe("해설 값", () => {
  it.each(MOVES)(
    "%s: 적어 둔 평균은 해설이 그 걸음에서 셈한 값이고, 평가도 해설과 같다",
    (_n, { round, move }) => {
      const played = playedOf(round);
      const index = indexOf(played, move);
      const real = meansOf(played, index);
      const said = valuesOf(move);
      // 적어 둔 것이 그 자리에서 고를 수 있는 전부다
      expect(Object.keys(said).sort()).toEqual([...real.keys()].sort());
      for (const [key, value] of Object.entries(said))
        expect(Math.round(real.get(key) as number) + 0, key).toBe(value);
      // 정수로 뺀 차이로 매긴 평가가 반올림 전 평가와 같다
      const grade = gradeIndex(gapOf(move));
      expect(grade).toBe(realGrade(lossIn(real, choseOf(move))));
      const text = explained(played, index);
      expect(text.verdict).toBe(GRADE_ORDER[grade]);
      const reasons = text.reasons.join(" ");
      for (const [name] of [chosenOf(move), bestOf(move)])
        expect(reasons).toContain(name.replace(/^출마\(|\)$/g, ""));
    },
  );

  it.each(MOVES)("%s: 내가 그때 고른 것을 적었다", (_n, { round, move }) => {
    const played = playedOf(round);
    const { action } = played.steps[indexOf(played, move)] as {
      action: { type: string; card?: string };
    };
    if (move.kind === "bid") expect(action.type).toBe(move.chose);
    else expect(choseOf(move).startsWith(action.card as string)).toBe(true);
  });
});

describe("판", () => {
  it.each(ROUNDS)("%s: 53장을 나눠 끝까지 둔 판이다", (_n, round) => {
    expect([...round.hands, round.kitty].join(" ").split(" ").sort()).toEqual(
      [...fullDeck()].sort(),
    );
    expect(playedOf(round).end.round.result).toBeTruthy();
  });

  it.each(MONEY_ROUNDS)(
    "%s: 적어 둔 승패와 내 편과 돈은 그 판의 결과다",
    (_n, { round, end }) => {
      const { round: done } = playedOf(round).end;
      const side =
        done.declarer === ME ? "주공" : done.friend === ME ? "프렌드" : "야당";
      const result = done.result;
      expect(end).toEqual({
        won: result?.rulingWon,
        side,
        money: shownMoney((result?.money[ME] as number) - STARTING_MONEY),
      });
    },
  );

  it("설명 판과 고를 판 셋의 가장 큰 차이는 그 판에서 내가 고른 것을 모두 셈해 구한 것이다", () => {
    for (const scene of [EXAMPLE_ROUND, ...ROUND_SCENES])
      expect(Math.round(Math.max(...myLosses(playedOf(scene.round))))).toBe(
        worstGap(scene),
      );
  });
});
