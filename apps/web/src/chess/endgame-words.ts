/** 기본 엔드게임 연습이 실패했을 때의 글. 판정(`judgeDrill`)이 돌려준 까닭마다 다르다 */
import { obj } from "@/lib/josa";

import {
  type DRILL_GOAL,
  type DrillMiss,
  type EndgamePiece,
  PIECE_WORD,
} from "./endgame";
import { STALEMATE } from "./mate-words";

/** 흑 폰을 막는 연습이 비기거나 기물을 내줬을 때의 방법 도움말 */
const STOP_HINT: Record<"QP" | "RP", string> = {
  QP: "체크하거나 승급 칸을 노려 흑 킹을 폰 앞에 세우고, 그 한 수 동안 내 킹을 데려와요. 흑 킹 바로 옆에는 내 킹이 지킬 때만 퀸을 둬요.",
  RP: "룩으로 흑 킹을 폰에서 자르거나, 내 킹을 승급 칸 쪽으로 데려와 폰 앞을 막아요. 흑 킹 바로 옆에는 내 킹이 지킬 때만 룩을 둬요.",
};

/** 실패한 까닭마다 상태 글과 도움말 */
export function missText(
  miss: DrillMiss | null,
  limit: number,
  goal: (typeof DRILL_GOAL)[keyof typeof DRILL_GOAL],
  piece: EndgamePiece,
): { status: string; hint: string } {
  const word = PIECE_WORD[piece];
  // 흑 폰을 막는 연습(퀸 대 폰·룩 대 폰)은 판정이 같은 함수라 글도 한 갈래로, 기물 이름과 방법 도움말만 단원마다 다르다
  if (
    (piece === "QP" || piece === "RP") &&
    miss !== "limit" &&
    miss !== "stalemate"
  )
    return {
      status:
        miss === "lost"
          ? `흑이 ${obj(word)} 잡을 수 있어요.`
          : miss === "promoted"
            ? "승급한 기물을 바로 잡지도 메이트하지도 못했어요."
            : "흑이 바르게 받으면 폰이 승급해 살아남거나 비기는 판이 됐어요.",
      hint:
        miss === "promoted"
          ? "흑 폰이 승급하면 다음 수에 그 기물을 잡거나 메이트해야 해요."
          : STOP_HINT[piece],
    };
  if (miss === "beaten")
    return {
      status: "흑이 이기는 수가 생겼어요.",
      hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요. 흑이 노리는 칸에는 룩을 두지 않아요.",
    };
  if (miss === "stalemate") return STALEMATE;
  if (miss === "lost" && piece === "BN")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: "흑 킹 바로 옆에는 내 킹이나 다른 기물이 지킬 때만 비숍이나 나이트를 둬요. 하나를 잃으면 남은 기물로는 메이트할 수 없어 비겨요.",
    };
  // 룩 둘은 하나를 잃어도 룩 하나가 남고, 다른 룩이 지켜도 된다
  if (miss === "lost" && piece === "RR")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: "흑 킹 바로 옆에는 내 킹이나 다른 룩이 지킬 때만 룩을 둬요.",
    };
  if (miss === "lost")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: `흑 킹 바로 옆에는 내 킹이 지킬 때만 ${obj(word)} 둬요. 킹 둘만 남으면 비겨요.`,
    };
  if (miss === "limit" && piece === "BN")
    return {
      status: `흑이 가장 오래 버티면 ${limit}수 안에 메이트할 수 없게 됐어요.`,
      hint: "W 기동 수순을 단계마다 차례대로 둬요.",
    };
  if (miss === "draw" && piece === "BN")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: "흑이 바르게 받으면 비숍이나 나이트를 잃거나 메이트할 수 없게 돼요. W 기동 수순을 단계마다 차례대로 둬요.",
    };
  if (miss === "rook")
    return {
      status: "흑이 내 룩을 잡을 수 있어요.",
      hint: "내 수를 둔 뒤 흑 킹이나 흑 룩이 노리는 내 룩을 아무도 지키지 않으면 흑이 잡아요. 룩을 그런 칸으로 옮겼을 때, 킹이 떠나 룩을 지키지 않게 됐을 때, 노림받던 룩을 그대로 두었을 때 모두 그래요. 방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
    };
  if (miss === "draw")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
    };
  return {
    status:
      goal === "queen"
        ? `${limit}수 안에 퀸을 만들지 못했어요.`
        : goal === "win"
          ? `${limit}수 안에 이기는 판을 만들지 못했어요.`
          : goal === "stop"
            ? `${limit}수 안에 폰을 잡거나 메이트하지 못했어요.`
            : `${limit}수 안에 메이트하지 못했어요.`,
    hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
  };
}
