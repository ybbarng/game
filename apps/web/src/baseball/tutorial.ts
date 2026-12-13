import {
  type Action,
  type BaseballScenarioOptions,
  type BaseballState,
  type BaseballView,
  createBaseballScenario,
  createMatch,
  type GameEvent,
  PUZZLE_RULES,
  STANDARD_RULES,
} from "@game/baseball-engine";

import { wa } from "@/lib/josa";
import type { Lesson, MissionContext, MissionStatus } from "@/tutorial/types";
import {
  miscountNotes,
  NINE_EXPLAIN,
  NINE_QUIZZES,
  sceneCount,
  TWO_CLUE_EXPLAIN,
  TWO_CLUE_QUIZZES,
} from "./tutorial-answers";
import { FIRST_EXPLAIN, FIRST_QUIZZES } from "./tutorial-first";
import { OPTIONS_EXPLAIN, OPTIONS_QUIZZES } from "./tutorial-options";
import {
  EVEN_EXPLAIN,
  EVEN_QUIZZES,
  OUTSIDE_EXPLAIN,
  OUTSIDE_QUIZZES,
} from "./tutorial-questions";
import { SCREEN_EXPLAIN, SCREEN_LIMIT } from "./tutorial-screen";
import { WIN_EXPLAIN, WIN_QUIZZES } from "./tutorial-win";
import { WORST_EXPLAIN, WORST_QUIZZES } from "./tutorial-worst";

/** 퍼즐 장면: 컴퓨터 비밀과 이미 물어본 수. 그림에서 비밀을 보일지 정한다 */
export type BaseballPuzzleScene = Omit<BaseballScenarioOptions, "rules"> & {
  /** 설명 그림에서 비밀 수를 보인다(답이 어떻게 나오는지 보여 줄 때) */
  showSecret?: boolean;
  duel?: undefined;
};

/** 서로 맞히기 미션: 정해 둔 장면 없이 이 단계 컴퓨터와 처음부터 한 판(공정 규칙 켬, 선공은 엔진이 씨앗으로 정한다) */
export interface BaseballDuelScene {
  duel: { level: 0 | 1 | 2 };
  secret?: undefined;
  guesses?: undefined;
  showSecret?: undefined;
}

/** 튜토리얼 장면(설명·퀴즈 그림과 미션) */
export type BaseballScene = BaseballPuzzleScene | BaseballDuelScene;

/** 서로 맞히기 미션의 규칙: 세 자리·1~9, 공정 규칙 켬, 한 판 */
export const BASEBALL_DUEL_RULES = STANDARD_RULES;

/**
 * 미션을 여는 판과 컴퓨터 단계. 퍼즐 장면은 그 장면, 장면이 없으면 퍼즐 처음부터(컴퓨터 입문), 서로 맞히기 미션은 그 단계
 * 컴퓨터와 서로 맞히기 처음부터(선공은 `createMatch`가 `seed`로 정한다)
 */
export function missionStart(
  scenario: BaseballScene | null,
  seed: number,
): { state: BaseballState; level: number } {
  if (scenario?.duel)
    return {
      state: createMatch(BASEBALL_DUEL_RULES, seed).state,
      level: scenario.duel.level,
    };
  return {
    state: scenario
      ? createBaseballScenario({ rules: BASEBALL_TUTORIAL_RULES, ...scenario })
      : createMatch(BASEBALL_TUTORIAL_RULES, seed).state,
    level: 0,
  };
}
export type BaseballLesson = Lesson<
  BaseballView,
  GameEvent,
  BaseballScene,
  Action
>;
type Context = MissionContext<BaseballView, GameEvent>;

/** 튜토리얼은 세 자리·1~9 퍼즐로 한다 */
export const BASEBALL_TUTORIAL_RULES = PUZZLE_RULES;

/** 미션에서 내가 물어 답을 받은 것들 */
function myAnswers({ view, events }: Context) {
  return events.filter(
    (e): e is Extract<GameEvent, { type: "answered" }> =>
      e.type === "answered" && e.guesser === view.mySeat,
  );
}

