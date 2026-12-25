/** 화투 세 게임을 두 판씩 컴퓨터끼리 두는 표. 다시 계산을 보는 시험이 함께 쓴다 */
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";

import { gostopFair } from "@/gostop/fair";
import { gostopKit } from "@/gostop/kit";
import { minhwatuFair } from "@/minhwatu/fair";
import { minhwatuKit } from "@/minhwatu/kit";
import { nyrongppongFair } from "@/nyrongppong/fair";
import { nyrongppongKit } from "@/nyrongppong/kit";

export const GOSTOP = {
  name: "고스톱",
  kit: gostopKit,
  spec: gostopFair,
  rules: { ...GOSTOP3_RULES, rounds: 2 },
  bot: gostopBeginnerBot,
};
/** 더미를 끝까지 다 쓴다 */
export const MINHWATU = {
  name: "민화투",
  kit: minhwatuKit,
  spec: minhwatuFair,
  rules: { ...MINHWATU_RULES, rounds: 2 },
  bot: minhwatuBeginnerBot,
};
export const NYRONGPPONG = {
  name: "나이롱뽕",
  kit: nyrongppongKit,
  spec: nyrongppongFair,
  rules: { ...NYRONGPPONG_RULES, rounds: 2 },
  bot: nyrongppongBeginnerBot,
};
export const GAMES = [GOSTOP, MINHWATU, NYRONGPPONG];
