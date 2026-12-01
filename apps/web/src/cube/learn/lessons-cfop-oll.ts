// CFOP 전체 OLL 57 강(docs/57 2-2·3절, 6절 4번): 묶음 강 여덟과 「OLL 57 한 번에 알아보기」.
// 강 짜임·제목은 docs/57 2-2 표 그대로다(머지 전에 사용자가 확인한다, 고정 규칙 1절 「해법의 단계 차례·구성」).
// 짜임은 PLL 강(lessons-cfop-pll.ts)과 같다.
//
// 묶음 강 하나의 쪽: 첫머리(그 묶음 열람 표 `ll-oll-<묶음>`과 알아보기 문제) → 경우마다 시연(알아보는 법·쥐는 법·공식
// 덩어리)과 해 보기 → 가르기 쪽(모양이 같은 경우끼리 같은 방향으로 쥐고 옆면 윗줄 노란 스티커로 가르기) → 묶음 섞기 해 보기
// (`llGroupSetup`). 강 끝은 그 묶음 연습과 다 익혔는지 확인으로 잇는다(`drillGroup`).
// 공식·덩어리·알아보는 법·쥐는 법은 `full-ll-picks.ts`의 고른 것(`LL_CASES`)을 그대로 쓰고, 여기는 덩어리마다 하는 일과
// 공식 짜임 한 문장만 둔다. 덩어리 `R U R' U'`·`R' F R F'`에는 이름을 붙이지 않는다(사용자가 정하는 중).
//
// 시험 `cfop-oll-lessons.test.ts`가 엔진으로 본다: 시연 상황에서 공식이 윗면을 노랗게 하는지, 덩어리를 이으면 공식인지,
// 덩어리 글의 「아래 두 층이 흐트러져요·돌아와요」와 흐트러진 짝, 가르기 쪽의 글이 그 모양에 맞고 서로 갈리는지, 묶음 강을
// 합치면 OLL 57이 한 번씩인지.

import { obj, ro, topic } from "@/lib/josa";
import {
  LL_CASES,
  type LlCase,
  type LlLessonKey,
  type UpTurn,
} from "./full-ll-picks";
import { type CaseLesson, CROSS_CASES, FACE_CASES } from "./lessons-2look";
import { llGroup, llGroupSetup } from "./ll-groups";
import { invertAlg } from "./notation";
import type { AlgChunk, Lesson, LessonStep, SheetName } from "./types";

const MASK = "f2l-oll" as const;

/** 「oll-45」 → 「OLL 45」 */
export const ollName = (id: string): string => `OLL ${id.slice(4)}`;

export function ollCase(id: string): LlCase {
  const c = LL_CASES.find((x) => x.id === id);
  if (!c || !id.startsWith("oll-")) throw new Error(`OLL 경우 없음: ${id}`);
  return c;
}

/** 열람 표와 같은 모양(흰 면 아래, 그림 공식의 거꾸로, 쥐는 법대로 윗면 돌리기)을 만드는 공식 */
export const heldSetup = (c: LlCase): string =>
  `z2 ${invertAlg(c.picture)} ${c.auf}`.trim();

interface CaseText {
  plan: string;
  says: string[];
  /** 2단계에서 덩어리로 나눠 배운 공식은 그 덩어리·글을 그대로 다시 쓴다(`says` 대신) */
  chunks?: AlgChunk[];
}

function twoLookChunks(list: CaseLesson[], id: string): AlgChunk[] {
  const c = list.find((x) => x.id === id);
  if (!c) throw new Error(`2단계 덩어리 없음: ${id}`);
  return c.chunks;
}

const FULL = (id: string, plan: string): CaseText => ({
  plan,
  says: [],
  chunks: twoLookChunks(
    id.startsWith("2look-oll-2") ? FACE_CASES : CROSS_CASES,
    id,
  ),
});

const KEEP_R = "흐트러진 것은 여전히 앞-오른쪽 짝뿐이에요.";

