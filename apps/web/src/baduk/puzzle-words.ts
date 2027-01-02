/**
 * 바둑 문제 화면의 안내·틀린 수 글 가운데 잡기 첫 수, 패, 수상전, 사활. 잡기의 물음과 둘째 수부터는 `capture-words.ts`,
 * 끝내기는 `endgame-wrong.ts`. 글이 나오는 판마다 참인지는 `puzzle-words.test.ts`가 엔진으로 본다
 */
import { type BadukState, type Board, groupOf } from "@game/baduk-engine";
import {
  type BadukPuzzle,
  type CaptureTheme,
  type KoFightMode,
  LIFE_SHAPE_NAMES,
} from "./puzzles";
import { type RaceWrong, raceProblem } from "./study";

type Life = Extract<BadukPuzzle, { kind: "life" }>;
type Race = Extract<BadukPuzzle, { kind: "race" }>;

/** 잡기 문제 모양마다 보이는 글. `hint`는 첫 수를 틀렸을 때, `follow`는 둘째 수부터의 안내(없으면 `CAPTURE_FOLLOW`) */
export const CAPTURE_TEXT: Record<
  CaptureTheme,
  { hint: string; follow?: string }
> = {
  atari: {
    hint: "단수를 어느 쪽에서 치느냐가 중요해요. 백이 넓은 쪽으로 못 나오게 막아요.",
  },
  ladder: {
    hint: "계속 단수를 치며 몰아요. 백이 뻗을 때마다 활로가 둘을 넘지 않아야 해요.",
  },
  net: {
    hint: "바로 단수를 치면 백이 뻗어 단수에서 벗어나요. 한 칸 떨어져 길을 막아 봐요.",
  },
  snapback: {
    hint: "백 무리에 붙은 빈 자리에 일부러 들어가 봐요. 따이더라도 다시 두면 더 많이 따내요.",
    follow: "같은 자리에 다시 두어 되따내세요.",
  },
  ko: {
    hint: "백 돌 하나를 따내면서 △ 백 돌을 단수로 만드는 자리를 찾아요.",
    follow: "백은 되따내지 못했어요. 이제 따내세요.",
  },
  "long-ladder": {
    hint: "단수를 치면 백은 남은 활로로 뻗어요. 그 자리의 위·아래·왼쪽·오른쪽에 흑 돌이 있어야 뻗어도 활로가 둘뿐이라 다시 단수를 칠 수 있어요.",
  },
  "blocked-net": {
    hint: "두 쪽 단수 모두 축머리에 막혀요. 바로 단수 치지 않고 한 칸 떨어져 백이 나올 길을 막아 봐요.",
  },
  breaker: {
    hint: "단수와 뻗기를 번갈아 둔다고 생각하며 두 쪽 길을 따라가 봐요. 길 위나 바로 옆에 □ 돌이 나오는 쪽은 안 돼요.",
  },
  "throw-in": {
    hint: "바로 단수를 치면 백이 이어 나가요. 백이 이어 나갈 자리에 먼저 한 점을 넣어 봐요.",
  },
  "double-atari": {
    hint: "△ 두 무리의 활로를 하나씩 세어 봐요. 두 무리 모두에 붙은 빈 자리에 두면 둘 다 단수가 돼요.",
    follow: "백이 한쪽을 살렸어요. 남은 쪽을 따내세요.",
  },
  "connect-die": {
    hint: "△ 백 돌의 활로 둘 가운데 한쪽에서 단수를 쳐요. 백이 남은 활로에 두어 이어도, 이어진 무리의 활로가 하나뿐인 쪽을 골라요.",
    follow: "백이 받았어요. 이제 따내세요.",
  },
};

export const CAPTURE_FOLLOW = "계속 몰아 따내세요.";

/** 팻감 쓰기에서 백이 받은 뒤(둘째 수)에 틀렸을 때의 글 */
export const KO_RETAKE_MISS = {
  wrong: "그 수로는 패를 되따내지 못해요.",
  hint: "팻감을 쓰기 전에 × 표시가 있던 자리에 이제 둘 수 있어요. 그곳에 두면 패를 되따내요.",
};

/** 패로 버티기 글. `follow`는 백이 받은 뒤 */
export const KO_FIGHT_TEXT: Record<
  KoFightMode,
  Record<"prompt" | "follow" | "hint" | "solved" | "wrong", string>
> = {
  threat: {
    prompt: "× 자리는 지금 되따낼 수 없어요. 팻감을 쓰세요.",
    follow: "백이 받았어요. 이제 패를 되따내세요.",
    hint: "활로가 둘인 백 돌을 찾아 단수를 쳐요. 백이 받지 않으면 따낼 수 있어야 팻감이에요.",
    solved: "되따냈어요!",
    wrong: "그 수는 팻감이 아니에요.",
  },
  answer: {
    prompt: "백이 팻감을 썼어요. △ 흑 돌을 살려 받으세요.",
    follow: "",
    hint: "△ 흑 돌은 활로가 하나뿐이에요. 그 활로에 두어 이웃 흑 돌과 이어요.",
    solved: "받았어요!",
    wrong: "그 수로는 △ 흑 돌을 잃어요.",
  },
  connect: {
    prompt: "백이 팻감을 썼어요. 받을지, 패를 이을지 골라 두세요.",
    follow: "",
    hint: "△ 흑 돌 수와, 백이 패를 되따내면 잃는 흑 돌 수를 세어 봐요. 잃는 돌이 더 많으면 패를 이어요.",
    solved: "패를 이었어요!",
    wrong: "그 수로는 패를 지고 돌을 더 많이 잃어요.",
  },
};

