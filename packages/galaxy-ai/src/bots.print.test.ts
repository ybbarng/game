import { createHash } from "node:crypto";

import { boardOfSky, STANDARD_RULES } from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { galaxyExpertBot } from "./bots";
import { playGalaxy } from "./simulate";

/**
 * 고수 판단 지문. 고수 안의 기대 이용료 셈을 배우기가 쓰도록 밖으로 꺼낼 때(docs/60 3절 차례 2)
 * 고수가 고르는 수가 그대로인지 본다. 고수는 온라인 방에서 쓰지 않아(판 게임 방은 중수, docs/07 「컴퓨터 계획 판 번호」)
 * `bot-plan-fixture.ts` 지문에 들지 않으므로 여기에 둔다. 고수 판단을 일부러 바꾸면 이 지문을 새로 재고 까닭을 커밋에 적는다.
 * 씨앗은 고수 넷이 4인 기본 판을 끝까지 두어 정거장을 올리는 판(30판 가운데 열 판쯤만 올린다)에서 골랐다.
 */
const board = boardOfSky("seasons");

function expertPrint(seed: number) {
  const hash = createHash("sha256");
  let builds = 0;
  playGalaxy({
    bots: [0, 1, 2, 3].map(() => galaxyExpertBot),
    rules: STANDARD_RULES,
    seed,
    board,
    onStep: (_before, seat, action) => {
      if (action.type === "build") builds++;
      hash.update(`${seat}:${JSON.stringify(action)}\n`);
    },
  });
  return { seed, print: hash.digest("hex").slice(0, 16), builds };
}

describe("고수 판단 지문", () => {
  it("정해진 판에서 고수 넷이 두는 수가 남긴 지문과 같다(정거장 올리기 결정 포함)", () => {
    expect([2, 3, 12, 13, 17, 19, 22, 27, 28, 29].map(expertPrint)).toEqual([
      { seed: 2, print: "251cc433b80d99fd", builds: 9 },
      { seed: 3, print: "70a0ad854aec9e3b", builds: 9 },
      { seed: 12, print: "864c58406d1814cb", builds: 9 },
      { seed: 13, print: "e92c2cd8646002a4", builds: 9 },
      { seed: 17, print: "457f6cb7b5a6a9fd", builds: 9 },
      { seed: 19, print: "73f30283717f3be0", builds: 9 },
      { seed: 22, print: "d5a867d654c910ed", builds: 9 },
      { seed: 27, print: "f5655c3b499bb54b", builds: 9 },
      { seed: 28, print: "f39561644840b837", builds: 6 },
      { seed: 29, print: "78e94b586faf3d97", builds: 9 },
    ]);
  });
});
