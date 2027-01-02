/**
 * 「이 판에서 좋은 수는?」(`pick`)에서 틀린 수의 글과 도움말. 판마다 참인지는 `study-good.test.ts`가 엔진으로 본다
 */
import type { OmokPuzzle } from "./puzzles";

type Pick = Extract<OmokPuzzle, { kind: "pick" }>;

export const PICK_WRONG: Record<Pick["reason"], string> = {
  opening: "그 자리는 흑이 이긴다고 알려진 모양(화월·포월)이 아니에요.",
  build: "그 수는 백 열린 셋을 못 막거나, 막아도 흑 열린 셋이 생기지 않아요.",
  stop: "그 수로는 이기지도, 백의 열린 셋을 막지도 못해요.",
};

/** 틀렸을 때의 도움말. 묶음의 도움말이면 null */
export const pickHint = (puzzle: Pick): string | null =>
  puzzle.reason === "stop"
    ? "이 판에는 흑이 넷으로 몰아 이기는 길이 없어요. 백 돌 셋이 나란하고 양쪽 끝이 빈 줄을 찾아 막아요."
    : null;
