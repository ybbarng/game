import { YAK_NAMES, type YakKind } from "@game/nyrongppong-engine";
import { hasBatchim } from "@/lib/josa";

/*
 * 화면·해설 글은 손패 벌점(엔진 `handValue`, 자연뽕을 뺀 달 숫자 합)을 「벌점」 한 낱말로 부른다.
 * 배우기 글은 자연뽕을 알린 뒤 「합」이라 부르고, 약 판정의 여섯 장 합(`handSum`)은 「합」 그대로다.
 * 점검: `penalty-text.test.ts`
 */

/** 손패 벌점 꼬리표: 「벌점 3」 */
export function penaltyLabel(value: number): string {
  return `벌점 ${value}`;
}

/** 가져올 차례의 상태 줄. 스톱할 수 있으면 벌점을 보이고, 없으면 그 까닭(벌점)을 말한다 */
export function drawStatus(canStop: boolean, value: number): string {
  if (canStop)
    return `스톱할 수 있어요(${penaltyLabel(value)}). 스톱하거나 한 장 가져오세요.`;
  const ira = hasBatchim(String(value)) ? "이라" : "라";
  return `${penaltyLabel(value)}${ira} 스톱할 수 없어요. 한 장 가져오세요.`;
}

/** 손패가 약이 된 버릴 차례의 상태 줄 */
export function yakStatus(kind: YakKind): string {
  return `약이 됐어요: ${YAK_NAMES[kind]}! 내거나 한 장 버리세요.`;
}
