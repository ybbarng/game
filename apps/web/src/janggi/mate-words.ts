/**
 * 외통 문제의 안내와 틀린 수 글. 남은 수(지금 둘 수를 넣어 센다)마다 맞는 말이 달라 한곳에 둔다.
 * 판마다 참인지는 mate-words.test.ts가 엔진으로 본다
 */
import { type Board, kingsFacing } from "@game/janggi-engine";

import { CALLED, choLead, FACING, scoreLine, type WrongText } from "./bikjang";

/** 외통까지 남은 수를 말로 */
const COUNT: Record<number, string> = { 2: "두 수", 3: "세 수" };

/** 외통 문제의 안내. `at`은 지금까지 둔 내 수 */
export function matePrompt(mateIn: number, at: number): string {
  const left = mateIn - at;
  if (mateIn === 1) return "한 수로 외통을 만드세요.";
  if (left === 1) return "이제 외통을 만드세요.";
  return at === 0
    ? `${COUNT[left]} 만에 외통: 첫 수를 두세요.`
    : `외통까지 ${COUNT[left]} 남았어요.`;
}

/**
 * 외통 문제의 틀린 수 글과 도움말. `after`는 그 수를 둔 판, `at`은 그 앞에 둔 내 수, `behind`는 점수로 뒤진 묶음.
 * 앞 수는 장군인 문제도 아닌 문제도 있다. 어느 쪽인지 드러나지 않게 도움말을 똑같이 둔다
 */
export function mateWrong(
  mateIn: number,
  at: number,
  after: Board,
  behind: boolean,
): WrongText {
  const left = mateIn - at;
  const wrong =
    left === 1
      ? "외통이 아니에요."
      : `그 수로는 ${at > 0 ? "남은 " : ""}${COUNT[left]} 안에 외통할 수 없어요.`;
  // 빅장이 되면 판이 점수로 끝난다
  if (kingsFacing(after))
    return choLead(after) > 0
      ? {
          wrong,
          wrongHint: `빅장이 되어 점수로는 이겨요. 하지만 여기서는 외통으로 이기는 수를 찾아요. ${FACING}`,
        }
      : {
          wrong: CALLED,
          wrongHint: `${FACING} ${scoreLine(after)} 빅장이 되지 않게 두면서 외통을 찾아요.`,
        };
  if (left === 1)
    return {
      wrong,
      wrongHint:
        "장군을 부르면서, 한이 궁을 피할 수도, 장군이 오는 길을 끊을 수도, 장군 부른 기물을 잡을 수도 없는 수를 찾아요.",
    };
  const next = left === 2 ? "다음 수에" : `그다음 ${COUNT[left - 1]} 안에`;
  // 한이 쉬는 답에만 외통이 되지 않는 틀린 수가 있어, 쉬기도 답으로 세라고 알린다
  const replies =
    "수를 두기 전에 한이 둘 수 있는 답을 하나씩 떠올려요. 장군이 아니면 한은 쉴 수도 있어요. 어느 답에도";
  return {
    wrong,
    wrongHint: behind
      ? `${replies} ${next} 외통할 수 있고, 한이 빅장을 부를 수 없어야 해요.`
      : `${replies} ${next} 외통할 수 있어야 해요. 장군을 부르는 수와 부르지 않는 수를 모두 봐요.`,
  };
}
