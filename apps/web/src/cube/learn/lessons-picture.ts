// 「센터 방향 맞추기」 강(그림 큐브, docs/55 3절 6번, docs/47 16-50). 조각을 다 맞춘 그림 3×3에서 돌아간 센터 블럭을
// 공식 셋으로 바로 세운다. 경우와 공식의 원본은 picture-path.ts이고, 해 보기의 모범 답은 그 규칙이 같은 상황에서 내는
// 수다(picture-lessons.test.ts). 강 안의 큐브는 모두 센터 블럭에 무늬를 그린다(`Lesson.picture`).
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { centerTwistAlgorithm } from "@game/cube-scramble";

import { setupFor } from "./notation";
import {
  ADJ_BLOCK,
  CENTER_ADJACENT,
  CENTER_HALF,
  CENTER_OPPOSITE,
  centerRuleMoves,
  HALF_BLOCK,
  SWAP_LAYERS,
} from "./picture-path";
import { PICTURE_LESSON } from "./solve-map";
import type { Course, Lesson } from "./types";

const reps = (alg: string, k: number) =>
  Array.from({ length: k }, () => alg).join(" ");

/** 해 보기 상황: 조각은 맞고 센터만 `turns`(시계 방향 90° 횟수, U R F D L B)만큼 돈 큐브 */
export const TRY_OPPOSITE = centerTwistAlgorithm([1, 0, 2, 3, 0, 0]);
export const TRY_ADJACENT = centerTwistAlgorithm([0, 1, 1, 0, 0, 2]);

/** 그 상황에서 강 규칙이 치는 수(해 보기 모범 답) */
export const ruleAnswer = (setup: string) =>
  centerRuleMoves(applyMoves(3, solvedCube(3), parseMoves(3, setup))).join(" ");

