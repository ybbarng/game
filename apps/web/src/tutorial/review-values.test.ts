// 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)가 적어 둔 평균 돈과 판의 결과를 믿지 않고, 판을 엔진으로 나눠 준 패부터 다시 두고
// 해설 셈을 돌려 다시 구한다. 판 전체에서 가장 크게 놓친 차이는 오래 걸려 `review-worst.test.ts`에 나눴다. 글과 지름길은
// `review-lessons.test.ts`, 추측을 새로 한 답은 `review-again.test.ts`가 본다.
import { fullDeck, STARTING_MONEY } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { shownMoney } from "@/game/shown-money";
import { LESSONS } from "./lessons";
import { goalOf, ME } from "./mighty-record";
import { gradeIndex, lossIn } from "./review-grade";
import { bestOf, chosenOf, gapOf, REVIEW_LESSON_ID } from "./review-lessons";
import { REVIEW_ROUNDS } from "./review-record-suite";
import {
  choseOf,
  explained,
  GRADE_ORDER,
  indexOf,
  MONEY_ROUNDS,
  MOVES,
  meansOf,
  playedOf,
  SINGLES,
  valuesOf,
} from "./review-rounds-suite";
import { EXAMPLE_BID, EXAMPLE_MOVE } from "./review-scenes";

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
      expect(grade).toBe(gradeIndex(lossIn(real, choseOf(move))));
    },
  );

  // 글이 평가를 말하는 걸음만 본다(한 판의 표는 평균만 적는다)
  it.each(SINGLES)(
    "%s: 다시 보기가 보이는 평가와 카드 이름이 단원과 같다",
    (_n, { round, move }) => {
      const played = playedOf(round);
      const grade = gradeIndex(gapOf(move));
      const text = explained(played, indexOf(played, move));
      expect(text.verdict).toBe(GRADE_ORDER[grade]);
      const reasons = text.reasons.join(" ");
      for (const [name] of [chosenOf(move), bestOf(move)])
        expect(reasons).toContain(name.replace(/ 출마$/, ""));
    },
  );

  it.each([
    [
      "평균 돈 읽기",
      EXAMPLE_MOVE,
      "이 수(◆10)는 평균 돈 −3이에요. 가장 좋은 수는 ♠9예요(평균 돈 +16).",
    ],
    ["출마와 포기의 평가", EXAMPLE_BID, "포기 쪽이 평균 돈 23만큼 나아요"],
  ])(
    "「%s」: 단원이 옮긴 해설 문장은 다시 보기에 나오는 그대로다",
    (title, { round, move }, said) => {
      const played = playedOf(round);
      const { reasons } = explained(played, indexOf(played, move));
      expect(reasons.join(" ")).toContain(said);
      const page = LESSONS.find((l) => l.id === REVIEW_LESSON_ID)?.steps.find(
        (s) => s.kind === "explain" && s.title === title,
      );
      expect(page?.kind === "explain" && page.body.join(" ")).toContain(said);
    },
  );

  it.each(MOVES)("%s: 내가 그때 고른 것을 적었다", (_n, { round, move }) => {
    const played = playedOf(round);
    const { action } = played.steps[indexOf(played, move)] as {
      action: { type: string; card?: string };
    };
    if (move.kind === "bid")
      expect(action).toEqual(
        move.called
          ? { type: "bid", goal: goalOf(move.called) }
          : { type: "pass" },
      );
    else expect(choseOf(move).startsWith(action.card as string)).toBe(true);
  });
});

describe("판", () => {
  it("판 기록에는 단원이 쓰는 판만 있다", () => {
    const used = MONEY_ROUNDS.map(([, { round }]) => `${round}`);
    expect(Object.keys(REVIEW_ROUNDS).sort()).toEqual(used.sort());
  });

  it.each(Object.entries(REVIEW_ROUNDS))(
    "%s: 53장을 나눠 끝까지 둔 판이다",
    (seed, round) => {
      const cards = [...round.hands, round.kitty].join(" ").split(" ");
      expect(cards.sort()).toEqual([...fullDeck()].sort());
      expect(playedOf(Number(seed)).end.round.result).toBeTruthy();
    },
  );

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
});
