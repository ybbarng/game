/*
 * 「고수와 한 판」 미션(tutorial.ts)을 ③대로 두는 사람이 컴퓨터 고수와 끝까지 두는 틀. 단위 시험(tutorial.test.ts)은 씨앗 몇 판으로
 * 판정을 보고, bench(duel-expert.strength.ts)는 1,000판을 두어 이김·비김·짐 수가 문서 값(`EXPERT_DUEL_FACTS`)과 같은지 본다.
 *
 * - 판: 미션과 같은 `missionStart`(서로 맞히기·세 자리·1~9·공정 규칙 켬·한 판, 선공은 엔진 씨앗), 컴퓨터 고수, 대국 씨앗도 같은 씨앗
 * - 사람: 첫 물음은 그 규칙에서 가장 작은 수(123), 그 뒤는 ③(모든 수 가운데 평균 남는 후보가 가장 작은 수, 같으면 남은 후보인 수가
 *   있을 때는 그 가운데 가장 작은 수, 없을 때는 가장 작은 수, `strategyGuess`). 답하기·공개는 화면과 같은 `autoAction`
 * - 사람의 비밀 수: 504개 가운데 (씨앗 × 7919) mod 504번째(씨앗마다 고르게 흩어지게 큰 소수를 곱한다)
 */
import { baseballBotFor } from "@game/baseball-ai";
import {
  type Action,
  allNumbers,
  candidatesFor,
  cluesOf,
  commitmentOf,
  type GameEvent,
} from "@game/baseball-engine";

import { LocalMatch } from "@/game/local-match";
import type { MissionStatus } from "@/tutorial/types";

import { baseballKit } from "./kit";
import { strategyGuess } from "./question-quality";
import { autoAction, type SecretBook } from "./secret";
import { BASEBALL_LESSONS, type BaseballScene, missionStart } from "./tutorial";

/** bench가 잰 값(1,000판, 2026-12-13). docs/60 「고수와 겨루기」 세부와 같다 */
export const EXPERT_DUEL_FACTS = {
  games: 1000,
  win: 271,
  draw: 430,
  lose: 299,
} as const;

export type DuelResult = "win" | "draw" | "lose";

const SALT = "0".repeat(32);

/** 「고수와 한 판」 미션 */
export const expertMission = () => {
  const found = BASEBALL_LESSONS.flatMap((l) => l.steps).find(
    (s) => s.kind === "mission" && s.title === "고수와 한 판",
  );
  if (found?.kind !== "mission")
    throw new Error("「고수와 한 판」 미션이 없다");
  return found;
};

/** 씨앗 하나로 미션 판을 ③대로 끝까지 둔다. 판 결과, 미션 판정, 선공을 돌려준다 */
export function playExpertDuel(seed: number): {
  result: DuelResult;
  status: MissionStatus;
  before: MissionStatus;
  starter: number;
} {
  const mission = expertMission();
  const { state, level } = missionStart(
    mission.scenario as BaseballScene,
    seed,
  );
  const all = allNumbers(state.rules);
  const secret = all[(seed * 7919) % all.length] as string;
  const match = new LocalMatch({
    kit: baseballKit,
    rules: state.rules,
    seed,
    humanSeat: 0,
    bot: baseballBotFor(level),
    initialState: state,
  });
  const events: GameEvent[] = [];
  match.subscribe((s) => events.push(...s.events));
  const book: SecretBook = {};
  const before = mission.check({ view: match.current(), events: [] });
  for (let i = 0; i < 60; i++) {
    const view = match.current();
    const d = view.decision;
    if (!d || d.kind === "continue") break;
    let action: Action | null;
    if (d.kind === "commit") {
      book[view.roundNumber] = { secret, salt: SALT };
      action = { type: "commit", hash: commitmentOf(secret, SALT) };
    } else if (d.kind === "guess") {
      const clues = cluesOf(view, 0);
      const guess =
        clues.length === 0
          ? (all[0] as string)
          : strategyGuess(3, candidatesFor(view.rules, clues), all);
      action = { type: "guess", guess };
    } else action = autoAction(view, book);
    if (!action) throw new Error(`${seed}: 할 수 없는 차례 ${d.kind}`);
    const r = match.submit(action);
    if (!r.ok) throw new Error(`${seed}: ${r.error}`);
  }
  const ended = events.find(
    (e): e is Extract<GameEvent, { type: "roundEnded" }> =>
      e.type === "roundEnded",
  );
  if (!ended) throw new Error(`${seed}: 판이 끝나지 않았다`);
  const r = ended.result;
  const result: DuelResult =
    r.kind === "draw" ? "draw" : "seat" in r && r.seat === 0 ? "win" : "lose";
  return {
    result,
    status: mission.check({ view: match.current(), events }),
    before,
    starter: state.starter,
  };
}