const centers: Lesson = {
  id: PICTURE_LESSON,
  size: 3,
  title: "센터 방향 맞추기",
  picture: true,
  summary:
    "센터 블럭에 화살표가 그려진 큐브를 끝까지 맞춰요. 조각을 다 맞춘 뒤 돌아간 센터 블럭을 공식 셋으로 바로 세워요.",
  steps: [
    {
      kind: "look",
      body: "센터 블럭마다 화살표가 그려진 큐브를 맞춰 봐요. 이런 큐브를 「그림 큐브」라고 불러요. 그림 큐브는 조각이 모두 제자리여도 센터 블럭이 돌아가 있으면 다 맞은 것이 아니에요. 센터 블럭의 화살표가 어느 쪽을 가리키는지를 「센터 방향」이라고 불러요. 다 맞은 그림 큐브에서는 옆 네 면의 화살표가 모두 흰 면 쪽을, 흰 면의 화살표는 파란 면 쪽을, 노란 면의 화살표는 초록 면 쪽을 가리켜요. 큐브를 돌려 여섯 화살표를 살펴보세요.",
    },
    {
      kind: "demo",
      body: "면을 돌리면 그 면의 센터 블럭도 함께 돌아요. 화살표가 없는 큐브에서는 센터 블럭이 한 가지 색이라 보이지 않던 움직임이에요. 윗면을 네 번 돌리면 흰 면 화살표도 한 바퀴 돌아 제자리로 와요.",
      alg: "U U U U",
    },
    {
      kind: "quiz",
      body: "세 큐브 모두 조각은 제자리예요. 화살표만 보고 골라 보세요.",
      quiz: {
        question: "센터 방향까지 다 맞은 큐브는 어느 것일까요?",
        choices: ["첫째", "둘째", "셋째"],
        answer: 0,
        why: "첫째예요. 둘째는 초록 면 화살표가 반 바퀴 돌아 노란 면 쪽을 가리키고, 셋째는 흰 면과 초록 면 화살표가 옆으로 돌아 있어요.",
        // 둘째: 앞면(초록) 센터만 반 바퀴(작은 그림에서 잘 보이는 앞면으로, 큐브를 돌려 쥐고 친 뒤 되돌린다)
        pictures: [
          { alg: "" },
          { alg: `x ${CENTER_HALF} x'` },
          { alg: CENTER_ADJACENT },
        ],
      },
    },
    {
      kind: "quiz",
      body: "조각을 다 맞춘 뒤 돌아가 있을 수 있는 센터 방향에는 규칙이 하나 있어요.",
      quiz: {
        question: "센터 블럭 하나만 90° 돌아 있는 그림 큐브가 있을까요?",
        choices: ["있어요.", "없어요."],
        answer: 1,
        why: "없어요. 조각이 모두 제자리면, 센터 블럭이 돌아간 양을 모두 더한 값은 늘 반 바퀴(180°)의 배수예요. 그래서 90° 돈 센터 블럭은 둘, 넷, 여섯처럼 늘 짝수로 나와요. 반 바퀴 돈 센터 블럭은 하나만 있어도 돼요.",
      },
    },
    {
      kind: "demo",
      body: "흰 면 화살표만 반 바퀴 돌아 있어요. 돌아간 센터 블럭이 위에 오게 쥐고, 여섯 수 R L U2 R' L' U를 두 번 쳐요. 여섯 수를 한 번 치면 조각 몇 개가 흐트러지지만, 같은 여섯 수를 한 번 더 치면 조각은 모두 제자리로 돌아와요. U2는 윗면을 두 번 돌리는 것이라 여섯 수에 윗면이 세 번 돌아요. 두 번 치면 여섯 번, 한 바퀴 반이에요. 그래서 흰 면 센터 블럭만 반 바퀴 돌아 바로 서요.",
      setup: { alg: setupFor(CENTER_HALF) },
      alg: CENTER_HALF,
      chunks: [
        {
          moves: HALF_BLOCK,
          says: "오른쪽 층과 왼쪽 층을 돌리고, 윗면 반 바퀴, 두 층을 되돌리고, 윗면 한 번이에요. 조각 몇 개가 흐트러져요.",
        },
        {
          moves: HALF_BLOCK,
          says: "같은 여섯 수를 한 번 더 쳐요. 흐트러진 조각은 돌아오고 흰 면 센터 블럭만 반 바퀴 돌아 바로 서요.",
        },
      ],
    },
    {
      kind: "turn",
      body: "직접 쳐 보세요. 반 바퀴 돈 센터 블럭이 다른 면에 있으면 그 면이 위에 오게 쥐고 같은 공식을 쳐요.",
      setup: { alg: setupFor(CENTER_HALF) },
      alg: CENTER_HALF,
      passedText: "흰 면 화살표가 파란 면 쪽으로 돌아왔어요.",
    },
    {
      kind: "demo",
      body: "흰 면과 노란 면 센터 블럭이 90°씩 돌아 있어요. 돌아간 방향은 그 면을 바깥에서 볼 때로 말해요. 흰 면은 시계 반대 방향으로, 노란 면은 시계 방향으로 돌아 있어요. 맞은편 두 센터 블럭은 R L' F2 B2 R L' U R L' F2 B2 R L' D'로 맞춰요. 같은 여섯 수가 두 번 나와요. 이 여섯 수는 두 번 이어 치면 제자리예요. 그 사이에 U를 끼우면 조각만 보면 아랫면을 시계 방향으로 한 번(D) 돌린 것과 같아져요.",
      setup: { alg: setupFor(CENTER_OPPOSITE) },
      alg: CENTER_OPPOSITE,
      chunks: [
        {
          moves: SWAP_LAYERS,
          says: "여섯 수로 조각을 흐트러뜨려요. 윗면과 아랫면은 돌리지 않아 흰 면과 노란 면 센터 블럭은 그대로예요.",
        },
        {
          moves: "U",
          says: "윗면을 시계 방향으로 한 번 돌려요. 흰 면 센터 블럭도 함께 돌아요.",
        },
        {
          moves: SWAP_LAYERS,
          says: "같은 여섯 수를 한 번 더 쳐요. 조각만 보면 아랫면을 시계 방향으로 한 번(D) 돌린 것과 같아요. 흰 면 센터 블럭은 U로 돌아 바로 섰어요.",
        },
        {
          moves: "D'",
          says: "아랫면을 되돌려 조각을 맞춰요. 노란 면 센터 블럭이 시계 반대 방향으로 돌아 바로 서요.",
        },
      ],
    },
    {
      kind: "turn",
      body: "직접 쳐 보세요. 흰 면 센터 블럭을 시계 반대 방향으로 돌려야 하면 가운데 U를 U'로, 마지막 D'를 D로 바꿔 쳐요.",
      setup: { alg: setupFor(CENTER_OPPOSITE) },
      alg: CENTER_OPPOSITE,
      passedText: "흰 면과 노란 면 화살표가 함께 바로 섰어요.",
    },
    {
      kind: "demo",
      body: "이웃한 두 면, 흰 면과 초록 면 센터 블럭이 90°씩 돌아 있어요. 이웃한 두 센터 블럭은 하나를 위에, 다른 하나를 앞에 오게 쥐고 네 수 M' U M U'를 다섯 번 쳐요. M은 L과 R 사이의 가운데 세로 층을 L과 같은 쪽으로 한 번 돌리는 수이고, M'는 그 거꾸로예요. 네 수를 다섯 번 되풀이하면 조각은 모두 제자리로 돌아오고, 윗면 센터 블럭은 시계 반대 방향으로, 앞면 센터 블럭은 시계 방향으로 90°씩 돌아요. 그래서 돌아가 있던 두 센터 블럭이 바로 서요.",
      setup: { alg: setupFor(CENTER_ADJACENT) },
      alg: CENTER_ADJACENT,
      chunks: [
        {
          moves: ADJ_BLOCK,
          says: "가운데 세로 층을 올리고(M'), 윗면을 돌리고, 가운데 세로 층을 내리고(M), 윗면을 되돌려요. 조각 몇 개가 자리를 바꿔요.",
        },
        {
          moves: reps(ADJ_BLOCK, 4),
          says: "같은 네 수를 네 번 더, 모두 다섯 번이에요. 조각은 제자리로 돌아오고 두 센터 블럭만 90°씩 돌아 바로 서요.",
        },
      ],
    },
    {
      kind: "turn",
      body: "직접 쳐 보세요. 윗면 센터 블럭을 시계 방향으로 돌려야 하면 U와 U'를 바꿔 M' U' M U를 다섯 번 쳐요.",
      setup: { alg: setupFor(CENTER_ADJACENT) },
      alg: CENTER_ADJACENT,
      passedText: "흰 면과 초록 면 화살표가 함께 바로 섰어요.",
    },
    {
      kind: "try",
      body: "이제 센터 방향을 차례대로 맞춰요. 돌릴 방향은 화살표가 가리켜야 할 쪽(옆 네 면은 흰 면, 흰 면은 파란 면, 노란 면은 초록 면)으로 가는 방향이에요. 첫째, 90° 돈 센터 블럭이 있으면 그중 하나가 위에 오게 쥐어요. 90° 돈 다른 센터 블럭이 옆에 있으면 그 면이 앞에 오게 쥐어요. 위 센터 블럭을 시계 반대 방향으로 돌려야 하면 M' U M U'를, 시계 방향이면 M' U' M U를, 어느 쪽이든 다섯 번 쳐요. 옆에 없고 아래에만 있으면 R L' F2 B2 R L' U R L' F2 B2 R L' D'를 쳐요. 위 센터 블럭을 시계 반대 방향으로 돌려야 하면 U를 U'로, D'를 D로 바꿔 쳐요. 90° 돈 센터 블럭이 남아 있으면 첫째를 다시 해요. 둘째, 90° 돈 센터 블럭이 없으면 반 바퀴 돈 센터 블럭을 하나씩 위로 쥐고 R L U2 R' L' U를 두 번 쳐요. 반 바퀴 돈 센터 블럭이 없어질 때까지 되풀이해요. 이 큐브는 흰 면·초록 면·노란 면 센터 블럭이 돌아 있어요.",
      setup: { alg: TRY_OPPOSITE },
      alg: ruleAnswer(TRY_OPPOSITE),
      goal: "picture-solved",
    },
    {
      kind: "try",
      body: "한 번 더 해 봐요. 이번에는 빨간 면·초록 면·파란 면 센터 블럭이 돌아 있어요. 같은 차례로 맞춰 보세요.",
      setup: { alg: TRY_ADJACENT },
      alg: ruleAnswer(TRY_ADJACENT),
      goal: "picture-solved",
    },
  ],
};

/**
 * 그림 큐브 강의(docs/55). 강 하나뿐이다. 강의 이름은 아직 사용자가 정하지 않아 강 이름(계획 문서의 「센터 방향 맞추기」)을
 * 그대로 쓴다(docs/47 16-50 「정할 것」)
 */
export const PICTURE_333: Course = {
  id: "333-picture",
  size: 3,
  title: "센터 방향 맞추기",
  summary:
    "센터 블럭에 화살표가 그려진 큐브를 끝까지 맞춰요. 조각은 아는 해법으로 맞추고, 마지막에 센터 블럭의 화살표 방향을 맞춰요.",
  lessons: [centers],
};