/** 수상전 글 */
export const RACE_TEXT = {
  prompt: "수상전이에요. △ 백 무리를 먼저 따내세요.",
  solved: "수상전에서 이겼어요!",
  wrong: "그 수로는 백이 먼저 흑 무리를 따내요.",
  hint: "두 무리가 함께 쓰는 공동 공배를 메우면 흑 공배도 줄어요. 백 무리에만 붙은 바깥 공배를 찾아요.",
} as const;

/** 수상전 응용(끝까지 두어 따내기): 백이 받은 뒤에도 흑이 따낼 때까지 둔다 */
export const RACE_APPLY_TEXT = {
  prompt: "수상전을 끝까지 두어 △ 백 무리를 따내세요.",
  follow: "백이 흑 공배를 메웠어요. 계속 두어 △ 백 무리를 따내세요.",
  solved: "수상전을 끝까지 두어 이겼어요!",
  hint: "백이 두면 넓은 빈 곳으로 나가거나 약한 백 돌과 이어지는 자리, 흑이 두면 약한 흑 돌과 이어져 흑 공배가 느는 자리를 먼저 찾아요. 그다음은 메운 돌이 단수가 되지 않는 백의 바깥 공배부터 메우고, 공동 공배는 마지막에 메워요.",
} as const;

/**
 * 유가무가·큰 눈: 먼저 수를 세어 판단하고, 흑이 따내는 판이면 이어서 끝까지 둔다.
 * 백이 더 둘 곳이 없어 쉬는 판이 있어, 그 판의 안내(`passed`)는 쉬었다고 알린다(`eyesFollow`)
 */
export const RACE_EYES_TEXT = {
  judge:
    "흑이 먼저 둘 때 □ 흑 무리와 △ 백 무리의 수를 세고, 누가 먼저 따낼지 골라요.",
  prompt: "판단대로 흑이 먼저 따내요. 끝까지 두어 △ 백 무리를 따내세요.",
  follow: "계속 두어 △ 백 무리를 따내세요.",
  passed: "백이 쉬었어요. 계속 두어 △ 백 무리를 따내세요.",
  solved: "수상전을 끝까지 두어 이겼어요!",
  judged: "수를 바르게 세어 판단했어요!",
} as const;

/** 유가무가·큰 눈에서 백 차례가 지난 뒤의 안내 */
export const eyesFollow = (state: BadukState): string =>
  state.passes > 0 ? RACE_EYES_TEXT.passed : RACE_EYES_TEXT.follow;

/**
 * 유가무가·큰 눈의 도움말. 흑 큰 눈에 백이 들어와 흑이 먼저 단수에 몰린 판에서는 눈 안의 백 돌을 따내는 수만 맞다.
 * 나머지 판의 도움말은 수를 세어 견주라고 하지 않는다. 수가 많아도 지는 자리가 있다(백의 빈 세 칸 눈 끝, 둔 돌이 바로 따이는 자리)
 */
export function eyesHint(puzzle: Race, board: Board): string {
  const { black, white } = raceProblem(puzzle);
  const left = (at: number) => groupOf(board, at).liberties.length;
  return left(black) === 1 && left(white) > 1
    ? "흑 무리가 단수예요. 흑 눈 안에 들어온 백 돌을 먼저 따내요."
    : "△ 백 무리의 공배를 하나씩 메워요. 메울 자리가 여럿이면, 자리마다 흑 돌을 놓았을 때 그 돌의 활로를 세어 봐요. 이어진 흑 돌의 활로도 함께 세고, 가장 많은 자리를 골라요. 내 눈은 메우지 않아요.";
}

/**
 * 수상전 응용의 틀린 수 글: 판정이 돌려준 까닭(`judgeRaceApply`)마다 다르다.
 * 까닭과 읽기 결과가 맞는지는 race-apply-play-suite.ts가 모든 수순에서 본다
 */
export const RACE_APPLY_WRONG: Record<RaceWrong, string> = {
  lose: "그 수로는 백이 먼저 흑 무리를 따내요.",
  noCapture: "그 수는 백 무리의 공배를 메우지 않아요.",
  selfAtari:
    "그 자리를 지금 메우면 메운 흑 돌이 단수가 되어 백이 따낼 수 있어요.",
};

/** 사활에서 틀렸을 때의 글 */
export const LIFE_WRONG: Record<Life["goal"], string> = {
  live: "그 수로는 살 수 없어요.",
  kill: "그 수로는 백이 살아요.",
};

/** 사활의 도움말: 이름 있는 모양, 넓혀서 살기, 좁혀서 잡기, 옥집, 나머지(살기·잡기) */
export function lifeHint(puzzle: Life): string {
  if (puzzle.shape)
    return `${LIFE_SHAPE_NAMES[puzzle.shape]}의 급소를 먼저 차지해요.`;
  if (puzzle.widen)
    return "눈 자리가 좁아요. 판 맨 끝 줄에서 백이 들어올 길목을 먼저 막아요.";
  if (puzzle.narrow)
    return "백이 판 맨 끝 줄에 두면 눈 자리가 넓어져요. 그 길목을 먼저 막아요.";
  if (puzzle.falseEye)
    return "사방이 백 돌로 막힌 빈 자리 둘레를 봐요. 둘레 백 돌이 이어질 자리에 흑이 먼저 둬요.";
  return puzzle.goal === "live"
    ? "눈 자리를 둘로 나누는 곳을 찾아요."
    : "백이 두면 두 눈이 되는 자리(급소)를 먼저 차지해요.";
}
