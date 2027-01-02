/** 기본 엔드게임 연습이 실패했을 때의 글. 판정(`judgeDrill`)이 돌려준 까닭마다 다르다 */
import { obj, topic } from "@/lib/josa";

import {
  type DRILL_GOAL,
  type DrillMiss,
  type EndgamePiece,
  PIECE_WORD,
} from "./endgame";
import { STALEMATE } from "./mate-words";

/** 위에서부터 차례로 보는 방법이 있는 연습의 도움말 */
const METHOD_HINT = "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.";

/** 비숍과 나이트 연습은 수순의 1단계에서도, 가운데 단계에서도 시작한다. 「다시 하기」는 늘 시작 판으로 돌아간다 */
const LINE_HINT =
  "시작 판이 수순의 몇 단계인지 찾고, 거기서부터 차례대로 둬요.";

/** 흑 폰을 막는 연습이 비기거나 정해진 수를 넘겼을 때의 방법 도움말. 두 단원의 방법은 1번부터 차례로 보는 것이 아니다 */
const STOP_HINT: Record<"QP" | "RP", string> = {
  QP: "퀸으로 체크하며 다가가요. 폰이 승급한 기물로 가로막을 수 있는 체크는 피해요. 체크가 아닌 수나 내 킹을 데려오는 수는, 흑 킹이 승급 칸에 서 있거나 흑이 승급해도 그 기물을 되잡히지 않고 잡을 수 있을 때만 둬요. 스테일메이트가 되지 않는지도 봐요.",
  RP: "룩이 흑 킹을 폰에서 잘랐으면 내 킹만 폰 쪽으로 데려가요. 자르지 못했으면 내 킹을 승급 칸 쪽으로 데려와 폰 앞을 막아요. 막기 전에 폰이 승급 칸 바로 앞까지 오면, 룩을 폰 뒤로 옮겨 승급한 기물을 잡아요. 막은 뒤에는 룩으로 흑 킹을 밀어내고, 룩이 잡히지 않는지 보고 폰을 잡아요.",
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
  if ((piece === "QP" || piece === "RP") && miss !== "stalemate") {
    if (miss === "lost")
      return {
        status: `흑이 ${obj(word)} 잡을 수 있어요.`,
        hint: `흑 킹 바로 옆의 ${topic(word)} 내 킹이 지켜야 안전해요. 흑 폰이나 승급한 기물이 노리는 ${topic(word)} 내 킹이 지켜도 잡혀요. ${obj(word)} 잃으면 이길 수 없어요.`,
      };
    if (miss === "promoted")
      return {
        status: "승급한 기물을 바로 잡지도 메이트하지도 못했어요.",
        hint: "흑 폰이 승급하면 다음 수에 그 기물을 잡거나 메이트해야 해요.",
      };
    return {
      status:
        miss === "limit"
          ? `${limit}수 안에 폰을 잡거나 메이트하지 못했어요.`
          : "흑이 바르게 받으면 폰이 승급해 살아남거나 비기는 판이 됐어요.",
      hint: STOP_HINT[piece],
    };
  }
  // 방법에는 룩을 바꾸려고 흑이 노리는 칸에서 잡는 수도 있어, 룩을 둘 칸은 방법의 단계에 맡긴다
  if (miss === "beaten")
    return { status: "흑이 이기는 수가 생겼어요.", hint: METHOD_HINT };
  if (miss === "stalemate") return STALEMATE;
  if (miss === "lost" && piece === "BN")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: "흑 킹 바로 옆의 비숍이나 나이트는 내 킹이나 다른 기물이 지켜야 안전해요. 하나를 잃으면 남은 기물로는 메이트할 수 없어 비겨요.",
    };
  // 룩 둘은 하나를 잃어도 룩 하나가 남고, 다른 룩이 지켜도 된다
  if (miss === "lost" && piece === "RR")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: "흑 킹 바로 옆의 룩은 내 킹이나 다른 룩이 지켜야 안전해요.",
    };
  if (miss === "lost")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: `흑 킹 바로 옆의 ${topic(word)} 내 킹이 지켜야 안전해요.${piece === "P" ? " 퀸이 된 뒤에도 같아요." : ""} 킹 둘만 남으면 비겨요.`,
    };
  if (miss === "limit" && piece === "BN")
    return {
      status: `흑이 가장 오래 버티면 ${limit}수 안에 메이트할 수 없게 됐어요.`,
      hint: LINE_HINT,
    };
  if (miss === "draw" && piece === "BN")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: `흑이 바르게 받으면 비숍이나 나이트를 잃거나 메이트할 수 없게 돼요. ${LINE_HINT}`,
    };
  if (miss === "rook")
    return {
      status: "흑이 내 룩을 잡을 수 있어요.",
      hint: `흑 킹이나 흑 룩이 노리는 내 룩은 내 킹이나 폰이 지켜야 안전해요. 룩을 옮길 때도, 킹을 옮길 때도 봐요. ${METHOD_HINT}`,
    };
  if (miss === "draw")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: METHOD_HINT,
    };
  return {
    status:
      goal === "queen"
        ? `${limit}수 안에 퀸을 만들지 못했어요.`
        : goal === "win"
          ? `${limit}수 안에 이기는 판을 만들지 못했어요.`
          : `${limit}수 안에 메이트하지 못했어요.`,
    hint: METHOD_HINT,
  };
}