/** `limit`번 안에 맞히면 성공, 그만큼 물어도 못 맞히거나 그만두면 실패 */
function solveWithin(limit: number) {
  return (ctx: Context): MissionStatus => {
    const answers = myAnswers(ctx);
    const digits = ctx.view.rules.digits;
    const hit = answers.findIndex((a) => a.strikes === digits);
    if (hit >= 0) return hit < limit ? "success" : "fail";
    if (answers.length >= limit) return "fail";
    const ended = ctx.events.find((e) => e.type === "roundEnded");
    return ended ? "fail" : null;
  };
}

/**
 * 서로 맞히기 한 판을 지지 않으면(이기거나 비기면) 성공, 지면 실패(판이 끝나기 전에는 아직). 고수와 둘 때 ③대로 두면 이김 27.1%·
 * 비김 43.0%·짐 29.9%(1,000판, `duel-expert.strength.ts`)라, 이기는 것은 대부분 운이고 지지 않음이 셈을 잘 쓰는지에 더 가깝다
 * (2026-12-13 HQ 결정)
 */
export function notLoseDuel({ view, events }: Context): MissionStatus {
  const ended = events.find(
    (e): e is Extract<GameEvent, { type: "roundEnded" }> =>
      e.type === "roundEnded",
  );
  if (!ended) return null;
  const r = ended.result;
  if (r.kind === "draw") return "success";
  return "seat" in r && r.seat === view.mySeat ? "success" : "fail";
}

/** 「고수와 겨루기」 미션의 컴퓨터 단계(고수) */
export const EXPERT_LEVEL = 2;

const guess = (g: string): Action => ({ type: "guess", guess: g });

/** 123에 1S, 456·789에 1B씩, 735는 세 숫자가 다 있다 → 573 하나만 남는다 */
const ONE_LEFT: BaseballPuzzleScene = {
  secret: "573",
  guesses: ["123", "456", "789", "735"],
};

/** 234·678이 아웃이라 1·5·9만 남고, 자리를 두 번 다 틀려 915 하나만 남는다 */
const OUTS: BaseballPuzzleScene = {
  secret: "915",
  guesses: ["234", "678", "159", "591"],
};

/** 1·2·4·5·7·9가 빠지고 3·6·8만 남는다. 638은 셋 다 자리가 틀려 386·863 둘이 남는다 */
const TWO_LEFT: BaseballPuzzleScene = {
  secret: "386",
  guesses: ["124", "579", "638"],
};

/** TWO_LEFT 그림의 남은 후보 수 퀴즈. 개수 보기는 이름 붙은 틀린 셈(`sceneCount`)에서만 나온다 */
const TWO_LEFT_QUIZ = (() => {
  const { left, choices } = sceneCount(TWO_LEFT.secret, TWO_LEFT.guesses ?? []);
  return {
    kind: "quiz" as const,
    question: "그림의 답으로 남는 후보는 몇 개일까요?",
    scene: TWO_LEFT,
    options: choices.values.map((c) => `${c}개`),
    // 개수 보기는 작은 것부터(화면에서 차례를 깨지 않는다)
    ordered: true,
    answer: choices.answer,
    explain: `124와 579가 아웃이라 1·2·4·5·7·9는 없어요. 숫자는 3·6·8 셋만 남으니, 비밀 수의 세 숫자는 3·6·8이에요. 638은 3B라 세 숫자 모두 638과 다른 자리에 있어요. 그러면 후보는 ${left.map((n, i) => (i < left.length - 1 ? wa(`**${n}**`) : `**${n}**`)).join(" ")}만 남아요. ${miscountNotes(choices)}`,
  };
})();

