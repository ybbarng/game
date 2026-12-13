/*
 * 숫자야구 배우기 중급 「남은 후보 화면 쓰기」(docs/60-curriculum-baseball.md 2절 중급, 3절 차례 5).
 * 새 단원 이름을 사용자가 아직 정하지 않아 「실전」(real) 단원 끝, 「평균과 최악」 뒤에 넣는다(실전 미션과 같은 「처음부터 한 판」
 * 틀이고, 바로 앞 설명이 모든 수 가운데 평균 남는 후보가 가장 작은 수를 차례로 물을 때 가장 많이 걸리는 횟수를 알린다).
 *
 * 미션 횟수는 그 고르는 법(1절 표 ③)으로 비밀 수 504개를 모두 풀어 가장 많이 걸린 횟수다(`STRATEGY_FACTS`, 시험이
 * `solveAll`로 다시 잰다). 화면 기능(후보 수 표시, 숫자 패드 메모)은 docs/34 2절에 있고, 글의 이름은 화면 글과 같다.
 */
import { allNumbers } from "@game/baseball-engine";

import { obj, ro } from "@/lib/josa";

import type { BaseballLesson } from "./tutorial";
import { STRATEGY_FACTS } from "./tutorial-worst";

type Step = BaseballLesson["steps"][number];

/** 미션 횟수: ③대로 물으면 어떤 비밀 수든 이만큼 안에 맞힌다 */
export const SCREEN_LIMIT = STRATEGY_FACTS.average.max;

/** 옵션의 후보 수 스위치 이름(`BaseballApp.tsx`의 옵션 화면과 같은 글) */
export const HINT_SWITCH = "지금까지 답과 맞는 후보 수 보이기";
/** 숫자 패드 메모 스위치 이름(`parts.tsx` `NumberPad`와 같은 글) */
export const MEMO_SWITCH = "✎ 메모";

export const SCREEN_EXPLAIN: Step = {
  kind: "explain",
  title: "남은 후보 화면 쓰기",
  body: [
    "답을 받을 때마다 남은 후보를 손으로 다 세기는 어려워요. 게임 화면이 그 셈을 두 가지로 도와줘요.",
    `**남은 후보 수**: 「나」 칸의 「남은 후보 n개」가 지금까지 받은 답과 모두 맞는 수가 몇 개인지 알려 줘요. 숫자야구 첫 화면 「옵션」의 ${ro(`「${HINT_SWITCH}」`)} 켜고 끄고, 처음에는 켜져 있어요. 물을 수를 넣기 전에 후보가 얼마나 남았는지 봐요.`,
    `**숫자 메모**: 숫자 패드 아래 ${obj(`「${MEMO_SWITCH}」`)} 켜고 숫자를 누르면 그 숫자에 표시가 붙어요. 한 번 누르면 빨간 줄(비밀 수에 없는 숫자), 두 번 누르면 초록 점(있는 숫자), 세 번 누르면 표시가 지워져요. 메모를 끄면 다시 수를 넣어요.`,
    "아웃이 나온 숫자는 빨간 줄로, 있다고 알게 된 숫자는 초록 점으로 표시해 두면 다음 수를 고를 때 빨간 줄을 그은 숫자를 다시 따지지 않아도 돼요.",
    `물을 수를 잘 고르면 어떤 비밀 수든 **${SCREEN_LIMIT}번** 안에 맞혀요. 모든 수 가운데 평균 남는 후보가 가장 작은 수를 차례로 물으면(그런 수가 여럿이면 남은 후보인 수가 있을 때는 그 가운데 가장 작은 수, 없을 때는 가장 작은 수를 골라요) 비밀 수 ${allNumbers({ digits: 3, zero: false }).length}개를 모두 ${SCREEN_LIMIT}번 안에 맞혀요. 남은 후보 수와 메모로 셈을 덜며 ${SCREEN_LIMIT}번 안에 맞혀 봐요.`,
  ],
};
