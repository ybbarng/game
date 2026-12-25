/*
 * 마이티 고급 5 「내 판 복기하기」가 말하는 「다시 추측하면 얼마나 바뀌는가」 재기. 입문 컴퓨터(내 자리)와 중수 넷이 표준 5마 1,800판을
 * 두고, 내 걸음마다 다시 보기와 같은 셈으로 평가를 매긴 뒤, 평가마다 고르게 띄워 뽑은 걸음을 다섯 번씩 다시 추측한다. 코어 하나로 7분쯤 걸린다:
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/review-again.strength.ts`
 * 그냥 돌리면 다시 재서 기록 `review-again.json`(시험만 읽는다)과 같은지 보고, `UPDATE=1`을 주면 기록을 새로 쓴다. 단원 글과
 * docs/60 고급 5의 표가 기록과 맞는지는 `review-lessons.test.ts`가 본다. 해설의 셈이 바뀌면 `review-values.test.ts`가 실패하니, 그때
 * 이 재기도 다시 돌린다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  analyzeElection,
  beginnerBot,
  evaluatePlays,
  heuristicBot,
} from "@game/mighty-ai";
import {
  type Action,
  createMatch,
  type MatchState,
  step,
  viewOf,
} from "@game/mighty-engine";
import { expect, it } from "vitest";

import { shownMoney } from "@/game/shown-money";
import { mean } from "@/review/commentary";

import { ME, RECORD_RULES } from "./mighty-record";
import { gradeIndex } from "./review-lessons";
import { lossIn, realGrade } from "./review-rounds-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const HOUR = 3_600_000;
const SEEDS = { from: 1001, count: 1800 };
/** 한 평가에서 뽑는 걸음 수와, 걸음마다 다시 추측하는 횟수 */
const PICKS = 60;
const AGAIN = [1, 2, 3, 4, 5];

/** 내가 고른 걸음 하나와 고를 수 있던 것마다의 평균 돈(화면 돈) */
interface Move {
  state: MatchState;
  index: number;
  kind: "bid" | "play";
  chose: string;
  means: ReadonlyMap<string, number>;
  /** 단원이 보이는 것처럼 반올림한 평균으로 뺀 차이 */
  gap: number;
}

const playText = (a: Extract<Action, { type: "play" }>) =>
  `${a.card}${a.jokerSuit ? `>${a.jokerSuit}` : ""}${a.jokerCall ? "!" : ""}`;

/** 그 걸음에서 고를 수 있는 것마다의 평균 돈. 돈을 셈하지 않는 걸음은 null */
function meansAt(
  state: MatchState,
  index: number,
  again: number,
): ReadonlyMap<string, number> | null {
  const view = viewOf(state, ME);
  const rng = { seed: again * 1000 + index };
  const { decision } = view;
  if (decision?.kind === "election") {
    const { bid, stay } = analyzeElection(view, decision, 24, rng);
    if (!bid || stay.length === 0) return null;
    return new Map([
      ["bid", shownMoney(mean(bid.samples))],
      ["pass", shownMoney(mean(stay))],
    ]);
  }
  const values = evaluatePlays(view, rng);
  if (!values || values.length < 2) return null;
  return new Map(values.map((v) => [playText(v.action), shownMoney(v.mean)]));
}

/** 단원의 표로 옮길 수 있는 걸음만: 반올림해도 평가가 같고, 가장 좋은 것이 하나고, 조커의 무늬나 조커콜을 고르지 않는다 */
function moveAt(
  state: MatchState,
  index: number,
  kind: Move["kind"],
  chose: string,
): Move | null {
  const means = meansAt(state, index, 0);
  if (!means || [...means.keys()].some((k) => /[>!]/.test(k))) return null;
  const rounded = [...means.values()].map(Math.round);
  const best = Math.max(...rounded);
  const gap = best - Math.round(means.get(chose) as number);
  const loss = lossIn(means, chose);
  const clear =
    gradeIndex(gap) === realGrade(loss) &&
    (gap === 0 ? loss <= 0.5 : rounded.filter((v) => v === best).length === 1);
  return clear ? { state, index, kind, chose, means, gap } : null;
}