export const BASEBALL_LESSONS: readonly BaseballLesson[] = [
  {
    id: "goal",
    title: "숫자야구는 어떤 게임?",
    summary: "상대가 숨긴 세 자리 수를 묻고 답을 들으며 맞힌다",
    steps: [
      {
        kind: "explain",
        title: "숨긴 수를 맞혀요",
        body: [
          "두 사람이 각자 1~9 가운데 **서로 다른 숫자 세 개**로 된 비밀 수를 정해요. 예를 들어 **382**처럼요(같은 숫자를 두 번 쓰지 않아요).",
          "번갈아 상대 수를 짐작해 **물어보면**, 상대가 얼마나 맞았는지 **답**해 줘요.",
          "상대 수를 **먼저 다 맞히는** 사람이 이겨요.",
        ],
      },
      {
        kind: "explain",
        title: "답은 스트라이크와 볼",
        body: [
          "숫자와 **자리까지 맞으면 스트라이크(S)**, 숫자는 있는데 **자리가 다르면 볼(B)**이에요.",
          "하나도 없으면 **아웃**이에요. 세 자리가 다 맞으면 **3S**, 맞힌 거예요.",
          "그림은 비밀 수가 **382**일 때 **352**를 물은 모습이에요. 3과 2는 자리까지 맞아 **2S**예요.",
        ],
        scene: { secret: "382", guesses: ["352"], showSecret: true },
      },
      {
        kind: "quiz",
        question: "비밀 수가 **123**일 때 **132**를 물으면 답은?",
        options: ["3B", "2S 1B", "1S 2B", "3S"],
        answer: 2,
        explain:
          "1은 자리까지 맞아 **1S**, 3과 2는 숫자만 있고 자리가 달라 **2B**예요.",
      },
      {
        kind: "mission",
        title: "하나 남은 수",
        objective:
          "네 번 물어본 답이 있어요. 네 답이 모두 그대로 나오는 수는 **하나뿐**이에요. 그 수를 물어 맞히세요.",
        hint: "735에 3B니 **7·3·5**가 모두 있어요. 123에 1S였으니 **3은 셋째 자리**예요. 남은 7·5의 자리는 나머지 두 답으로 정해요.",
        scenario: ONE_LEFT,
        check: solveWithin(1),
        success:
          "맞혔어요! 답을 하나씩 모으면 답과 맞는 수가 줄어 결국 하나가 남아요.",
        fail: "아쉬워요. 735의 세 숫자를 쓰되, 123의 1S로 3의 자리를 정해 보세요.",
        solution: [guess("573")],
        mistake: [guess("753")],
      },
    ],
  },
  {
    id: "out",
    title: "아웃으로 숫자 지우기",
    summary:
      "아웃이면 물어본 숫자가 하나도 없다. 나올 수 있는 답 아홉 가지를 하나씩 읽고, 0~9·네 자리로 바꿨을 때 비밀 수가 될 수 있는 수와 답을 센다",
    steps: [
      {
        kind: "explain",
        title: "아웃은 좋은 단서",
        body: [
          "**아웃**은 물어본 세 숫자가 **하나도 없다**는 뜻이에요. 그 숫자들은 지워도 돼요.",
          "숫자가 겹치지 않는 두 수에 모두 아웃이 나오면 1~9 가운데 여섯 개가 빠지고 **세 개만** 남아요. 이제 자리만 찾으면 돼요.",
        ],
        scene: { secret: "915", guesses: ["234", "678"] },
      },
      {
        kind: "quiz",
        question: "234도 아웃, 678도 아웃이에요. 비밀 수에 꼭 있는 숫자는?",
        scene: { secret: "915", guesses: ["234", "678"] },
        options: ["2·4·6", "1·5·9", "3·7·8", "알 수 없다"],
        answer: 1,
        explain:
          "2·3·4·6·7·8이 모두 빠졌으니 남은 **1·5·9**가 세 자리를 채워요.",
      },
      {
        kind: "mission",
        title: "자리 찾기",
        objective:
          "1·5·9만 남았고, 159와 591은 세 숫자 모두 **자리가 틀렸어요**(0S 3B). 맞는 자리를 찾아 한 번에 맞히세요.",
        hint: "1은 첫째·셋째가 아니고, 5는 둘째·첫째가 아니에요. 그러면 **5는 셋째**예요.",
        scenario: OUTS,
        check: solveWithin(1),
        success:
          "맞혔어요! 볼만 나온 수는 숫자마다 갈 수 없는 자리를 알려 줘요.",
        fail: "아쉬워요. 159·591에서 각 숫자가 있었던 자리는 정답 자리가 아니에요.",
        solution: [guess("915")],
        mistake: [guess("195")],
      },
      NINE_EXPLAIN,
      ...NINE_QUIZZES.map((q) => q.quiz),
      OPTIONS_EXPLAIN,
      ...OPTIONS_QUIZZES.map((q) => q.quiz),
    ],
  },
  {
    id: "narrow",
    title: "후보 좁히기",
    summary:
      "남은 후보를 세고, 두 답을 겹쳐 읽어 후보를 좁힌다. 첫 질문 뒤 답마다 남는 후보를 세고, 후보를 고르게 나누는 질문을 고른다",
    steps: [
      {
        kind: "explain",
        title: "남은 후보 세기",
        body: [
          "지금까지 받은 답과 **모두 맞는 수**가 남은 후보예요. 게임 화면 아래에 **후보 수**를 보여 줘요(옵션에서 끌 수 있어요).",
          "후보 가운데 하나를 물으면 **맞힐 수도 있고**, 틀려도 후보가 크게 줄어요.",
        ],
        scene: TWO_LEFT,
      },
      TWO_LEFT_QUIZ,
      {
        kind: "mission",
        title: "둘 중 하나",
        objective: "후보가 **둘** 남았어요. **두 번 안에** 맞히세요.",
        hint: "386이나 863 가운데 하나를 물어요. 틀리면 남은 하나가 정답이에요.",
        scenario: TWO_LEFT,
        check: solveWithin(2),
        success: "맞혔어요! 후보 안에서 물으면 틀려도 다음에 꼭 맞혀요.",
        fail: "후보가 아닌 수를 물으면 맞힐 수 없어요. 386과 863만 물어보세요.",
        solution: [guess("386")],
        mistake: [guess("863"), guess("125")],
      },
      TWO_CLUE_EXPLAIN,
      ...TWO_CLUE_QUIZZES,
      FIRST_EXPLAIN,
      ...FIRST_QUIZZES.map((q) => q.quiz),
      EVEN_EXPLAIN,
      ...EVEN_QUIZZES.map((q) => q.quiz),
    ],
  },
  {
    id: "fair",
    title: "비밀 수와 공정한 답",
    summary:
      "내 수는 내 기기에만, 판 끝에 공개해 답이 정직했는지 확인한다. 기회가 한두 번 남았을 때 맞힐 확률이 가장 큰 수를 고른다",
    steps: [
      {
        kind: "explain",
        title: "서로 맞히기",
        body: [
          "친구나 컴퓨터와 하는 **서로 맞히기**는 둘 다 비밀 수를 정하고 **번갈아** 물어요.",
          "먼저 묻는 사람(**선공**)이 유리하지 않게, 선공이 맞히면 나중에 묻는 사람(**후공**)에게 **한 번 더** 기회를 줘요. 그때 후공도 맞히면 **비겨요**. 이 규칙을 **공정 규칙**이라고 하고, 옵션에서 끌 수 있어요.",
        ],
      },
      {
        kind: "explain",
        title: "방장도 내 수를 몰라요",
        body: [
          "친구와 할 때 게임은 방을 만든 사람(**방장**)의 기기가 돌리지만, 내 비밀 수는 **내 기기에만** 있어요. 방장에게는 수 대신 **약속**이 가요. 약속은 내 수를 나중에 바꿀 수 없게 미리 보내는 값이고, 약속만 봐서는 수를 알 수 없어요.",
          "상대가 물으면 **내 기기가** 스트라이크·볼을 세어 답해요. 직접 셀 필요는 없어요.",
          "판이 끝나면 둘 다 비밀 수를 **공개**해요. 공개한 수가 약속과 맞는지, 그동안의 **모든 답**이 그 수로 계산한 답과 같은지 다시 계산해서, 거짓 답이 있으면 그 자리를 짚고 거짓말한 쪽이 져요.",
        ],
      },
      {
        kind: "quiz",
        question: "친구와 할 때 방장은 내 비밀 수를 언제 알 수 있을까요?",
        options: [
          "게임을 시작하자마자",
          "판이 끝나 내가 공개할 때",
          "내가 답할 때마다",
          "끝까지 모른다",
        ],
        answer: 1,
        explain:
          "판 중에는 약속과 내 답만 가요. 비밀 수는 판 끝 **공개** 때 처음 보여요. 그래야 답이 정직했는지 확인할 수 있어요.",
      },
      {
        kind: "quiz",
        question:
          "공정 규칙에서 선공이 3번째에 맞혔어요. 후공이 3번째 물음에서 맞히면?",
        options: ["선공이 이긴다", "후공이 이긴다", "비긴다", "한 판 더 한다"],
        answer: 2,
        explain:
          "같은 횟수에 둘 다 맞혔으니 **비겨요**. 후공이 못 맞히면 선공이 이겨요.",
      },
      WIN_EXPLAIN,
      ...WIN_QUIZZES.map((q) => q.quiz),
    ],
  },
  {
    id: "real",
    title: "실전",
    summary:
      "컴퓨터의 비밀 수를 처음부터 맞힌다. 후보 밖의 수가 더 좋은 질문일 때와, 운 나쁠 때 가장 적게 남는 질문을 알아보고, 화면의 후보 수와 메모로 셈을 덜고, 컴퓨터 고수와 서로 맞히기 한 판을 겨룬다",
    steps: [
      {
        kind: "explain",
        title: "맞히는 순서",
        body: [
          "처음에는 겹치지 않게 **123, 456**처럼 물어 어떤 숫자가 있는지 알아봐요.",
          "**아웃**이 나온 숫자는 지우고, **볼**은 자리를 바꿔 보고, **스트라이크**는 자리를 지켜요.",
          "후보가 줄면 후보 가운데 하나를 물어요.",
          "123과 456을 먼저 묻고, 그다음부터 남은 후보 가운데 가장 작은 수를 차례로 물으면 비밀 수가 무엇이든 **7번** 안에 맞혀요. 평균은 4.8번이에요.",
        ],
      },
      {
        kind: "mission",
        title: "열 번 안에",
        objective: "컴퓨터가 숨긴 세 자리 수를 **열 번 안에** 맞히세요.",
        hint: "지금까지 받은 답과 모두 맞는 수만 물어요.",
        scenario: null,
        check: solveWithin(10),
        success:
          "맞혔어요! 이어서 후보가 아닌 수를 묻는 편이 더 나을 때를 알아봐요.",
        fail: "아쉬워요. 아웃·볼·스트라이크를 하나씩 따져 후보를 좁혀 다시 해 봐요.",
      },
      OUTSIDE_EXPLAIN,
      ...OUTSIDE_QUIZZES.map((q) => q.quiz),
      WORST_EXPLAIN,
      ...WORST_QUIZZES.map((q) => q.quiz),
      SCREEN_EXPLAIN,
      {
        kind: "mission",
        title: `${SCREEN_LIMIT}번 안에`,
        objective: `컴퓨터가 숨긴 세 자리 수를 **${SCREEN_LIMIT}번 안에** 맞히세요.`,
        hint: "남은 후보 수를 보며 묻고, 아웃이 나온 숫자는 메모로 빨간 줄을 그어 두세요.",
        scenario: null,
        check: solveWithin(SCREEN_LIMIT),
        success:
          "맞혔어요! 후보 수와 메모로 셈을 덜면 적은 횟수로 맞힐 수 있어요.",
        fail: "아쉬워요. 후보가 많을 때는 후보가 아닌 수라도 답이 고르게 나뉘는 수를 물어 다시 해 봐요.",
      },
      {
        kind: "mission",
        title: "고수와 한 판",
        objective:
          "컴퓨터 **고수**와 서로 맞히기 한 판을 해요. 먼저 내 비밀 수를 정해요. 공정 규칙이 켜져 있고, 누가 먼저 물을지는 무작위로 정해져요. 지지 않으면, 곧 이기거나 비기면 성공이에요.",
        hint: "후보가 많을 때는 답이 고르게 나뉘는 수를, 기회가 한두 번 남았을 때는 맞힐 확률이 가장 큰 수를 물어요.",
        scenario: { duel: { level: EXPERT_LEVEL } },
        check: notLoseDuel,
        success: "고수에게 지지 않았어요!",
        fail: "고수에게 졌어요. 다시 해 봐요.",
      },
    ],
  },
];