export const OLL_TEXT: Record<string, CaseText> = {
  // ── 엣지가 다 위를 볼 때(2단계 노란 면 일곱) ──
  "oll-27": FULL(
    "2look-oll-27",
    "2단계 노란 면 걸음에서 배운 수네 그대로예요. 앞-오른쪽 짝을 꺼냈다가 다시 넣는 사이에 위 층 코너 블럭 셋의 방향이 바뀌어요.",
  ),
  "oll-26": FULL(
    "2look-oll-26",
    "2단계에서 배운 안티수네 그대로예요. 수네를 거꾸로 친 공식이에요.",
  ),
  "oll-21": FULL(
    "2look-oll-21",
    "2단계에서 배운 H 모양 공식 그대로예요. 안티수네 가운데에 R U R' U'를 끼운 꼴이에요.",
  ),
  "oll-22": FULL(
    "2look-oll-22",
    "2단계에서 배운 파이 모양 공식 그대로예요. R U2로 열고 U2 R로 닫고, 가운데는 R2와 U'를 번갈아 쳐요.",
  ),
  "oll-23": FULL(
    "2look-oll-23",
    "2단계에서 배운 U 모양 공식 그대로예요. 아랫면을 돌렸다 되돌리는 사이에 오른쪽 층을 돌려요.",
  ),
  "oll-24": FULL(
    "2look-oll-24",
    "2단계에서 배운 T 모양 공식 그대로예요. r U R' U'와 r' F R F' 두 덩어리예요.",
  ),
  "oll-25": FULL(
    "2look-oll-25",
    "2단계에서 배운 나비넥타이 모양 공식 그대로예요. T 모양 공식의 끝 F'를 맨 앞으로 옮긴 꼴이에요.",
  ),
  // ── T·네모·C·W ──
  "oll-45": FULL(
    "2look-oll-line",
    "2단계 노란 십자 걸음의 가로줄 공식 그대로예요. 2단계에서는 코너 블럭이 어떻든 썼지만, 코너 블럭까지 이 모양일 때만 공식 한 번으로 윗면이 다 노래져요.",
  ),
  "oll-33": {
    plan: "가로줄 공식의 가운데 덩어리 R U R' U'와 R' F R F' 두 덩어리를 이어 친 공식이에요. R' F R F'는 2단계 노란 면 T 모양 공식의 끝 네 수 r' F R F'에서 첫 수만 한 층 R'로 친 꼴이에요. 이 두 덩어리는 뒤에서도 자주 나와요.",
    says: [
      "R U R' U' 덩어리예요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R' F R F' 덩어리예요. 앞면을 써서 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-6": {
    plan: "안티수네 R U2 R' U' R U' R'의 첫 수와 끝 수를 두 층 r로 바꾼 공식이에요. r은 오른쪽 두 층을 함께 R 쪽으로 돌리는 수라 가운데 층의 엣지 블럭까지 함께 옮겨요.",
    says: [
      "안티수네의 첫 R과 끝 R'를 r과 r'로 바꾼 일곱 수예요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-5": {
    plan: "바로 앞 OLL 6의 수마다 '를 붙이고 뗀 공식이라 짝으로 외워요.",
    says: [
      "OLL 6을 수마다 뒤집은 일곱 수예요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-34": {
    plan: "R U R2 U'로 오른쪽 층의 두 짝을 흐트러뜨리고, R' F R U로 앞면까지 열었다가, R U' F'로 한꺼번에 닫아요.",
    says: [
      "R U R2 U'로 오른쪽 층을 돌려 앞-오른쪽·뒤-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R' F R U로 앞면까지 열어요. 앞-왼쪽 짝까지 흐트러져요.",
      "R U' F'로 오른쪽 층과 앞면을 닫아 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-46": {
    plan: "R' F R F' 덩어리 앞뒤에 R' U'와 그 거꾸로 U R을 둘렀어요. R' U'로 비켜 두고, 덩어리를 친 뒤 되돌리는 꼴이에요.",
    says: [
      "R' U'로 오른쪽 층을 비켜 둬요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "OLL 33에서 본 R' F R F' 덩어리예요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "U R로 처음 R' U'를 되돌려 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-38": {
    plan: "R U R' U'와 R U' R' U'는 앞-오른쪽 짝만 흐트러뜨린 채 위 층 블럭을 옮기고, 끝의 R' F R F' 덩어리가 그 짝을 넣어요.",
    says: [
      "R U R' U로 앞-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      `R U' R' U'예요. 앞 덩어리에서 둘째·넷째 수의 방향만 바꾼 꼴이에요. ${KEEP_R}`,
      "OLL 33에서 본 R' F R F' 덩어리로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-36": {
    plan: "바로 앞 OLL 38의 앞 여덟 수를 수마다 뒤집은 R' U' R U'·R' U R U로 뒤-오른쪽 짝을 흐트러뜨리고, l U' R' U x로 닫아요. l은 왼쪽 두 층을 함께 L 쪽으로 돌리는 수, x는 큐브 전체를 R 쪽으로 굴리는 수예요.",
    says: [
      "R' U' R U'예요. OLL 38의 R U R' U를 수마다 뒤집은 것이고, 뒤-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R' U R U예요. OLL 38의 R U' R' U'를 수마다 뒤집은 것이에요. 흐트러진 것은 여전히 뒤-오른쪽 짝뿐이에요.",
      "l U' R' U로 왼쪽 두 층과 오른쪽 층을 돌려 짝을 넣고, x로 큐브를 굴려 처음처럼 쥐어요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 코너만 맞음·P ──
  "oll-28": {
    plan: "R U R' U'의 첫 수를 두 층 r로 바꾼 덩어리, M, 2단계 ㄱ자 공식의 가운데 덩어리 U R U' R'를 이어 쳐요. M은 가운데 세로 층을 L과 같은 쪽으로 돌리는 수예요(M'는 거꾸로).",
    says: [
      "r U R' U'예요. 가로줄 공식 가운데 덩어리 R U R' U'의 첫 수만 두 층 r로 바꿨어요. 아래 두 층이 흐트러져요.",
      "M으로 가운데 세로 층만 L과 같은 쪽으로 돌려요. 이제 앞-오른쪽 짝만 흐트러져 있어요.",
      "U R U' R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-57": {
    plan: "바로 앞 OLL 28과 같은 꼴이에요. 두 층 r이 맨 끝으로 가고 M의 방향이 반대예요.",
    says: [
      "R U R' U' 덩어리예요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "M'로 가운데 세로 층을 R과 같은 쪽으로 돌려요.",
      "U R U' r'예요. ㄱ자 공식 가운데 덩어리의 끝 수를 두 층 r'로 바꿔, 가운데 층과 앞-오른쪽 짝을 함께 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-44": FULL(
    "2look-oll-l",
    "2단계 노란 십자 걸음의 ㄱ자 공식 그대로예요. 코너 블럭까지 이 P 모양일 때만 공식 한 번으로 윗면이 다 노래져요.",
  ),
  "oll-43": {
    plan: "R'와 R 사이에 U' F' U F를 끼운 꼴이에요. R'로 오른쪽 층을 비켜 두고, 앞면을 열었다 닫은 뒤, 오른쪽 층을 되돌려요.",
    says: [
      "R'로 오른쪽 층을 비켜 둬요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "U' F' U F로 앞면을 열었다 닫아요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "R로 오른쪽 층을 되돌려 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-31": {
    plan: "R' U' F로 열고 F' R로 닫는 사이에 2단계 ㄱ자 공식의 가운데 덩어리 U R U' R'를 끼웠어요.",
    says: [
      "R' U' F로 오른쪽 층과 앞면을 열어요. 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝이 흐트러져요. 아래 두 층이 흐트러져요.",
      "ㄱ자 공식의 가운데 덩어리 U R U' R'예요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝뿐이에요.",
      "F' R로 앞면과 오른쪽 층을 닫아 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-32": {
    plan: "R U B'로 열고 R B R'로 닫는 사이에 U' R' U를 끼웠어요. B는 뒷면을 뒤에서 볼 때 시계 방향으로 돌리는 수예요(B'는 거꾸로).",
    says: [
      "R U B'로 오른쪽 층과 뒷면을 열어요. 앞-오른쪽·뒤-오른쪽·뒤-왼쪽 짝이 흐트러져요. 아래 두 층이 흐트러져요.",
      "U' R' U로 오른쪽 층을 되돌려요. 이제 뒤-왼쪽 짝만 흐트러져 있어요.",
      "R B R'로 뒷면을 되돌려 뒤-왼쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 가로줄·물고기 ──
  "oll-51": {
    plan: "2단계 점 공식의 뒤 절반 f R U R' U' f'에서 가운데 R U R' U'를 두 번 친 공식이에요. f는 앞 두 층을 함께 F 쪽으로 돌리는 수예요.",
    says: [
      "f로 앞 두 층을 함께 돌려요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "R U R' U' 덩어리를 한 번 더 쳐요.",
      "f'로 앞 두 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-56": {
    plan: "U' R' U R를 두 번 되풀이하고, 앞뒤를 r' U' r와 r' U r로 둘렀어요. 여는 r' U' r와 닫는 r' U r은 가운데 U의 방향만 달라요.",
    says: [
      "r' U' r로 열어요. 뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "U' R' U R예요. 흐트러진 것은 여전히 뒤-오른쪽 짝뿐이에요.",
      "U' R' U R를 한 번 더 쳐요. 흐트러진 것은 여전히 뒤-오른쪽 짝뿐이에요.",
      "r' U r로 뒤-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-52": {
    plan: "R' U' R U' R' U로 오른쪽 층을 흐트러뜨리고, y'로 쥔 방향을 바꾼 뒤 R' U R B로 닫아요. y'는 큐브 전체를 U와 반대쪽으로 돌려 쥐는 수예요.",
    says: [
      "R' U' R U' R' U로 오른쪽 층과 윗면을 번갈아 돌려요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "y'로 큐브 전체를 U와 반대쪽으로 돌려 쥐어요. 쥔 방향이 바뀌어 이제 뒤-오른쪽·뒤-왼쪽 짝만 흐트러져 있어요.",
      "R' U R B로 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-55": {
    plan: "R' F R U로 앞면을 열고, 오른쪽 층을 돌리며 흐트러진 짝을 앞-오른쪽 하나로 모은 뒤, U R U R'로 넣어요.",
    says: [
      "R' F R U로 앞면을 열어요. 앞-왼쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R U' R2 F'로 오른쪽 층과 앞면을 돌려요. 이제 앞-오른쪽·뒤-오른쪽 짝만 흐트러져 있어요.",
      "R2 U' R'로 오른쪽 층을 되돌려요. 이제 앞-오른쪽 짝만 흐트러져 있어요.",
      "U R U R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-9": {
    plan: "R U R' U' 덩어리로 시작하고, R' F로 앞면을 연 뒤 R2 U R' U'를 치고 F'로 닫아요.",
    says: [
      "R U R' U' 덩어리예요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R' F로 앞면까지 열어요. 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝이 흐트러져요.",
      "R2 U R' U'로 오른쪽 층을 돌려요. 이제 앞-오른쪽·앞-왼쪽 짝만 흐트러져 있어요.",
      "F'로 앞면을 닫아 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-10": {
    plan: "R U R' U로 앞-오른쪽 짝을 흐트러뜨리고, OLL 33에서 본 R' F R F' 덩어리를 친 뒤, R U2 R'로 짝을 넣어요.",
    says: [
      "R U R' U로 앞-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      `R' F R F' 덩어리예요. ${KEEP_R}`,
      "R U2 R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-35": {
    plan: "R U2로 열고 R U2 R'로 닫는 사이에 R2 F R F'를 끼웠어요. R2 F R F'는 R'에 이어 R' F R F' 덩어리를 친 것과 같아요(R'를 두 번 치면 R2).",
    says: [
      "R U2로 오른쪽 층을 올리고 윗면을 반 바퀴 돌려요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R2 F R F'예요. 이제 앞-오른쪽 짝만 흐트러져 있어요.",
      "R U2 R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-37": {
    plan: "OLL 33을 거꾸로 친 공식이에요. R' F R F'를 거꾸로 친 F R' F' R과, R U R' U'를 거꾸로 친 U R U' R'(ㄱ자 공식 가운데 덩어리)를 이어 쳐요.",
    says: [
      "F R' F' R로 앞-오른쪽 짝만 흐트러뜨려요. R' F R F'를 거꾸로 친 덩어리예요. 아래 두 층이 흐트러져요.",
      "U R U' R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 기사·어색한 모양 ──
  "oll-16": {
    plan: "r U r'로 흐트러뜨리고 r U' r'로 되돌리는 사이에 R U R' U' 덩어리를 끼웠어요. 여는 덩어리와 닫는 덩어리는 가운데 U의 방향만 달라요.",
    says: [
      "r U r'로 열어요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      `R U R' U' 덩어리예요. ${KEEP_R}`,
      "r U' r'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-15": {
    plan: "바로 앞 OLL 16의 수마다 '를 붙이고 뗀 공식이라 짝으로 외워요. OLL 16은 앞-오른쪽 짝을, OLL 15는 뒤-오른쪽 짝을 흐트러뜨렸다 넣어요.",
    says: [
      "r' U' r로 열어요. 뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R' U' R U예요. R U R' U'를 수마다 뒤집은 것이고, 흐트러진 것은 여전히 뒤-오른쪽 짝뿐이에요.",
      "r' U r로 뒤-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-13": {
    plan: "r U' r'와 U' r U r'로 앞-오른쪽 짝을 흐트러뜨린 채 위 층 블럭을 옮기고, y'로 돌려 쥔 뒤 R' U R로 넣어요.",
    says: [
      "r U' r'로 열어요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      `U' r U r'로 위 층 블럭을 옮겨요. ${KEEP_R}`,
      "y'로 큐브 전체를 U와 반대쪽으로 돌려 쥐어요. 쥔 방향이 바뀌어 이제 뒤-오른쪽 짝만 흐트러져 있어요.",
      "R' U R로 뒤-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-14": {
    plan: "R' F R로 앞-왼쪽 짝을 흐트러뜨리고, U R' F' R로 위 층 블럭을 옮긴 뒤, F U' F'로 넣어요.",
    says: [
      "R' F R로 앞면을 열어요. 앞-왼쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "U R' F' R로 위 층 블럭을 옮겨요. 흐트러진 것은 여전히 앞-왼쪽 짝뿐이에요.",
      "F U' F'로 앞-왼쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-29": {
    plan: "R U R' U' 덩어리로 앞-오른쪽 짝을 흐트러뜨리고, 그 짝을 흐트러뜨린 채 R U' R'와 F' U' F로 위 층 블럭을 옮긴 뒤, R U R'로 넣어요.",
    says: [
      "R U R' U' 덩어리예요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      `R U' R'로 위 층 블럭을 옮겨요. ${KEEP_R}`,
      `F' U' F로 앞면을 열었다 닫아요. ${KEEP_R}`,
      "R U R'로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-30": {
    plan: "안티수네의 앞 절반 R U2 R' U'를 두 번 되풀이하고, F U로 열고 F'로 닫아요.",
    says: [
      "F U로 앞면을 열어요. 앞-오른쪽·앞-왼쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "안티수네의 앞 절반 R U2 R' U'예요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽 짝뿐이에요.",
      "R U2 R' U'를 한 번 더 쳐요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽 짝뿐이에요.",
      "F'로 앞면을 닫아 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-41": {
    plan: "2단계에서 배운 수네와 가로줄 공식을 이어 친 공식이에요. 수네를 치면 가로줄 공식 한 번으로 끝나는 모양이 돼요.",
    says: [
      "2단계에서 배운 수네예요. 아래 두 층이 흐트러졌다 돌아와요.",
      "2단계 노란 십자 걸음의 가로줄 공식이에요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-42": {
    plan: "수네의 수마다 '를 붙이고 뗀 일곱 수와 가로줄 공식을 이어 친 공식이라 OLL 41과 짝으로 외워요.",
    says: [
      "수네 R U R' U R U2 R'를 수마다 뒤집은 일곱 수예요. 아래 두 층이 흐트러졌다 돌아와요.",
      "가로줄 공식이에요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  // ── L ──
  "oll-48": {
    plan: "2단계 가로줄 공식 F R U R' U' F'에서 가운데 R U R' U'를 두 번 친 공식이에요.",
    says: [
      "F로 앞면을 열어요. 앞-오른쪽·앞-왼쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽 짝뿐이에요.",
      "R U R' U' 덩어리를 한 번 더 쳐요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽 짝뿐이에요.",
      "F'로 앞면을 닫아 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-47": {
    plan: "OLL 46처럼 R' U'와 U R로 둘렀는데, 가운데 R' F R F' 덩어리를 두 번 쳐요.",
    says: [
      "R' U'로 오른쪽 층을 비켜 둬요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R' F R F' 덩어리예요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "R' F R F' 덩어리를 한 번 더 쳐요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "U R로 처음 R' U'를 되돌려 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-49": {
    plan: "r U'로 열고, r2와 U를 번갈아 친 뒤(r2 U r2 U r2) U' r로 닫아요. 오른쪽 두 층 r과 윗면 U만 써요.",
    says: [
      "r U'로 오른쪽 두 층을 함께 돌려 열어요. 아래 두 층이 흐트러져요.",
      "r2 U r2 U r2로 두 층을 반 바퀴씩 돌리며 윗면과 번갈아 돌려요.",
      "U' r로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-50": {
    plan: "바로 앞 OLL 49의 수마다 '를 붙이고 뗀 공식이라 짝으로 외워요(r2는 그대로).",
    says: [
      "r' U로 열어요. 아래 두 층이 흐트러져요.",
      "r2 U' r2 U' r2로 두 층을 반 바퀴씩 돌리며 윗면과 번갈아 돌려요.",
      "U r'로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-54": {
    plan: "r U R' U로 열고, R U' R' U로 오른쪽 층과 윗면을 번갈아 돌린 뒤, R U2 r'로 닫아요.",
    says: [
      "r U R' U로 열어요. 아래 두 층이 흐트러져요.",
      "R U' R' U로 오른쪽 층과 윗면을 번갈아 돌려요.",
      "R U2 r'로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-53": {
    plan: "바로 앞 OLL 54의 수마다 '를 붙이고 뗀 공식이라 짝으로 외워요.",
    says: [
      "r' U' R U'로 열어요. 아래 두 층이 흐트러져요.",
      "R' U R U'로 오른쪽 층과 윗면을 번갈아 돌려요.",
      "R' U2 r로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 번개 ──
  "oll-7": {
    plan: "수네 R U R' U R U2 R'의 첫 수와 끝 수를 두 층 r로 바꾼 공식이에요.",
    says: [
      "수네의 첫 R과 끝 R'를 r과 r'로 바꾼 일곱 수예요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-8": {
    plan: "바로 앞 OLL 7의 수마다 '를 붙이고 뗀 공식이라 짝으로 외워요.",
    says: [
      "OLL 7을 수마다 뒤집은 일곱 수예요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-11": {
    plan: "OLL 10 R U R' U R' F R F' R U2 R'의 첫 수와 끝 수를 두 층 r로 바꾼 공식이에요. 가운데 R' F R F' 덩어리는 그대로예요.",
    says: [
      "r U R' U예요. OLL 10의 R U R' U에서 첫 수만 r로 바꿨어요. 아래 두 층이 흐트러져요.",
      "R' F R F' 덩어리예요.",
      "R U2 r'로 닫아요. OLL 10의 끝 R U2 R'에서 끝 수만 r'로 바꿨어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-12": {
    plan: "M'와 U' M 사이에 수네를 수마다 뒤집은 일곱 수를 끼웠어요(OLL 42의 앞 일곱 수와 같아요).",
    says: [
      "M'로 가운데 세로 층을 R과 같은 쪽으로 돌려요. 아래 두 층이 흐트러져요.",
      "수네 R U R' U R U2 R'를 수마다 뒤집은 일곱 수예요.",
      "U' M으로 가운데 세로 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-39": {
    plan: "L F'로 열고 F U' L'로 닫는 사이에 L' U' L U를 끼웠어요. L' U' L U는 R U R' U' 덩어리를 왼쪽 층으로 비춘 꼴이에요.",
    says: [
      "L F'로 왼쪽 층과 앞면을 열어요. 앞-오른쪽·앞-왼쪽·뒤-왼쪽 짝이 흐트러져요. 아래 두 층이 흐트러져요.",
      "L' U' L U예요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽·뒤-왼쪽 짝뿐이에요.",
      "F U' L'로 앞면과 왼쪽 층을 닫아 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-40": {
    plan: "OLL 39를 좌우로 비춘 모양이고 공식도 OLL 39를 좌우로 비춘 꼴이에요. R' F로 열고 F' U R로 닫는 사이에 R U R' U' 덩어리를 끼웠어요.",
    says: [
      "R' F로 오른쪽 층과 앞면을 열어요. 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝이 흐트러져요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝뿐이에요.",
      "F' U R로 앞면과 오른쪽 층을 닫아 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 점 ──
  "oll-2": FULL(
    "2look-oll-dot",
    "2단계 노란 십자 걸음의 점 공식 그대로예요. 가로줄 공식에 이어, F를 두 층 f로 바꾼 가로줄 공식을 쳐요. 코너 블럭까지 이 모양일 때만 공식 한 번으로 윗면이 다 노래져요.",
  ),
  "oll-1": {
    plan: "OLL 35의 앞 여섯 수 R U2 R2 F R F'로 시작해 U2를 치고, R' F R F' 덩어리로 닫아요.",
    says: [
      "OLL 35의 앞 여섯 수예요. 앞-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      `U2로 윗면을 반 바퀴 돌려요. ${KEEP_R}`,
      "R' F R F' 덩어리로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-3": {
    plan: "2단계 점 공식의 뒤 절반 f R U R' U' f'와 가로줄 공식을 U' 하나를 사이에 두고 이어 쳐요.",
    says: [
      "2단계 점 공식의 뒤 절반이에요. 아래 두 층이 흐트러졌다 돌아와요.",
      "U'로 윗면을 돌려 가로줄 공식을 칠 자리로 옮겨요.",
      "가로줄 공식이에요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-4": {
    plan: "바로 앞 OLL 3과 같은 꼴로, 사이의 U'만 U로 바꿨어요.",
    says: [
      "2단계 점 공식의 뒤 절반이에요. 아래 두 층이 흐트러졌다 돌아와요.",
      "U로 윗면을 돌려 가로줄 공식을 칠 자리로 옮겨요.",
      "가로줄 공식이에요. 아래 두 층이 흐트러졌다 돌아와요.",
    ],
  },
  "oll-17": {
    plan: "OLL 10의 앞 네 수 R U R' U로 시작해, R' F R F' 덩어리를 U2를 사이에 두고 두 번 쳐요.",
    says: [
      "OLL 10의 앞 네 수 R U R' U로 앞-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      `R' F R F' 덩어리예요. ${KEEP_R}`,
      `U2로 윗면을 반 바퀴 돌려요. ${KEEP_R}`,
      "R' F R F' 덩어리를 한 번 더 쳐서 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-18": {
    plan: "OLL 7과 OLL 8을 이어 친 공식이에요. OLL 7의 끝 r'와 OLL 8의 첫 r'가 만나 r2 하나가 돼요.",
    says: [
      "OLL 7의 앞 여섯 수예요. 아래 두 층이 흐트러져요.",
      "OLL 7의 끝 r'와 OLL 8의 첫 r'를 붙인 r2예요.",
      "OLL 8의 첫 수 뒤 여섯 수예요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-19": {
    plan: "OLL 33의 R U R' U' 앞뒤에 M U와 M'를 붙인 꼴이에요. M U로 열고, R U R' U' 덩어리를 친 뒤 M'로 되돌리고, R' F R F' 덩어리로 닫아요.",
    says: [
      "M U로 가운데 세로 층을 L과 같은 쪽으로 돌리고 윗면을 돌려요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "M'로 가운데 세로 층을 되돌려요. 이제 앞-오른쪽 짝만 흐트러져 있어요.",
      "R' F R F' 덩어리로 앞-오른쪽 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "oll-20": {
    plan: "바로 앞 OLL 19와 앞 여섯 수가 같아요. 그다음 M2를 치고, OLL 57의 끝 덩어리 U R U' r'로 닫아요.",
    says: [
      "M U로 가운데 세로 층을 돌리고 윗면을 돌려요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "M2로 가운데 세로 층을 반 바퀴 돌려요.",
      "OLL 57의 끝 덩어리 U R U' r'예요. 아래 두 층이 돌아와요.",
    ],
  },
};

/** 시연 덩어리: 고른 공식의 덩어리에 글을 붙인다 */
export function ollChunks(c: LlCase): AlgChunk[] {
  const t = OLL_TEXT[c.id];
  if (!t) throw new Error(`강 글 없음: ${c.id}`);
  if (t.chunks) return t.chunks;
  return c.chunks.map((k, i) => ({ moves: k.moves, says: t.says[i] ?? "" }));
}

const CORNER_OF: Record<string, string> = {
  "앞-왼쪽": "UFL",
  "앞-오른쪽": "UFR",
  "뒤-왼쪽": "UBL",
  "뒤-오른쪽": "UBR",
};
const EDGE_OF: Record<string, string> = {
  앞: "UF",
  뒤: "UB",
  왼쪽: "UL",
  오른쪽: "UR",
};
const SIDE_PIECES: Record<string, string[]> = {
  앞: ["UFL", "UF", "UFR"],
  뒤: ["UBL", "UB", "UBR"],
  왼쪽: ["UFL", "UL", "UBL"],
  오른쪽: ["UFR", "UR", "UBR"],
};
const corners = (names: string[]) => names.filter((x) => x.length === 3);

const P = "(?:앞|뒤)-(?:왼쪽|오른쪽)|앞|뒤|왼쪽|오른쪽";
const S = "앞|뒤|왼쪽|오른쪽";

/**
 * 쥐는 기준 고리(고정 규칙 1절): 쥐는 법이 말한 조각. 위를 보는 코너 블럭 자리, 노란(뒤집힌) 엣지 블럭 둘, 노란 네모(코너
 * 블럭과 그 옆 엣지 블럭 둘), 가로줄(엣지 블럭 둘), 윗줄 셋이 노란 옆면(그 옆면 위 층 블럭 셋), 노란 스티커 둘이 있는
 * 옆면(그 옆면 코너 블럭 둘)
 */
export function gripFocus(grip: string): string[] {
  const out: string[] = [];
  const add = (xs: string[]) => {
    for (const x of xs) if (!out.includes(x)) out.push(x);
  };
  const cornerSpots = (p: string) =>
    CORNER_OF[p] ? [CORNER_OF[p]] : corners(SIDE_PIECES[p] ?? []);
  for (const m of grip.matchAll(
    new RegExp(
      `위를 보는 노란 코너 블럭(?: 둘)?(?:을|이) (${P})(?:(?:과|와) (${P}))?`,
      "g",
    ),
  ))
    for (const p of [m[1], m[2]]) if (p) add(cornerSpots(p));
  for (const m of grip.matchAll(
    new RegExp(`(?:노란|뒤집힌) 엣지 블럭 둘을 (${S})(?:과|와) (${S})에`, "g"),
  ))
    add([EDGE_OF[m[1] as string], EDGE_OF[m[2] as string]] as string[]);
  for (const m of grip.matchAll(/노란 네모를 ((?:앞|뒤)-(?:왼쪽|오른쪽))에/g)) {
    const [fb, lr] = (m[1] as string).split("-") as [string, string];
    add([CORNER_OF[m[1] as string], EDGE_OF[fb], EDGE_OF[lr]] as string[]);
  }
  if (/가로줄을 왼쪽-오른쪽으로/.test(grip)) add(["UL", "UR"]);
  if (/가로줄을 앞-뒤로/.test(grip)) add(["UF", "UB"]);
  for (const m of grip.matchAll(
    new RegExp(`윗줄 셋이 노란 옆면을 (${S})(?:(?:과|와) (${S}))?에`, "g"),
  ))
    for (const s of [m[1], m[2]]) if (s) add(SIDE_PIECES[s] ?? []);
  for (const m of grip.matchAll(
    new RegExp(
      `(?:노란 스티커 둘이 나란한|윗줄 양 끝이 노란) 옆면을 (${S})에`,
      "g",
    ),
  ))
    add(corners(SIDE_PIECES[m[1] as string] ?? []));
  for (const m of grip.matchAll(
    new RegExp(`노란 스티커가 둘씩 있는 옆면을 (${S})(?:과|와) (${S})에`, "g"),
  ))
    for (const s of [m[1], m[2]]) add(corners(SIDE_PIECES[s as string] ?? []));
  return out;
}

/** 쥐는 법이 「어느 쪽으로 쥐어도 돼요」인 경우(해 보기를 돌려 두지 않는다) */
export const anyGrip = (c: LlCase) => c.grip.startsWith("어느 쪽으로");

/** 해 보기는 시연 모양에서 윗면을 U로 한 번 돌려 둔다(쥐는 법을 한 번 쓰게). 어느 쪽으로 쥐어도 되는 경우는 그대로 */
export const trySetup = (c: LlCase): string =>
  anyGrip(c) ? heldSetup(c) : `${heldSetup(c)} U`;

export const tryAlg = (c: LlCase): string =>
  anyGrip(c) ? c.alg : `U' ${c.alg}`;

function tryBody(c: LlCase): string {
  const name = ollName(c.id);
  if (anyGrip(c)) return `${name} 공식을 한 번 쳐 보세요.`;
  return `윗면이 한 번 돌아가 있어요. ${c.grip} U'를 한 번 치면 그렇게 쥔 모양이 돼요. 그다음 ${name} 공식을 쳐 보세요.`;
}

/** 경우 하나의 두 쪽: 시연(알아보는 법 → 쥐는 법 → 공식 짜임과 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function caseSteps(id: string): LessonStep[] {
  const c = ollCase(id);
  const t = OLL_TEXT[id];
  if (!t) throw new Error(`강 글 없음: ${id}`);
  const focus = gripFocus(c.grip);
  return [
    {
      kind: "demo",
      body: `${ollName(id)}: ${c.look} ${c.grip} ${t.plan}`,
      setup: { alg: heldSetup(c) },
      alg: c.alg,
      mask: MASK,
      chunks: ollChunks(c),
      ...(focus.length > 0 ? { focus } : {}),
    },
    {
      kind: "try",
      body: tryBody(c),
      setup: { alg: trySetup(c) },
      alg: tryAlg(c),
      goal: "oll",
      mask: MASK,
    },
  ];
}

/**
 * 가르기 쪽(처음 보는 독자 검토로 PLL 강에 둔 것과 같은 까닭: 경우마다 쥐는 방향이 달라 섞인 큐브에서 바로 가를 수 없다).
 * 위를 보는 모양이 같은 경우끼리 모양을 한 방향으로 쥐고(`lead`), 옆면 윗줄 노란 스티커로 가른다(`says`). `pre`는 쥐는
 * 자리(시연 모양)에서 그 보기로 가는 윗면 돌리기라, 알아본 뒤에는 그 거꾸로 쥐는 자리로 돌린다. 시험이 엔진으로 글을
 * 맞춰 보고(`__test__/oll-claims.ts`), 같은 모양끼리 어느 방향으로 쥐어도 다른 경우의 글과 맞지 않는지 본다
 */
export interface SpotShape {
  /** 모양을 어떻게 쥐고 보는지(그 모양의 경우 모두에 맞는 글) */
  lead: string;
  cases: { id: string; pre: UpTurn; says: string }[];
}

export interface OllSpot {
  intro: string;
  shapes: SpotShape[];
  /** 문제로 보일 경우(그 경우의 보기 모양) */
  quiz: string;
}

/** 알아본 뒤 쥐는 자리로 옮기기(보기와 쥐는 자리가 같으면 빈 글) */
export function spotTurn(id: string, pre: UpTurn): string {
  if (!pre) return "";
  return `${topic(ollName(id))} ${ro(invertAlg(pre))} 돌려 쥐어요.`;
}

function spotStep(s: OllSpot): LessonStep {
  const all = s.shapes.flatMap((x) => x.cases);
  const q = all.find((x) => x.id === s.quiz);
  if (!q) throw new Error(`가르기 문제 없음: ${s.quiz}`);
  const turns = all.map((x) => spotTurn(x.id, x.pre)).filter((x) => x !== "");
  const choices = all.map((x) => ollName(x.id));
  return {
    kind: "quiz",
    body: [
      s.intro,
      ...s.shapes.flatMap((sh) => [
        sh.lead,
        ...sh.cases.map((x) => `${topic(ollName(x.id))} ${x.says}`),
      ]),
      turns.length > 0
        ? `알아본 뒤에는 쥐는 자리로 옮겨요. ${turns.join(" ")} 나머지는 그대로 공식을 쳐요.`
        : "",
    ]
      .filter((x) => x !== "")
      .join("\n"),
    setup: { alg: `${heldSetup(ollCase(q.id))} ${q.pre}`.trim() },
    mask: MASK,
    quiz: {
      question: "어느 것일까요?",
      choices,
      answer: choices.indexOf(ollName(q.id)),
      why: `${topic(ollName(q.id))} ${q.says}`,
    },
  };
}

/** 묶음 강마다 가르기 쪽 */
export const OLL_SPOTS: Record<string, OllSpot> = {
  "oll-ocll": {
    intro:
      "일곱을 익혔어요. 섞인 큐브에서는 위를 보는 노란 코너 블럭 수로 먼저 좁혀요. 둘이 대각선이면 나비넥타이 모양(OLL 25) 하나뿐이에요. 나머지는 둘씩 같은 방향으로 쥐고 옆면 윗줄의 노란 스티커로 가려요.",
    shapes: [
      {
        lead: "위를 보는 노란 코너 블럭이 하나면, 그 코너 블럭을 앞-왼쪽에 두고 봐요.",
        cases: [
          {
            id: "oll-27",
            pre: "",
            says: "앞-오른쪽 코너 블럭의 노랑이 앞을 봐요.",
          },
          {
            id: "oll-26",
            pre: "U2",
            says: "앞-오른쪽 코너 블럭의 노랑이 오른쪽을 봐요.",
          },
        ],
      },
      {
        lead: "위를 보는 노란 코너 블럭이 없으면 옆면 윗줄 양 끝이 노란 옆면을 찾아요.",
        cases: [
          {
            id: "oll-21",
            pre: "",
            says: "앞면 윗줄 양 끝과 뒷면 윗줄 양 끝이 노래요.",
          },
          {
            id: "oll-22",
            pre: "",
            says: "왼쪽 면 윗줄 양 끝이 노랗고, 앞면 윗줄 오른쪽 끝만 노래요.",
          },
        ],
      },
      {
        lead: "위를 보는 노란 코너 블럭이 이웃한 둘이면 위를 보는 노란 코너 블럭 둘을 앞에 두고 봐요.",
        cases: [
          { id: "oll-23", pre: "", says: "뒷면 윗줄 양 끝이 노래요." },
          {
            id: "oll-24",
            pre: "U",
            says: "뒤-오른쪽 코너 블럭의 노랑이 오른쪽을 보고, 뒤-왼쪽 코너 블럭의 노랑이 왼쪽을 봐요.",
          },
        ],
      },
    ],
    quiz: "oll-26",
  },
  "oll-tscw": {
    intro:
      "여덟을 익혔어요. 먼저 위를 보는 노랑이 어느 모양인지 보고, 모양마다 한 방향으로 쥔 뒤 옆면 윗줄의 노란 스티커로 둘을 가려요.",
    shapes: [
      {
        lead: "T 모양은 위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 봐요.",
        cases: [
          { id: "oll-45", pre: "", says: "왼쪽 면 윗줄 양 끝이 노래요." },
          {
            id: "oll-33",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
        ],
      },
      {
        lead: "네모는 노란 네모를 뒤-오른쪽에 두고 봐요.",
        cases: [
          {
            id: "oll-6",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-5",
            pre: "U'",
            says: "앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
        ],
      },
      {
        lead: "C 모양은 위를 보는 노란 코너 블럭 둘을 앞에 두고 봐요.",
        cases: [
          { id: "oll-34", pre: "", says: "뒷면 윗줄은 가운데만 노래요." },
          { id: "oll-46", pre: "U'", says: "뒷면 윗줄 셋이 다 노래요." },
        ],
      },
      {
        lead: "W 모양은 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 봐요(위를 보는 노란 코너 블럭은 뒤-오른쪽과 앞-왼쪽).",
        cases: [
          { id: "oll-38", pre: "", says: "앞면 윗줄은 가운데만 노래요." },
          {
            id: "oll-36",
            pre: "U",
            says: "앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
        ],
      },
    ],
    quiz: "oll-5",
  },
  "oll-ccp": {
    intro:
      "여섯을 익혔어요. 코너 블럭 넷이 다 위를 보면, 뒤집힌 엣지 블럭 둘이 이웃할 때 OLL 28, 마주 볼 때 OLL 57이에요. P 모양 넷은 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고, 위를 보는 코너 블럭 자리로 둘씩 좁힌 뒤 옆면 윗줄로 가려요.",
    shapes: [
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭이 뒤-왼쪽과 앞-왼쪽이면 OLL 44나 OLL 32예요.",
        cases: [
          { id: "oll-44", pre: "", says: "오른쪽 면 윗줄 셋이 다 노래요." },
          {
            id: "oll-32",
            pre: "U2",
            says: "오른쪽 면 윗줄은 가운데만 노래요.",
          },
        ],
      },
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭이 뒤-왼쪽과 뒤-오른쪽이면 OLL 43이나 OLL 31이에요.",
        cases: [
          { id: "oll-43", pre: "", says: "앞면 윗줄 셋이 다 노래요." },
          { id: "oll-31", pre: "U'", says: "앞면 윗줄은 가운데만 노래요." },
        ],
      },
    ],
    quiz: "oll-31",
  },
  "oll-ifish": {
    intro:
      "여덟을 익혔어요. 가로줄 넷은 가로줄을 왼쪽-오른쪽으로 두고, 나머지 넷은 모양마다 한 방향으로 쥔 뒤 옆면 윗줄의 노란 스티커로 가려요.",
    shapes: [
      {
        lead: "가로줄만 노랗고 위를 보는 코너 블럭이 없으면 가로줄을 왼쪽-오른쪽으로 두고 봐요.",
        cases: [
          {
            id: "oll-51",
            pre: "",
            says: "왼쪽 면 윗줄 양 끝이 노랗고, 앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-56",
            pre: "",
            says: "왼쪽 면 윗줄 양 끝과 오른쪽 면 윗줄 양 끝이 노래요.",
          },
          {
            id: "oll-52",
            pre: "U",
            says: "앞면 윗줄 셋이 다 노랗고, 뒷면 윗줄은 가운데만 노래요.",
          },
          {
            id: "oll-55",
            pre: "",
            says: "앞면 윗줄 셋이 다 노랗고, 뒷면 윗줄 셋이 다 노래요.",
          },
        ],
      },
      {
        lead: "물고기 모양은 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 봐요(위를 보는 노란 코너 블럭은 앞-오른쪽).",
        cases: [
          {
            id: "oll-9",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
          { id: "oll-10", pre: "U", says: "앞면 윗줄은 가운데만 노래요." },
        ],
      },
      {
        lead: "노란 네모와 그 대각선 코너 블럭 하나가 위를 보면, 노란 네모를 앞-오른쪽에 두고 봐요.",
        cases: [
          {
            id: "oll-35",
            pre: "",
            says: "왼쪽 면과 뒷면 윗줄 가운데 스티커가 노래요.",
          },
          {
            id: "oll-37",
            pre: "U2",
            says: "뒷면 윗줄의 오른쪽 면 쪽 두 스티커가 노래요.",
          },
        ],
      },
    ],
    quiz: "oll-52",
  },
  "oll-knight": {
    intro:
      "여덟을 익혔어요. 기사 모양 넷은 가로줄을 왼쪽-오른쪽으로 두고, 어색한 모양 넷은 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고, 위를 보는 코너 블럭 자리로 둘씩 좁힌 뒤 옆면 윗줄로 가려요.",
    shapes: [
      {
        lead: "가로줄을 왼쪽-오른쪽으로 두었을 때 위를 보는 노란 코너 블럭을 뒤-오른쪽에 둘 수 있으면 OLL 16이나 OLL 13이에요.",
        cases: [
          {
            id: "oll-16",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-13",
            pre: "U2",
            says: "앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
        ],
      },
      {
        lead: "가로줄을 왼쪽-오른쪽으로 두었을 때 위를 보는 노란 코너 블럭을 앞-오른쪽에 둘 수 있으면 OLL 15나 OLL 14예요.",
        cases: [
          { id: "oll-15", pre: "", says: "앞면 윗줄은 가운데만 노래요." },
          {
            id: "oll-14",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
        ],
      },
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭 둘이 오른쪽이면 OLL 29나 OLL 42예요.",
        cases: [
          {
            id: "oll-29",
            pre: "",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
          { id: "oll-42", pre: "U", says: "왼쪽 면 윗줄 양 끝이 노래요." },
        ],
      },
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭 둘이 앞이면 OLL 30이나 OLL 41이에요.",
        cases: [
          {
            id: "oll-30",
            pre: "",
            says: "오른쪽 면 윗줄 뒤쪽 두 스티커가 노래요.",
          },
          { id: "oll-41", pre: "", says: "뒷면 윗줄 양 끝이 노래요." },
        ],
      },
    ],
    quiz: "oll-13",
  },
  "oll-l": {
    intro:
      "여섯을 익혔어요. 여섯 모두 위를 보는 노랑이 같은 L 모양이라, 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 옆면 윗줄의 노란 스티커로 가려요.",
    shapes: [
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 봐요.",
        cases: [
          {
            id: "oll-48",
            pre: "",
            says: "왼쪽 면 윗줄 양 끝과 앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-47",
            pre: "U'",
            says: "뒷면 윗줄 양 끝과 오른쪽 면 윗줄 앞쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-49",
            pre: "U'",
            says: "앞면 윗줄 셋이 다 노랗고, 오른쪽 면 윗줄 뒤쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-50",
            pre: "U2",
            says: "오른쪽 면 윗줄 셋이 다 노랗고, 앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-54",
            pre: "U'",
            says: "앞면 윗줄 셋이 다 노랗고, 뒷면 윗줄 양 끝이 노래요.",
          },
          {
            id: "oll-53",
            pre: "U2",
            says: "오른쪽 면 윗줄 셋이 다 노랗고, 왼쪽 면 윗줄 양 끝이 노래요.",
          },
        ],
      },
    ],
    quiz: "oll-53",
  },
  "oll-bolt": {
    intro:
      "여섯을 익혔어요. 큰 번개 둘은 가로줄을 왼쪽-오른쪽으로 두었을 때 위를 보는 노란 코너 블럭이 뒤-오른쪽과 앞-왼쪽이면 OLL 39, 뒤-왼쪽과 앞-오른쪽이면 OLL 40이에요. 작은 번개 넷은 노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 위를 보는 코너 블럭 자리로 둘씩 좁힌 뒤 앞면 윗줄로 가려요.",
    shapes: [
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭이 앞-왼쪽이면 OLL 7이나 OLL 12예요.",
        cases: [
          {
            id: "oll-7",
            pre: "",
            says: "앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
          { id: "oll-12", pre: "U'", says: "앞면 윗줄은 가운데만 노래요." },
        ],
      },
      {
        lead: "노란 엣지 블럭 둘을 뒤와 왼쪽에 두었을 때 위를 보는 노란 코너 블럭이 뒤-오른쪽이면 OLL 11이나 OLL 8이에요.",
        cases: [
          {
            id: "oll-11",
            pre: "",
            says: "앞면 윗줄 오른쪽 두 스티커가 노래요.",
          },
          {
            id: "oll-8",
            pre: "U",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
        ],
      },
    ],
    quiz: "oll-8",
  },
  "oll-dot": {
    intro:
      "여덟을 익혔어요. 위를 보는 노란 엣지 블럭이 없으면 위를 보는 노란 코너 블럭으로 좁혀요. 코너 블럭 둘이 대각선이면 OLL 17, 넷이면 OLL 20 하나뿐이에요. 나머지는 둘씩 같은 방향으로 쥐고 옆면 윗줄로 가려요.",
    shapes: [
      {
        lead: "위를 보는 노랑이 센터 블럭뿐이면 윗줄 셋이 노란 옆면을 왼쪽에 두고 봐요.",
        cases: [
          {
            id: "oll-2",
            pre: "",
            says: "왼쪽 면 윗줄 셋이 다 노랗고, 오른쪽 면 윗줄은 가운데만 노래요.",
          },
          {
            id: "oll-1",
            pre: "",
            says: "왼쪽 면 윗줄 셋이 다 노랗고, 오른쪽 면 윗줄 셋이 다 노래요.",
          },
        ],
      },
      {
        lead: "위를 보는 노란 코너 블럭이 하나면 그 코너 블럭을 앞-오른쪽에 두고 봐요.",
        cases: [
          { id: "oll-3", pre: "", says: "앞면 윗줄은 가운데만 노래요." },
          {
            id: "oll-4",
            pre: "U",
            says: "앞면 윗줄 왼쪽 두 스티커가 노래요.",
          },
        ],
      },
      {
        lead: "위를 보는 노란 코너 블럭이 이웃한 둘이면 위를 보는 노란 코너 블럭 둘을 뒤에 두고 봐요.",
        cases: [
          { id: "oll-18", pre: "", says: "앞면 윗줄 셋이 다 노래요." },
          { id: "oll-19", pre: "", says: "앞면 윗줄은 가운데만 노래요." },
        ],
      },
    ],
    quiz: "oll-4",
  },
};

/** 묶음 강 끝의 묶음 섞기 해 보기 */
function groupTry(key: LlLessonKey, body: string): LessonStep {
  return {
    kind: "try",
    body,
    cases: llGroupSetup(key),
    goal: "oll",
    mask: MASK,
  };
}

interface GroupSpec {
  key: LlLessonKey;
  title: string;
  summary: string;
  first: { body: string; caseId: string; quiz: LessonStep["quiz"] };
  last: string;
}

function groupLesson(g: GroupSpec): Lesson {
  const group = llGroup(g.key);
  if (!group) throw new Error(`묶음 없음: ${g.key}`);
  const spot = OLL_SPOTS[g.key];
  return {
    id: `cfop-${g.key}`,
    size: 3,
    title: g.title,
    summary: g.summary,
    drill: "oll",
    drillGroup: g.key,
    steps: [
      {
        kind: "quiz",
        body: g.first.body,
        setup: { alg: heldSetup(ollCase(g.first.caseId)) },
        mask: MASK,
        sheet: `ll-${g.key}` as SheetName,
        ...(g.first.quiz ? { quiz: g.first.quiz } : {}),
      },
      ...group.caseIds.flatMap(caseSteps),
      ...(spot ? [spotStep(spot)] : []),
      groupTry(g.key, g.last),
    ],
  };
}

const LAST = (n: string, how: string) =>
  `${n} 가운데 하나가 나와요. ${how} 「다른 상황」으로 모두 만나 보세요.`;

const ocll = groupLesson({
  key: "oll-ocll",
  title: "OLL: 엣지 블럭이 다 위를 볼 때",
  summary:
    "엣지 블럭은 다 위를 보고 코너 블럭만 남은 일곱이에요. 일곱 모두 2단계 노란 면 공식 그대로예요.",
  first: {
    body: "PLL 묶음 다섯을 익혔어요. 이제 OLL 57가지를 묶음별로 익혀요. OLL은 윗면을 한 번에 노랗게 하는 공식이고, 경우마다 1부터 57까지 번호가 붙어 있어요. 첫 묶음은 엣지 블럭이 다 위를 보고 코너 블럭만 남은 일곱이에요. 일곱 모두 2단계 노란 면 걸음에서 배운 공식 그대로라, 여기서는 번호와 모양을 알아보는 법, 쥐는 법을 다시 짚어요.",
    caseId: "oll-26",
    quiz: {
      question: "위를 보는 노란 코너 블럭은 몇 개인가요?",
      choices: ["없음", "하나", "둘"],
      answer: 1,
      why: "뒤-오른쪽 코너 블럭 하나만 노란 스티커가 위를 봐요. 안티수네 모양이에요.",
    },
  },
  last: LAST(
    "엣지 블럭이 다 위를 보는 일곱",
    "위를 보는 노란 코너 블럭 수로 좁히고 옆면 윗줄로 가린 뒤, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const tscw = groupLesson({
  key: "oll-tscw",
  title: "OLL: T 모양·네모·C 모양·W 모양",
  summary:
    "위를 보는 노랑이 T 모양·네모·C 모양·W 모양인 여덟이에요. OLL 45는 2단계 가로줄 공식 그대로이고, OLL 33에서 R U R' U'와 R' F R F' 두 덩어리를 세워요.",
  first: {
    body: "엣지 블럭이 다 위를 보는 일곱을 익혔어요. 이제 위를 보는 노랑이 T 모양·네모·C 모양·W 모양인 여덟을 익혀요. 여기 T 모양은 노란 엣지 가로줄 한쪽 끝에 위를 보는 코너 블럭 둘이 붙은 모양이라, 2단계 노란 면 걸음의 T 모양(엣지 블럭이 다 위를 볼 때, OLL 24)과 달라요. 모양마다 둘씩이고, 같은 모양 둘은 옆면 윗줄의 노란 스티커로 가려요. OLL 45는 2단계 가로줄 공식 그대로예요. OLL 33에서 R U R' U'와 R' F R F' 두 덩어리를 세우고, 뒤에서 이 두 덩어리를 자주 써요.",
    caseId: "oll-45",
    quiz: {
      question: "위를 보는 노랑은 어느 모양인가요?",
      choices: ["T 모양", "네모", "C 모양", "W 모양"],
      answer: 0,
      why: "노란 엣지 가로줄 오른쪽 끝에 위를 보는 코너 블럭 둘이 붙어 T 모양이에요.",
    },
  },
  last: LAST(
    "T 모양·네모·C 모양·W 모양 여덟",
    "모양을 보고 한 방향으로 쥔 뒤 옆면 윗줄로 가리고, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const ccp = groupLesson({
  key: "oll-ccp",
  title: "OLL: 코너 블럭만 맞음·P",
  summary:
    "코너 블럭은 다 위를 보고 엣지 블럭 둘만 뒤집힌 둘과 P 모양 넷이에요. OLL 44는 2단계 ㄱ자 공식 그대로예요.",
  first: {
    body: "T 모양·네모·C 모양·W 모양 여덟을 익혔어요. 이제 코너 블럭은 다 위를 보는데 엣지 블럭 둘만 뒤집힌 둘(OLL 28·57)과, 위를 보는 노랑이 P 모양인 넷을 익혀요. P 모양은 노란 네모 하나에 위를 보는 코너 블럭이 하나 더 붙은 모양이에요. OLL 44는 2단계 ㄱ자 공식 그대로예요.",
    caseId: "oll-57",
    quiz: {
      question: "뒤집힌 엣지 블럭 둘은 어떻게 놓였나요?",
      choices: ["이웃함", "마주 봄"],
      answer: 1,
      why: "앞과 뒤 엣지 블럭이 뒤집혀 마주 봐요. OLL 57이에요.",
    },
  },
  last: LAST(
    "코너 블럭이 다 위를 보는 둘과 P 모양 넷",
    "뒤집힌 엣지 블럭이나 P 모양을 보고 가린 뒤, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const ifish = groupLesson({
  key: "oll-ifish",
  title: "OLL: 가로줄·물고기",
  summary:
    "노란 엣지 가로줄만 위를 보는 넷과, 물고기 모양을 비롯한 넷이에요. OLL 51은 2단계 점 공식의 뒤 절반을 늘린 꼴이에요.",
  first: {
    body: "코너 블럭이 다 위를 보는 둘과 P 모양 넷을 익혔어요. 이제 노란 엣지 가로줄만 위를 보고 코너 블럭은 하나도 위를 보지 않는 넷, 그리고 노란 엣지 블럭 둘이 ㄱ자인 넷(물고기 모양 둘, 노란 네모와 그 대각선 코너 블럭 둘)을 익혀요. 물고기 모양은 ㄱ자 맞은편에 위를 보는 코너 블럭 하나가 붙은 모양이에요.",
    caseId: "oll-55",
    quiz: {
      question: "위를 보는 노란 코너 블럭은 몇 개인가요?",
      choices: ["없음", "하나", "둘"],
      answer: 0,
      why: "가로줄만 노랗고 코너 블럭은 하나도 위를 보지 않아요. 앞면·뒷면 윗줄이 셋 다 노란 OLL 55예요.",
    },
  },
  last: LAST(
    "가로줄 넷과 물고기 모양을 비롯한 넷",
    "모양을 보고 한 방향으로 쥔 뒤 옆면 윗줄로 가리고, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const knight = groupLesson({
  key: "oll-knight",
  title: "OLL: 기사·어색한 모양",
  summary:
    "기사 모양 넷과 어색한 모양 넷이에요. OLL 15는 OLL 16을, OLL 42는 OLL 41을 수마다 뒤집은 짝이에요.",
  first: {
    body: "가로줄과 물고기 모양을 익혔어요. 이제 기사 모양 넷과 어색한 모양 넷을 익혀요. 기사 모양은 노란 엣지 가로줄 한쪽에 위를 보는 코너 블럭 하나가 비스듬히 붙어, 장기·체스의 말이 가는 꼴처럼 보여요. 어색한 모양은 노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 코너 블럭 둘이 한 옆면에 이웃한 모양이에요. OLL 41·42는 2단계에서 배운 수네와 가로줄 공식으로 나뉘어요.",
    caseId: "oll-16",
    quiz: {
      question: "위를 보는 노란 코너 블럭은 어디에 있나요?",
      choices: ["앞-왼쪽", "앞-오른쪽", "뒤-왼쪽", "뒤-오른쪽"],
      answer: 3,
      why: "가로줄 오른쪽 끝 뒤에 위를 보는 코너 블럭 하나가 붙은 기사 모양이에요. OLL 16이에요.",
    },
  },
  last: LAST(
    "기사 모양 넷과 어색한 모양 넷",
    "가로줄이나 노란 엣지 블럭 둘로 쥔 뒤 위를 보는 코너 블럭 자리와 옆면 윗줄로 가리고, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const lShapes = groupLesson({
  key: "oll-l",
  title: "OLL: L",
  summary:
    "노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 코너 블럭이 없는 여섯이에요. OLL 48은 가로줄 공식의 가운데 덩어리를 두 번 친 꼴이에요.",
  first: {
    body: "기사 모양과 어색한 모양을 익혔어요. 이제 노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 코너 블럭이 하나도 없는 여섯(L 모양)을 익혀요. 여섯 모두 위를 보는 노랑이 같으니 옆면 윗줄의 노란 스티커로만 가려요. OLL 50·53은 바로 앞 OLL 49·54를 수마다 뒤집은 짝이에요.",
    caseId: "oll-48",
    quiz: {
      question: "위를 보는 노란 엣지 블럭 둘은 어디에 있나요?",
      choices: ["뒤와 왼쪽", "뒤와 오른쪽", "앞과 왼쪽", "앞과 오른쪽"],
      answer: 0,
      why: "뒤와 왼쪽 엣지 블럭이 위를 봐 ㄱ자를 이뤄요. OLL 48이에요.",
    },
  },
  last: LAST(
    "L 모양 여섯",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 옆면 윗줄로 가린 뒤, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const bolt = groupLesson({
  key: "oll-bolt",
  title: "OLL: 번개",
  summary:
    "위를 보는 노랑이 번개처럼 비스듬한 여섯이에요. OLL 7은 수네의 첫 수와 끝 수를 두 층으로 바꾼 꼴이에요.",
  first: {
    body: "L 모양 여섯을 익혔어요. 이제 위를 보는 노랑이 번개처럼 비스듬한 여섯을 익혀요. 작은 번개 넷은 노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 코너 블럭 하나가 붙은 모양, 큰 번개 둘은 노란 엣지 가로줄 양 끝에 위를 보는 코너 블럭이 대각선으로 붙은 모양이에요. OLL 8은 OLL 7을, OLL 40은 OLL 39를 좌우로 비춘 짝이에요.",
    caseId: "oll-7",
    quiz: {
      question: "위를 보는 노란 코너 블럭은 어디에 있나요?",
      choices: ["앞-왼쪽", "앞-오른쪽", "뒤-왼쪽", "뒤-오른쪽"],
      answer: 0,
      why: "뒤와 왼쪽 노란 엣지 블럭의 ㄱ자 끝, 앞-왼쪽에 위를 보는 코너 블럭이 붙었어요. OLL 7이에요.",
    },
  },
  last: LAST(
    "번개 모양 여섯",
    "작은 번개는 노란 엣지 블럭 둘로, 큰 번개는 가로줄로 쥐고 가린 뒤, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

const dot = groupLesson({
  key: "oll-dot",
  title: "OLL: 점",
  summary:
    "위를 보는 노란 엣지 블럭이 하나도 없는 여덟이에요. OLL 2는 2단계 점 공식 그대로예요.",
  first: {
    body: "번개 모양 여섯을 익혔어요. 마지막으로 위를 보는 노란 엣지 블럭이 하나도 없는 여덟을 익혀요. 위를 보는 노란 코너 블럭이 없거나 하나, 둘(이웃하거나 대각선), 넷이에요. OLL 2는 2단계 점 공식 그대로이고, OLL 3·4는 점 공식의 뒤 절반과 가로줄 공식으로 나뉘어요.",
    caseId: "oll-1",
    quiz: {
      question: "윗줄 셋이 다 노란 옆면은 몇 개인가요?",
      choices: ["하나", "둘"],
      answer: 1,
      why: "왼쪽 면과 오른쪽 면 윗줄이 셋 다 노래요. OLL 1이에요.",
    },
  },
  last: LAST(
    "점 여덟",
    "위를 보는 노란 코너 블럭으로 좁히고 옆면 윗줄로 가린 뒤, 쥐는 법대로 쥐고 공식을 쳐요.",
  ),
});

/** 묶음 강(권하는 차례, docs/57 2-2) */
export const OLL_GROUP_LESSONS: Lesson[] = [
  ocll,
  tscw,
  ccp,
  ifish,
  knight,
  lShapes,
  bolt,
  dot,
];

const ALL_OLL = LL_CASES.filter((c) => c.id.startsWith("oll-")).map(
  (c) => c.id,
);

const recognizeQuiz = (
  id: string,
  body: string,
  question: string,
  choices: string[],
  answer: number,
  why: string,
  sheet?: SheetName,
  pre: UpTurn = "",
): LessonStep => ({
  kind: "quiz",
  body,
  setup: { alg: `${heldSetup(ollCase(id))} ${pre}`.trim() },
  mask: MASK,
  ...(sheet ? { sheet } : {}),
  quiz: { question, choices, answer, why },
});

/**
 * 「OLL 57 한 번에 알아보기」: 위를 보는 노란 엣지 블럭 수(넷·둘·없음) → 둘이면 가로줄인지 ㄱ자인지 → 위를 보는 코너
 * 블럭 수로 묶음을 좁히고(시험이 엔진으로 갈래를 맞춰 봄), 이름 맞히기, 57 가운데 무작위 해 보기
 */
export const OLL_TREE = {
  e4: "엣지 블럭이 다 위를 볼 때 일곱(OLL 21–27)",
  e0: "점 여덟(OLL 1–4·17–20)",
  line: "가로줄이면 코너 블럭이 없을 때 가로줄 넷(OLL 51·56·52·55), 하나일 때 기사 모양 넷(OLL 16·15·13·14), 둘이 이웃할 때 T 모양·C 모양 넷(OLL 45·33·34·46), 둘이 대각선일 때 큰 번개 둘(OLL 39·40), 넷일 때 OLL 57이에요.",
  L: "ㄱ자면 코너 블럭이 없을 때 L 모양 여섯(OLL 48·47·49·50·54·53), 하나일 때 네모·물고기·작은 번개 여덟(OLL 6·5·9·10·7·8·11·12), 둘이 이웃할 때 P 모양·어색한 모양 여덟(OLL 44·43·31·32·29·30·41·42), 둘이 대각선일 때 W 모양과 네모·대각선 코너 넷(OLL 38·36·35·37), 넷일 때 OLL 28이에요.",
} as const;

export const OLL_RECOGNIZE: Lesson = {
  id: "cfop-oll-recognize",
  size: 3,
  title: "OLL 57 한 번에 알아보기",
  summary:
    "위를 보는 노란 엣지 블럭 수와 모양, 코너 블럭 수로 묶음을 좁히고, 57가지 가운데 무엇인지 알아본 뒤 바로 공식을 쳐요.",
  drill: "oll",
  drillGroup: "all",
  steps: [
    recognizeQuiz(
      "oll-45",
      "OLL 묶음 여덟을 모두 익혔어요. 이제 윗면이 57가지 가운데 무엇인지 바로 알아보는 법을 익혀요. 먼저 위를 보는 노란 엣지 블럭을 세요. 넷, 둘, 하나도 없음 셋 가운데 하나로만 생겨요.",
      "위를 보는 노란 엣지 블럭은 몇 개인가요?",
      ["넷", "둘", "하나도 없음"],
      1,
      "왼쪽과 오른쪽 엣지 블럭만 위를 봐 가로줄이에요.",
      "ll-oll-all",
    ),
    recognizeQuiz(
      "oll-22",
      `넷이면 ${OLL_TREE.e4}, 하나도 없으면 ${OLL_TREE.e0} 가운데 하나예요. 두 묶음 모두 위를 보는 노란 코너 블럭 수로 다시 좁혀요.`,
      "어느 묶음일까요?",
      ["엣지 블럭이 다 위를 볼 때", "점"],
      0,
      "엣지 블럭 넷이 모두 위를 봐요.",
    ),
    recognizeQuiz(
      "oll-34",
      `둘이면 가로줄인지 ㄱ자인지 보고, 위를 보는 노란 코너 블럭 수로 좁혀요. ${OLL_TREE.line}`,
      "가로줄이고 위를 보는 코너 블럭 둘이 이웃해요. 어느 것들 가운데 하나일까요?",
      ["가로줄 넷", "기사 모양 넷", "T 모양·C 모양 넷", "큰 번개 둘"],
      2,
      "가로줄에 이웃한 코너 블럭 둘이 붙었어요. 둘이 앞에 있어 C 모양이에요.",
    ),
    recognizeQuiz(
      "oll-29",
      OLL_TREE.L,
      "ㄱ자이고 위를 보는 코너 블럭 둘이 이웃해요. 어느 것들 가운데 하나일까요?",
      [
        "L 모양 여섯",
        "네모·물고기·작은 번개 여덟",
        "P 모양·어색한 모양 여덟",
        "W 모양과 네모·대각선 코너 넷",
      ],
      2,
      "ㄱ자에 이웃한 코너 블럭 둘이 붙었어요. 노란 네모가 생기지 않으니 어색한 모양이에요.",
    ),
    recognizeQuiz(
      "oll-53",
      "묶음을 좁혔으면 그 묶음 강의 가르기 쪽처럼 모양을 한 방향으로 쥐고 옆면 윗줄의 노란 스티커로 가려요.",
      "노란 엣지 블럭이 ㄱ자이고 위를 보는 코너 블럭이 없어요. 어느 것일까요?",
      ["OLL 48", "OLL 49", "OLL 54", "OLL 53"],
      3,
      "노란 엣지 블럭 둘이 뒤와 왼쪽에 있고, 오른쪽 면 윗줄 셋이 다 노랗고, 왼쪽 면 윗줄 양 끝이 노래요.",
      undefined,
      "U2",
    ),
    {
      kind: "try",
      body: "아래 두 층이 맞은 큐브에서 OLL 57가지 가운데 하나가 나와요. 위를 보는 노란 엣지 블럭과 코너 블럭으로 묶음을 좁히고, 어느 것인지 알아본 뒤 쥐는 법대로 쥐고 공식을 쳐요. 「다른 상황」으로 여러 번 해 보세요.",
      cases: { set: "oll", ids: ALL_OLL },
      goal: "oll",
      mask: MASK,
    },
  ],
};

/** CFOP 강의에 OLL 강을 놓는 차례(PLL 강 뒤, docs/57 2-1) */
export const OLL_LESSONS: Lesson[] = [...OLL_GROUP_LESSONS, OLL_RECOGNIZE];