/** 한 판에서 내가 고른 걸음들. 패를 새로 나눴거나, 공약을 다시 올렸거나, 카드로 프렌드를 부르지 않은 판은 비운다 */
function movesOf(seed: number): Move[] {
  let { state } = createMatch({
    rules: RECORD_RULES,
    seed,
    firstBeginner: seed % 5,
  });
  const rng = { seed };
  const log: { state: MatchState; seat: number; action: Action }[] = [];
  while (state.round.turn !== null && !state.round.result) {
    const seat = state.round.turn;
    const bot = seat === ME ? beginnerBot : heuristicBot;
    const action = bot.decide(viewOf(state, seat), rng);
    log.push({ state, seat, action });
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(`${seed}: ${result.error}`);
    state = result.state;
  }
  const actions = log.map((l) => l.action);
  const known = ["pass", "bid", "exchange", "friend", "play"];
  const friend = actions.find((a) => a.type === "friend");
  const exchange = actions.find((a) => a.type === "exchange");
  const { goal } = state.round;
  if (
    actions.some((a) => !known.includes(a.type)) ||
    actions.slice(0, 5).every((a) => a.type === "pass") ||
    !friend ||
    !["card", "none"].includes(friend.friend.kind) ||
    exchange?.goal.kiruda !== goal?.kiruda ||
    exchange?.goal.score !== goal?.score
  )
    return [];

  const mine = log.flatMap((l, index) =>
    l.seat === ME ? [{ ...l, index }] : [],
  );
  const elections = mine.filter(
    ({ action }) => action.type === "pass" || action.type === "bid",
  );
  // 부를 수 있는 공약이 없던 차례가 있으면 공약은 보지 않는다
  const decided = elections.every(({ state: at }) => {
    const d = viewOf(at, ME).decision;
    return d?.kind === "election" && !d.canDealMiss && d.bids.length > 0;
  });
  const [first] = decided ? elections : [];
  const election = first && viewOf(first.state, ME).decision;
  const bid =
    first && election?.kind === "election" && election.canPass
      ? moveAt(first.state, first.index, "bid", first.action.type)
      : null;
  const plays = mine.map(({ state: at, index, action }) =>
    action.type === "play" ? moveAt(at, index, "play", playText(action)) : null,
  );
  return [bid, ...plays].filter((m) => m !== null);
}

/** 평가마다의 차이 구간(반올림한 차이) */
const BANDS: [string, Move["kind"], number, number][] = [
  ["공약, 좋은 수", "bid", 0, 1],
  ["공약, 나쁜 수(차이 15 이상 20 미만)", "bid", 15, 20],
  ["공약, 나쁜 수(20 이상 30 미만)", "bid", 20, 30],
  ["공약, 나쁜 수(30 이상)", "bid", 30, Number.POSITIVE_INFINITY],
  ["카드, 차이 0", "play", 0, 1],
  ["카드, 괜찮은 수", "play", 2, 5],
  ["카드, 아쉬운 수", "play", 5, 15],
  ["카드, 나쁜 수(15 이상 30 미만)", "play", 15, 30],
  ["카드, 나쁜 수(30 이상)", "play", 30, Number.POSITIVE_INFINITY],
];

/** 씨앗 차례의 앞쪽에 몰리지 않게 고르게 띄워 뽑는다 */
const spread = <T>(list: readonly T[]): readonly T[] =>
  list.length <= PICKS
    ? list
    : Array.from(
        { length: PICKS },
        (_, i) => list[Math.floor((i * list.length) / PICKS)] as T,
      );

it(
  UPDATE ? "기록 파일을 새로 쓴다" : "다시 재면 기록과 같다",
  () => {
    const moves = Array.from({ length: SEEDS.count }, (_, i) =>
      movesOf(SEEDS.from + i),
    ).flat();
    const record = BANDS.map(([band, kind, from, to]) => {
      const picked = spread(
        moves.filter((m) => m.kind === kind && m.gap >= from && m.gap < to),
      );
      // 다시 추측했을 때 내가 고른 것이 놓친 돈
      const losses = picked.flatMap((m) =>
        AGAIN.map((n) => ({
          loss: lossIn(
            meansAt(m.state, m.index, n) as ReadonlyMap<string, number>,
            m.chose,
          ),
          grade: gradeIndex(m.gap),
        })),
      );
      const row = {
        band,
        moves: picked.length,
        same: losses.filter((l) => realGrade(l.loss) === l.grade).length,
        better: losses.filter((l) => l.loss > 0).length,
      };
      console.log(JSON.stringify(row));
      return row;
    });
    const file = new URL("./review-again.json", import.meta.url);
    if (UPDATE) writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    else expect(record).toEqual(JSON.parse(readFileSync(file, "utf8")));
  },
  HOUR,
);
