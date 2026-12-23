// @vitest-environment node
// 다시 보기 해설을 워커에서 셈한 답과 화면 스레드에서 셈한 답이 같은지 게임마다 본다. 워커가 없는 기기에서도 같은
// 기록에 같은 평가가 나와야 한다
import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { MATGO_RULES } from "@game/gostop-engine";
import { WINDOWS_RULES } from "@game/hearts-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { presetRules } from "@game/mighty-engine";
import { STANDARD_RULES as MINHWATU } from "@game/minhwatu-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { badukKit } from "@/baduk/kit";
import { baseballKit } from "@/baseball/kit";
import { chessKit } from "@/chess/kit";
import { mightyKit } from "@/game/mighty-kit";
import { GAMES } from "@/games/registry";
import { gostopKit } from "@/gostop/kit";
import { heartsKit } from "@/hearts/kit";
import { janggiKit } from "@/janggi/kit";
import type { JobReply } from "@/lib/job-worker";
import { minhwatuKit } from "@/minhwatu/kit";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { omokKit } from "@/omok/kit";
import { onecardKit } from "@/onecard/kit";
import { yutKit } from "@/yut/kit";

import { replayArchive } from "./replay";
import { type AnyKit, CARD_REPLAY_GAMES } from "./replay-table";
import { type AnyGameKit, soloArchive } from "./solo-archive-fixture";
import { reviewStep, type StepReview, type StepReviewJob } from "./step-review";

const NAMES = ["나", "민준", "서연", "도윤", "하은", "지호", "수아"];

/** 게임마다 규칙과, 해설을 볼 걸음까지 둘 내 행동 수 */
const CASES: Record<string, { kit: unknown; rules: unknown; steps: number }> = {
  mighty: { kit: mightyKit, rules: presetRules("standard5"), steps: 6 },
  hearts: { kit: heartsKit, rules: WINDOWS_RULES, steps: 6 },
  onecard: { kit: onecardKit, rules: STANDARD_ONECARD_RULES, steps: 6 },
  chess: { kit: chessKit, rules: CHESS, steps: 6 },
  janggi: { kit: janggiKit, rules: JANGGI, steps: 6 },
  baduk: { kit: badukKit, rules: BADUK, steps: 15 },
  omok: { kit: omokKit, rules: OMOK, steps: 6 },
  gostop: { kit: gostopKit, rules: MATGO_RULES, steps: 6 },
  minhwatu: { kit: minhwatuKit, rules: MINHWATU, steps: 6 },
  nyrongppong: { kit: nyrongppongKit, rules: NYRONGPPONG, steps: 6 },
  baseball: { kit: baseballKit, rules: BASEBALL, steps: 4 },
  yut: { kit: yutKit, rules: YUT, steps: 6 },
};

/** 다시 보기 해설을 워커에 맡기지 않는 게임: 별 따기·큐브는 이 다시 보기가 없고, 은하는 사건 글만 모아 가볍다 */
const WITHOUT = ["stardraw", "cube", "galaxy"];

/** 워커 파일을 그대로 불러와 메시지를 주고받는다. 오가는 값은 실제 워커처럼 복사한다 */
const scope: {
  onmessage?: (event: { data: unknown }) => Promise<void>;
  postMessage: (reply: unknown) => void;
} = { postMessage: () => {} };

async function askWorker(job: StepReviewJob): Promise<JobReply<StepReview>> {
  let reply: unknown;
  scope.postMessage = (value) => {
    reply = structuredClone(value);
  };
  await scope.onmessage?.({ data: structuredClone({ ...job, id: 1 }) });
  return reply as JobReply<StepReview>;
}

describe("다시 보기 해설을 워커에서 셈하기", () => {
  beforeAll(async () => {
    vi.stubGlobal("self", scope);
    await import("./step-review-worker");
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("시험하는 게임은 다시 보기가 있는 모든 게임이다", () => {
    const ids = GAMES.map((g) => g.id).filter((id) => !WITHOUT.includes(id));
    expect(Object.keys(CASES).sort()).toEqual([...ids].sort());
  });

  for (const [game, { kit: anyKit, rules, steps }] of Object.entries(CASES))
    it(`${game}: 워커의 답이 화면 스레드의 답과 같다`, async () => {
      const kit = anyKit as AnyKit & AnyGameKit;
      const bot = kit.botFor?.(0);
      if (!bot) throw new Error(`${game}에 컴퓨터가 없다`);
      const archive = soloArchive({ game, kit, rules, seed: 1, bot, steps });
      const { states } = replayArchive(kit, archive);
      // 고수의 셈이 드는 마지막 걸음을 본다(평가가 붙거나, 평가가 없는 원카드는 고수의 수가 나온다)
      for (let index = archive.log.length - 1; index >= 0; index--) {
        const job: StepReviewJob = {
          game: kit.id,
          state: states[index],
          next: archive.log[index] as StepReviewJob["next"],
          after: states[index + 1] ?? null,
          index,
          names: NAMES,
          board: CARD_REPLAY_GAMES.includes(game),
        };
        const here = reviewStep(kit, job);
        if (!here.commentary?.verdict && !here.expert) continue;
        expect(await askWorker(job)).toEqual({ id: 1, ...here });
        return;
      }
      throw new Error("고수의 셈이 드는 걸음이 없다");
    });

  it("모르는 게임이면 오류로 답한다(화면 스레드가 이어서 셈한다)", async () => {
    const job = { game: "없는-게임" } as StepReviewJob;
    expect(await askWorker(job)).toMatchObject({
      id: 1,
      error: expect.stringContaining("모르는 게임"),
    });
  });
});
