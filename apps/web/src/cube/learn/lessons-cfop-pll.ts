// CFOP 전체 PLL 21 강(docs/57 2-2·3절, 6절 3번): 묶음 강 다섯과 「PLL 21 한 번에 알아보기」.
// 강 짜임·제목은 docs/57 2-2 표 그대로다(머지 전에 사용자가 확인한다, 고정 규칙 1절 「해법의 단계 차례·구성」).
//
// 묶음 강 하나의 쪽: 첫머리(그 묶음 열람 표 `ll-pll-<묶음>`과 알아보기 문제) → 경우마다 시연(알아보는 법·쥐는 법·공식
// 덩어리)과 해 보기 → 묶음 섞기 해 보기(`llGroupSetup`). 강 끝은 그 묶음 연습과 다 익혔는지 확인으로 잇는다(`drillGroup`).
// 공식·덩어리·알아보는 법·쥐는 법은 `full-ll-picks.ts`의 고른 것(`LL_CASES`)을 그대로 쓰고, 여기는 덩어리마다 하는 일과
// 공식 짜임 한 문장만 둔다. 덩어리를 부르는 이름은 짓지 않는다(사용자가 정하는 중): 「R U R' U' 덩어리」처럼 수로 부른다.
//
// 시험 `cfop-pll-lessons.test.ts`가 엔진으로 본다: 시연 상황에서 공식이 마지막 층을 맞추는지, 덩어리를 이으면 공식인지,
// 덩어리 글의 「아래 두 층이 흐트러져요·돌아와요」, 쥐는 기준 고리가 헤드라이트·윗줄 셋 조각인지, 해 보기가 쥐는 법을 한 번
// 써야 하는지, 묶음 강을 합치면 PLL 21이 한 번씩인지.

import { obj, ro, subj, topic, wa } from "@/lib/josa";
import { LL_CASES, type LlCase, type LlLessonKey } from "./full-ll-picks";
import { type CaseLesson, CORNER_CASES, EDGE_CASES } from "./lessons-2look";
import { llGroup, llGroupSetup } from "./ll-groups";

import { invertAlg } from "./notation";
import type { AlgChunk, Lesson, LessonStep, SheetName } from "./types";

const MASK = "pll" as const;

/** 「pll-ua」 → 「Ua퍼뮤」(사이트가 굳은 이름으로 부르는 꼴, 2단계 강과 같다) */
export const permName = (id: string): string => {
  const s = id.slice(4);
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}퍼뮤`;
};

export function pllCase(id: string): LlCase {
  const c = LL_CASES.find((x) => x.id === id);
  if (!c) throw new Error(`PLL 경우 없음: ${id}`);
  return c;
}

/** 열람 표와 같은 모양(흰 면 아래, 그림 공식의 거꾸로, 쥐는 법대로 윗면 돌리기)을 만드는 공식 */
export const heldSetup = (c: LlCase): string =>
  `z2 ${invertAlg(c.picture)} ${c.auf}`.trim();

/** 시연이 치는 공식: 고른 공식과 그 뒤 윗면 돌리기 */
export const demoAlg = (c: LlCase): string =>
  `${c.alg} ${c.after ?? ""}`.trim();

/**
 * 경우마다 강 글: 공식 짜임 한 문장(`plan`), 덩어리마다 하는 일(`says`, `LL_CASES` 덩어리와 같은 차례·수), 쥐는 기준
 * 고리(`focus`, 시연 상태에서 쥐는 법이 말한 조각 자리). 공식 뒤 윗면 돌리기는 덩어리 하나를 더 붙인다
 */
interface CaseText {
  plan: string;
  says: string[];
  /** 2단계에서 덩어리로 나눠 배운 공식은 그 덩어리·글을 그대로 다시 쓴다(`says` 대신) */
  chunks?: AlgChunk[];
  focus?: string[];
}

/** 2단계 강의 그 공식 덩어리(lessons-2look.ts, 수와 글 그대로) */
function twoLookChunks(list: CaseLesson[], id: string): AlgChunk[] {
  const c = list.find((x) => x.id === id);
  if (!c) throw new Error(`2단계 덩어리 없음: ${id}`);
  return c.chunks;
}

const LEFT_LIGHTS = ["UFL", "UBL"];
const LEFT_BLOCK = ["UFL", "UL", "UBL"];

export const PLL_TEXT: Record<string, CaseText> = {
  "pll-ua": {
    plan: "2단계 엣지 자리 걸음에서 배운 Ua퍼뮤 공식 그대로예요. M은 L과 R 사이 가운데 층을 L과 같은 쪽으로 돌려요. M2로 열고 M2로 닫아요.",
    says: [],
    chunks: twoLookChunks(EDGE_CASES, "2look-pll-ua"),
    focus: ["UBL", "UB", "UBR"],
  },
  "pll-ub": {
    plan: "2단계에서 배운 Ub퍼뮤 공식 그대로예요. Ua퍼뮤의 U를 U'로 바꾼 것이에요.",
    says: [],
    chunks: twoLookChunks(EDGE_CASES, "2look-pll-ub"),
    focus: ["UBL", "UB", "UBR"],
  },
  "pll-h": {
    plan: "2단계에서 배운 H퍼뮤 공식 그대로예요. M2 U M2를 두 번 치고 그 사이에 U2를 넣은 꼴이에요.",
    says: [],
    chunks: twoLookChunks(EDGE_CASES, "2look-pll-h"),
  },
  "pll-z": {
    plan: "2단계에서 배운 Z퍼뮤 공식 그대로예요. 2단계 해 보기에서는 공식 뒤에 U'를 더 쳤는데, 위 층이 옆 센터와 어긋난 정도에 따라 공식 뒤 윗면 돌리기는 없거나 달라져요. 이 모양은 공식만으로 맞아요.",
    says: [],
    // 2단계 덩어리 가운데 공식 뒤 U'는 빼고(이 모양에서는 필요 없다) 공식 덩어리 셋만
    chunks: twoLookChunks(EDGE_CASES, "2look-pll-z").slice(0, 3),
    focus: ["UF", "UL"],
  },
  "pll-aa": {
    plan: "R' U R'와 R U' R'가 D2를 사이에 두고 한 쌍을 이뤄요. 오른쪽 층으로 코너 블럭 하나를 바꾸고, 아랫면을 반 바퀴 돌려 두고, 오른쪽 층을 되돌리며 다른 코너 블럭을 바꾼 뒤, 아랫면과 오른쪽 층을 되돌려요. 2×2 처음 맞추기를 배웠다면 위 층 코너 바꾸기 R' F R' B2 R F' R' B2 R2(B는 뒷면을 돌리는 수)를 큐브를 x로 굴려 친 것과 같아요.",
    says: [
      "x로 큐브를 굴려 앞면을 위로 쥐어요. 이제 U는 처음의 앞면, D는 처음의 뒷면이에요. R' U R'로 오른쪽 층의 코너 블럭을 바꿔요. 아래 두 층이 흐트러져요.",
      "아랫면을 반 바퀴 돌려 다른 코너 블럭을 오른쪽 층으로 데려와요.",
      "R U' R'로 오른쪽 층을 되돌리며 코너 블럭을 바꿔요.",
      "아랫면과 오른쪽 층을 되돌리고 x'로 처음처럼 쥐어요. 아래 두 층이 돌아오고 코너 블럭 셋이 돌아 있어요.",
    ],
    focus: ["UBL", "UBR"],
  },
  "pll-ab": {
    plan: "Aa퍼뮤를 거꾸로 친 공식이라 Aa퍼뮤와 함께 외워요. 코너 블럭 셋이 Aa퍼뮤와 반대로 돌아요.",
    says: [
      "Aa퍼뮤처럼 x로 큐브를 굴려 쥐고(U는 처음의 앞면, D는 처음의 뒷면) R2 D2로 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "오른쪽 층과 윗면으로 코너 블럭을 바꿔요.",
      "아랫면을 반 바퀴 돌려요.",
      "R U' R로 오른쪽 층을 되돌리고 x'로 처음처럼 쥐어요. 아래 두 층이 돌아와요.",
    ],
    focus: ["UFR", "UBR"],
  },
  "pll-e": {
    plan: "네 수짜리 덩어리 넷이 U와 U', D와 D'만 바꿔 되풀이돼요.",
    says: [
      "x'로 큐브를 굴려 윗면을 앞으로 쥐어요. 이제 U는 처음의 뒷면, D는 처음의 앞면이에요.",
      "R U' R' D예요. 아래 두 층이 흐트러져요.",
      "U'를 U로, D를 D'로 바꾼 덩어리예요. 아래 두 층이 돌아와요. 윗면은 아직 흐트러져 있어요.",
      "D'를 D로 바꿔 다시 쳐요.",
      "U를 U'로, D를 D'로 바꿔요. 아래 두 층이 돌아와요.",
      "x로 처음처럼 쥐어요.",
    ],
    focus: ["UFL", "UL"],
  },
  "pll-t": {
    plan: "2단계 코너 자리 걸음에서 배운 T퍼뮤 그대로예요. 2단계에서는 코너 블럭만 보고 헤드라이트가 한 면이면 T퍼뮤를 쳤지만, 이제는 엣지 블럭까지 이 모양(오른쪽 코너 블럭 둘과 왼쪽·오른쪽 엣지 블럭이 맞바뀜)일 때만 T퍼뮤 한 번으로 끝나요.",
    says: [],
    chunks: twoLookChunks(CORNER_CASES, "2look-pll-headlights"),
    focus: LEFT_LIGHTS,
  },
  "pll-jb": {
    plan: "T퍼뮤의 끝 네 수 R U R' F'를 먼저 치고, 이어서 T퍼뮤를 앞에서부터 R U R' U' R' F R2 U' R'까지 쳐요. T퍼뮤를 알면 새로 외울 것이 거의 없어요.",
    says: [
      "T퍼뮤의 끝 네 수 R U R' F'예요. 아래 두 층이 흐트러져요.",
      "T퍼뮤의 앞 아홉 수(R'까지) 그대로예요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_BLOCK,
  },
  "pll-f": {
    plan: "T퍼뮤에서 끝 F'만 뺀 열세 수를 R' U' F'와 U R 사이에 끼운 공식이에요.",
    says: [
      "R' U' F'로 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "T퍼뮤에서 끝 F'만 뺀 열세 수예요.",
      "U R로 마무리해요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_BLOCK,
  },
  "pll-ja": {
    plan: "오른쪽 층을 R'로 비켜 두고 왼쪽 층 L'로 흐트러뜨린 뒤, 오른쪽 층을 되돌리고 L로 닫아요.",
    says: [
      "R' U로 오른쪽 층을 비키고 L' U2로 왼쪽 층까지 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R U' R' U2 R로 오른쪽 층을 되돌리며 위 층 블럭을 옮겨요.",
      "L로 왼쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
    focus: ["UFL", "UF", "UFR"],
  },
  "pll-ra": {
    plan: "R U R D와 R' U' R D'가 아랫면을 돌렸다 되돌리는 한 쌍이에요.",
    says: [
      "R U' R' U'로 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R U R 뒤 D로 아랫면을 돌려요.",
      "R' U' R 뒤 D'로 아랫면을 되돌려요.",
      "R' U2 R'로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_LIGHTS,
  },
  "pll-rb": {
    plan: "R' U2 R U2로 열고, 가운데 R U R' U' 덩어리를 R' F와 R' F' R2로 감싼 뒤, 끝에 윗면을 돌려 맞춰요.",
    says: [
      "R' U2 R U2로 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R' F로 앞면까지 흐트러뜨려요.",
      "R U R' U' 덩어리예요. 2단계 노란 십자 가로줄 공식의 가운데 덩어리와 같아요.",
      "R' F' R2로 앞면과 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
      "윗면을 돌려 위 층 블럭을 옆 센터에 맞춰요.",
    ],
    focus: ["UFL", "UFR"],
  },
  "pll-y": {
    plan: "2단계 코너 자리 걸음에서 배운 Y퍼뮤 그대로예요. 2단계에서는 코너 블럭만 맞추면 돼 어느 쪽으로 쥐어도 됐지만, Y퍼뮤는 엣지 블럭 둘(뒤·왼쪽)도 함께 바꾸니 이제는 그 엣지 블럭까지 맞게 쥐어야 한 번에 끝나요.",
    says: [],
    chunks: twoLookChunks(CORNER_CASES, "2look-pll-diagonal"),
    focus: ["UFL", "UF", "UR", "UBR"],
  },
  "pll-v": {
    plan: "R' U R' U'로 열고, y로 쥔 방향을 바꾼 뒤 R' F' R2 U'·R' U R' F·R F 세 덩어리로 닫아요.",
    says: [
      "R' U R' U'로 오른쪽 층과 윗면을 번갈아 돌려요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "y로 큐브 전체를 U와 같은 쪽으로 돌려 쥐어요. 쥔 방향이 바뀌어 이제 앞-오른쪽·앞-왼쪽 짝만 흐트러져 있어요.",
      "R' F' R2 U'로 오른쪽 층과 앞면을 돌려요. 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝이 흐트러져 있어요.",
      "R' U R' F로 오른쪽 층과 앞면을 다시 돌려요. 흐트러진 것은 여전히 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝뿐이에요.",
      "R F로 흐트러진 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요. 끝나면 처음 오른쪽 면이 앞에 와 있어요.",
    ],
    focus: ["UFL"],
  },
  "pll-na": {
    plan: "「PLL: 이웃한 코너 블럭 둘 바꾸기」 강에서 배운 Jb퍼뮤를 R U R' U와 U2 R U' R' 사이에 끼운 공식이에요.",
    says: [
      "R U R' U로 열어요. 아래 두 층이 흐트러져요.",
      "「PLL: 이웃한 코너 블럭 둘 바꾸기」 강에서 배운 Jb퍼뮤 그대로예요.",
      "U2 R U' R'로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  "pll-nb": {
    plan: "R' U R U'로 열고, R' F' U' F로 앞면을 열었다 닫은 뒤, R U R' F와 R' F' R U' R로 마무리해요.",
    says: [
      "R' U R U'로 뒤-오른쪽 짝만 흐트러뜨려요. 아래 두 층이 흐트러져요.",
      "R' F' U' F로 앞면을 열었다 닫아요. 이제 앞-오른쪽·뒤-오른쪽 짝만 흐트러져 있어요.",
      "R U R' F로 앞-왼쪽 짝까지 흐트러뜨려요. 앞-오른쪽·앞-왼쪽·뒤-오른쪽 짝이 흐트러져 있어요.",
      "R' F' R U' R로 흐트러진 세 짝을 한꺼번에 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
  },
  "pll-ga": {
    plan: "앞 절반은 오른쪽 층과 윗면만 돌리고, 끝에 U'와 D를 함께 친 뒤 R' U R와 D'로 닫아요.",
    says: [
      "R2 U로 열어요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R' U R' U'로 오른쪽 층과 윗면을 번갈아 돌려요.",
      "R U' R2로 오른쪽 층을 다시 반 바퀴 돌려 둬요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "U'와 D를 함께 쳐요. 서로 다른 층이라 어느 쪽을 먼저 쳐도 같아요. 아랫면이 돌아가 네 짝 모두 흐트러져 있어요.",
      "R' U R 뒤 D'로 아랫면을 되돌리며 네 짝을 모두 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_LIGHTS,
  },
  "pll-gc": {
    plan: "Ga퍼뮤의 수마다 '를 붙이고 뗀 공식이라 Ga퍼뮤와 함께 외워요. 수의 차례는 그대로 두고 수마다 도는 방향만 반대로 바꾼 것이에요(R2는 그대로). 뒤에서는 이것을 「수마다 뒤집은」이라고도 불러요.",
    says: [
      "R2 U'로 열어요. 앞-오른쪽·뒤-오른쪽 짝만 흐트러져요. 아래 두 층이 흐트러져요.",
      "R U' R U로 오른쪽 층과 윗면을 번갈아 돌려요.",
      "R' U R2로 오른쪽 층을 다시 반 바퀴 돌려 둬요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "U와 D'를 함께 쳐요. 아랫면이 돌아가 네 짝 모두 흐트러져 있어요.",
      "R U' R'로 오른쪽 층을 올렸다 내려요.",
      "D로 아랫면을 되돌리며 네 짝을 모두 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_LIGHTS,
  },
  "pll-gd": {
    plan: "D'와 D 사이에 R U R' U' 덩어리를 끼워 오른쪽 층의 두 짝을 흐트러뜨리고, 오른쪽 층과 윗면을 번갈아 돌린 뒤 R2로 두 짝을 넣어요.",
    says: [
      "D'로 아랫면을 돌려요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "D로 아랫면을 되돌려요. 이제 앞-오른쪽·뒤-오른쪽 짝만 흐트러져 있어요.",
      "R2 U' R U'로 오른쪽 층을 반 바퀴 돌려 두고 윗면과 번갈아 돌려요.",
      "R' U R' U로 오른쪽 층과 윗면을 번갈아 돌려요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "R2로 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_LIGHTS,
  },
  "pll-gb": {
    plan: "바로 앞 Gd퍼뮤의 수마다 '를 붙이고 뗀 공식이라 Gd퍼뮤와 함께 외워요(R2는 그대로). 짜임도 Gd퍼뮤와 같아요.",
    says: [
      "D로 아랫면을 돌려요. 아래 두 층이 흐트러져요.",
      "R' U' R U예요. Gd퍼뮤의 R U R' U' 덩어리를 수마다 뒤집은 것이에요.",
      "D'로 아랫면을 되돌려요. 이제 앞-오른쪽·뒤-오른쪽 짝만 흐트러져 있어요.",
      "R2 U R' U로 오른쪽 층을 반 바퀴 돌려 두고 윗면과 번갈아 돌려요.",
      "R U' R U'로 오른쪽 층과 윗면을 번갈아 돌려요. 흐트러진 것은 여전히 앞-오른쪽·뒤-오른쪽 짝뿐이에요.",
      "R2로 두 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
    ],
    focus: LEFT_LIGHTS,
  },
};

/** 시연 덩어리: 고른 공식의 덩어리에 글을 붙이고, 공식 뒤 윗면 돌리기가 있으면 덩어리 하나를 더한다 */
export function pllChunks(c: LlCase): AlgChunk[] {
  const t = PLL_TEXT[c.id];
  if (!t) throw new Error(`강 글 없음: ${c.id}`);
  if (t.chunks) return t.chunks;
  const chunks = c.chunks.map((k, i) => ({
    moves: k.moves,
    says: t.says[i] ?? "",
  }));
  if (c.after)
    chunks.push({
      moves: c.after,
      says: t.says[c.chunks.length] ?? "",
    });
  return chunks;
}

/** 쥐는 법이 말한 자리 이름 → 해 보기가 한 번 돌아간 곳(윗면 U 한 번: 앞 → 왼쪽 → 뒤 → 오른쪽 → 앞) */
const AFTER_U: Record<string, string> = {
  앞: "왼쪽",
  왼쪽: "뒤",
  뒤: "오른쪽",
  오른쪽: "앞",
};

/** 쥐는 법이 「어느 쪽으로 쥐어도 돼요」인 경우(해 보기를 돌려 두지 않는다) */
export const anyGrip = (c: LlCase) => c.grip.startsWith("어느 쪽으로");

/**
 * 해 보기는 시연 모양에서 윗면을 U로 한 번 돌려 둔다(쥐는 법을 한 번 쓰게). 어느 쪽으로 쥐어도 되는 경우는 그대로
 */
export const trySetup = (c: LlCase): string =>
  anyGrip(c) ? heldSetup(c) : `${heldSetup(c)} U`;

export const tryAlg = (c: LlCase): string =>
  anyGrip(c) ? demoAlg(c) : `U' ${demoAlg(c)}`;

function tryBody(c: LlCase): string {
  const name = permName(c.id);
  if (anyGrip(c)) return `${obj(name)} 한 번 쳐 보세요.`;
  const m = c.grip.match(
    /^(헤드라이트|윗줄 셋이 같은 색인 옆면)[을를] (앞|뒤|왼쪽|오른쪽)에 두고/,
  );
  if (m) {
    const [, what, side] = m as unknown as [string, string, string];
    return `${subj(what)} ${AFTER_U[side]}에 있어요. U'로 ${side}에 옮겨 쥐고 ${obj(name)} 쳐 보세요.`;
  }
  return `윗면이 한 번 돌아가 있어요. ${c.grip} U'를 한 번 치면 그렇게 쥔 모양이 돼요. 그다음 ${obj(name)} 쳐 보세요.`;
}

/** 경우 하나의 두 쪽: 시연(알아보는 법 → 쥐는 법 → 공식 짜임과 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function caseSteps(id: string): LessonStep[] {
  const c = pllCase(id);
  const t = PLL_TEXT[id];
  if (!t) throw new Error(`강 글 없음: ${id}`);
  return [
    {
      kind: "demo",
      body: `${permName(id)}: ${c.look} ${c.grip} ${t.plan}`,
      setup: { alg: heldSetup(c) },
      alg: demoAlg(c),
      mask: MASK,
      chunks: pllChunks(c),
      ...(t.focus ? { focus: t.focus } : {}),
    },
    {
      kind: "try",
      body: tryBody(c),
      setup: { alg: trySetup(c) },
      alg: tryAlg(c),
      goal: "ll",
      mask: MASK,
    },
  ];
}

/** 묶음 강 끝의 묶음 섞기 해 보기 */
function groupTry(key: LlLessonKey, body: string): LessonStep {
  return {
    kind: "try",
    body,
    cases: llGroupSetup(key),
    goal: "ll",
    mask: MASK,
  };
}

/** 옆면 윗줄에서 나란히 같은 색인 두 스티커의 자리(헤드라이트를 왼쪽에 두고 볼 때) */
export type PairAt =
  | "앞면 왼쪽"
  | "앞면 오른쪽"
  | "오른쪽 면 앞쪽"
  | "오른쪽 면 뒤쪽"
  | "뒷면 오른쪽"
  | "뒷면 왼쪽";

const PAIR_WORDS: Record<PairAt, string> = {
  "앞면 왼쪽": "앞면 윗줄 왼쪽 두 스티커",
  "앞면 오른쪽": "앞면 윗줄 오른쪽 두 스티커",
  "오른쪽 면 앞쪽": "오른쪽 면 윗줄 앞쪽 두 스티커",
  "오른쪽 면 뒤쪽": "오른쪽 면 윗줄 뒤쪽 두 스티커",
  "뒷면 오른쪽": "뒷면 윗줄의 오른쪽 면 쪽 두 스티커",
  "뒷면 왼쪽": "뒷면 윗줄의 왼쪽 면 쪽 두 스티커",
};

/**
 * 헤드라이트가 한 면인 열둘을 한 방향에서 가르기(처음 보는 독자 검토: 경우마다 알아보는 방향이 달라 섞인 문제에서 가를
 * 수 없었다). 헤드라이트(윗줄 셋이 같은 옆면이면 그 옆면)를 왼쪽에 두면, 앞면·오른쪽 면·뒷면 윗줄에서 나란히 같은 색인
 * 두 스티커가 어디 있는지가 경우마다 다르다. `pre`는 쥐는 자리(시연 모양)에서 그 보기로 가는 윗면 돌리기라, 알아본 뒤에는
 * 그 거꾸로 쥐는 자리로 돌린다. 시험이 엔진으로 자리를 맞춰 본다
 */
export const LEFT_VIEW: Record<
  string,
  { pre: string; pairs: PairAt[]; say?: PairAt[] }
> = {
  "pll-aa": { pre: "U'", pairs: ["앞면 오른쪽", "오른쪽 면 앞쪽"] },
  "pll-ab": { pre: "U2", pairs: ["오른쪽 면 뒤쪽", "뒷면 오른쪽"] },
  "pll-t": { pre: "", pairs: ["앞면 왼쪽", "뒷면 왼쪽"] },
  "pll-ra": { pre: "", pairs: ["앞면 왼쪽"] },
  "pll-rb": { pre: "U", pairs: ["뒷면 왼쪽"] },
  "pll-ga": { pre: "", pairs: ["앞면 오른쪽"] },
  "pll-gb": { pre: "", pairs: ["오른쪽 면 뒤쪽"] },
  "pll-gc": { pre: "", pairs: ["뒷면 오른쪽"] },
  "pll-gd": { pre: "", pairs: ["오른쪽 면 앞쪽"] },
  // 윗줄 셋이 같은 옆면이 있는 셋은 앞면 윗줄만 봐도 갈린다(`say`)
  "pll-jb": {
    pre: "",
    pairs: ["앞면 오른쪽", "오른쪽 면 뒤쪽", "뒷면 왼쪽"],
    say: ["앞면 오른쪽"],
  },
  "pll-ja": {
    pre: "U",
    pairs: ["앞면 왼쪽", "오른쪽 면 앞쪽", "뒷면 오른쪽"],
    say: ["앞면 왼쪽"],
  },
  "pll-f": { pre: "", pairs: [] },
};

/** 헤드라이트를 왼쪽에 둔 보기에서 이 경우가 어떻게 보이나(한 문장) */
export function leftViewText(id: string): string {
  const v = LEFT_VIEW[id];
  if (!v) throw new Error(`왼쪽 보기 없음: ${id}`);
  const [a, b] = (v.say ?? v.pairs).map((p) => PAIR_WORDS[p]);
  const what = !a
    ? "나란히 같은 색인 두 스티커가 없는 모양이에요."
    : v.say
      ? `${subj(a)} 같은 색이에요.`
      : !b
        ? `${a}만 같은 색이에요.`
        : `${wa(a)} ${subj(b)} 같은 색이에요.`;
  return `${topic(permName(id))} ${what}`;
}

/** 알아본 뒤 쥐는 자리로 옮기기(보기와 쥐는 자리가 같으면 빈 글) */
export function leftViewTurn(id: string): string {
  const v = LEFT_VIEW[id];
  const c = pllCase(id);
  if (!v?.pre) return "";
  const m = c.grip.match(
    /^(헤드라이트|윗줄 셋이 같은 색인 옆면)[을를] (앞|뒤|왼쪽|오른쪽)에 두고/,
  );
  if (!m) throw new Error(`쥐는 자리 없음: ${id}`);
  const [, what, side] = m as unknown as [string, string, string];
  return `${topic(permName(id))} ${ro(invertAlg(v.pre))} ${obj(what)} ${side}에 옮겨 쥐어요.`;
}

/** 가르기 쪽: 헤드라이트를 왼쪽에 둔 보기로 그 경우들을 가르는 글과, 한 경우를 그 보기로 보인 문제 */
function spotStep(
  lead: string,
  ids: string[],
  quizId: string,
  question = "헤드라이트가 왼쪽에 있어요. 어느 것일까요?",
): LessonStep {
  const c = pllCase(quizId);
  const turns = ids.map(leftViewTurn).filter((x) => x !== "");
  const choices = ids.map(permName);
  return {
    kind: "quiz",
    body: [
      lead,
      ...ids.map(leftViewText),
      turns.length > 0
        ? `알아본 뒤에는 쥐는 자리로 옮겨요. ${turns.join(" ")} 나머지는 그대로 공식을 쳐요.`
        : "",
    ]
      .filter((x) => x !== "")
      // 경우마다 한 줄(쪽 글은 줄바꿈을 줄로 보인다)
      .join("\n"),
    setup: { alg: `${heldSetup(c)} ${LEFT_VIEW[quizId]?.pre ?? ""}`.trim() },
    mask: MASK,
    quiz: {
      question,
      choices,
      answer: choices.indexOf(permName(quizId)),
      why: leftViewText(quizId),
    },
  };
}

interface GroupSpec {
  key: LlLessonKey;
  title: string;
  summary: string;
  /** 첫 쪽 글과 문제(그 묶음 열람 표를 함께 보인다) */
  first: { body: string; caseId: string; quiz: LessonStep["quiz"] };
  /** 경우를 다 익힌 뒤, 섞기 해 보기 앞에 둘 가르기 쪽 */
  spot?: LessonStep;
  last: string;
}

function groupLesson(g: GroupSpec): Lesson {
  const group = llGroup(g.key);
  if (!group) throw new Error(`묶음 없음: ${g.key}`);
  const first = pllCase(g.first.caseId);
  return {
    id: `cfop-${g.key}`,
    size: 3,
    title: g.title,
    summary: g.summary,
    drill: "pll",
    drillGroup: g.key,
    steps: [
      {
        kind: "quiz",
        body: g.first.body,
        setup: { alg: heldSetup(first) },
        mask: MASK,
        sheet: `ll-${g.key}` as SheetName,
        ...(g.first.quiz ? { quiz: g.first.quiz } : {}),
      },
      ...group.caseIds.flatMap(caseSteps),
      ...(g.spot ? [g.spot] : []),
      groupTry(g.key, g.last),
    ],
  };
}

const edges = groupLesson({
  key: "pll-edges",
  title: "PLL: 엣지 블럭만 바꾸기",
  summary:
    "코너 블럭은 그대로 두고 엣지 블럭만 자리를 바꾸는 넷이에요. 넷 모두 2단계에서 배운 공식이에요.",
  first: {
    // 「PLL 공식」으로 찾아 이 강에 바로 온 사람에게 PLL·퍼뮤·헤드라이트 뜻을 먼저 알린다(OLL 첫 강과 같은 꼴, docs/47 16-80)
    body: "PLL은 윗면이 노래진 뒤 위 층 조각의 자리를 한 번에 맞추는 공식이고, 21가지가 있어요. 공식 이름의 「퍼뮤」는 조각의 자리를 바꾸는 공식을 부르는 말이에요(영어 permutation). 전체 PLL을 엣지 블럭만 자리를 바꾸는 넷부터 익혀요. 넷 모두 2단계 엣지 자리 걸음에서 배운 공식 그대로라, 여기서는 모양을 알아보는 법과 쥐는 법을 다시 짚어요. 옆면 윗줄 양 끝의 두 코너 스티커가 같은 색인 옆면을 「헤드라이트」라고 해요. 코너 블럭이 모두 서로 맞아 있어서 네 옆면 모두 헤드라이트예요. 윗줄 셋이 모두 같은 색인 옆면은 그 옆면의 코너 블럭 둘과 엣지 블럭이 서로 맞은 옆면이에요. 위 층이 옆 센터와 어긋나 있어도 이 옆면은 그대로 보여요. 2단계에서는 이 옆면을 뒤에 두려고 큐브 전체를 y로 돌려 쥐었지만, 이제는 윗면을 U로 돌려 옮겨요. 위 층 블럭끼리의 관계는 윗면을 돌려도 바뀌지 않고, 공식을 친 뒤 윗면을 돌려 맞추면 되니까요. 표에서 화살표는 조각이 갈 자리이고, 엣지 블럭은 흰 줄, 코너 블럭은 검은 줄이에요. 어느 PLL이든 공식을 친 뒤 위 층 블럭이 옆 센터와 어긋나 있으면 윗면을 돌려 맞춰요.",
    caseId: "pll-z",
    quiz: {
      question: "이 큐브는 넷 가운데 어느 것일까요?",
      choices: ["Ua퍼뮤", "Ub퍼뮤", "H퍼뮤", "Z퍼뮤"],
      answer: 3,
      why: "네 옆면 모두 헤드라이트이고, 가운데 스티커가 이웃한 옆면 헤드라이트 색이에요. 이웃한 엣지 블럭 두 쌍이 맞바뀐 Z퍼뮤예요.",
    },
  },
  last: "엣지 블럭만 바꾸는 넷 가운데 하나가 나와요. 어느 것인지 알아보고, 쥐는 법대로 윗면을 돌려 쥔 뒤 공식을 쳐요. 「다른 상황」으로 넷을 모두 만나 보세요.",
});

const corners = groupLesson({
  key: "pll-corners",
  title: "PLL: 코너 블럭만 바꾸기",
  summary:
    "엣지 블럭은 그대로 두고 코너 블럭만 자리를 바꾸는 셋이에요. Aa·Ab는 셋이 돌고 E는 두 쌍이 맞바뀌어요.",
  first: {
    body: "엣지 블럭만 바꾸는 넷을 익혔어요. 이제 엣지 블럭 넷은 서로 맞아 있고(윗면을 돌리면 넷 모두 제자리) 코너 블럭만 자리를 바꾸는 셋을 익혀요. Aa퍼뮤와 Ab퍼뮤는 코너 블럭 셋이 돌아 헤드라이트가 한 면이고, E퍼뮤는 코너 블럭 두 쌍이 맞바뀌어 헤드라이트가 없어요. 공식에 나오는 x는 큐브 전체를 R 쪽으로 굴리는 수(x'는 거꾸로)이고, D는 아랫면을 돌리는 수예요.",
    caseId: "pll-e",
    quiz: {
      question: "이 큐브에는 헤드라이트가 몇 면 있나요?",
      choices: ["한 면", "하나도 없음"],
      answer: 1,
      why: "어느 옆면도 윗줄 양 끝이 같은 색이 아니에요. 엣지 블럭 넷이 서로 맞아 있으니 코너 블럭 두 쌍이 맞바뀐 E퍼뮤예요.",
    },
  },
  spot: spotStep(
    "셋을 익혔어요. 헤드라이트가 있으면 Aa퍼뮤인지 Ab퍼뮤인지 가려야 해요. 헤드라이트를 왼쪽에 두고 보면 둘이 달라요.",
    ["pll-aa", "pll-ab"],
    "pll-ab",
  ),
  last: "코너 블럭만 바꾸는 셋 가운데 하나가 나와요. 헤드라이트가 있으면 왼쪽에 두고 Aa퍼뮤·Ab퍼뮤 가운데 어느 것인지 가린 뒤 쥐는 자리로 옮겨 쥐고, 없으면 E퍼뮤예요. 「다른 상황」으로 셋을 모두 만나 보세요.",
});

const adjacent = groupLesson({
  key: "pll-adjacent",
  title: "PLL: 이웃한 코너 블럭 둘 바꾸기",
  summary:
    "헤드라이트가 한 면이고 이웃한 코너 블럭 둘이 맞바뀐 여섯이에요. Jb·F는 T퍼뮤에 몇 수를 붙여 외워요.",
  first: {
    body: "코너 블럭만 바꾸는 셋을 익혔어요. 이제 이웃한 코너 블럭 둘과 엣지 블럭 둘이 함께 맞바뀐 여섯을 익혀요. 여섯 모두 헤드라이트가 한 면이에요. T퍼뮤는 2단계에서 배웠지만, 2단계처럼 헤드라이트가 한 면이라고 늘 T퍼뮤를 치지는 않아요. 헤드라이트가 한 면인 경우는 열두 가지라 엣지 블럭까지 보고 골라요. Jb퍼뮤와 F퍼뮤는 T퍼뮤를 품고 있어서 T퍼뮤에 몇 수를 붙여 외워요. Ja퍼뮤·Jb퍼뮤·F퍼뮤는 헤드라이트 옆면의 윗줄 셋이 모두 같은 색이에요. 옆면 윗줄에 나란히 같은 색인 두 스티커(코너 블럭 스티커와 그 옆 엣지 블럭 스티커)는 그 코너 블럭과 엣지 블럭이 서로 바르게 붙어 있다는 표시라, 섞인 큐브에서 여섯을 가를 때 써요.",
    caseId: "pll-jb",
    quiz: {
      question: "윗줄 셋이 같은 색인 옆면은 어디에 있나요?",
      choices: ["왼쪽", "오른쪽", "앞", "뒤"],
      answer: 0,
      why: "왼쪽 옆면 윗줄 셋이 모두 같은 색이에요. 그 옆면을 왼쪽에 둔 채 앞면 윗줄 오른쪽 두 스티커가 같은 색이면 Jb퍼뮤예요.",
    },
  },
  spot: spotStep(
    "여섯을 익혔어요. 섞인 큐브에서 여섯을 가르려면 헤드라이트(윗줄 셋이 같은 옆면이면 그 옆면)를 왼쪽에 두고, 앞면·오른쪽 면·뒷면 윗줄에서 나란히 같은 색인 두 스티커를 찾아요. 먼저 헤드라이트 옆면의 윗줄 셋이 모두 같은 색이면 Jb퍼뮤·Ja퍼뮤·F퍼뮤, 아니면 T퍼뮤·Ra퍼뮤·Rb퍼뮤 가운데 하나예요.",
    ["pll-t", "pll-ra", "pll-rb", "pll-jb", "pll-ja", "pll-f"],
    "pll-ra",
    "헤드라이트가 왼쪽에 있고 윗줄 셋이 같은 옆면은 없어요. 어느 것일까요?",
  ),
  last: "이웃한 코너 블럭 둘을 바꾸는 여섯 가운데 하나가 나와요. 헤드라이트를 왼쪽에 두고 어느 것인지 가린 뒤, 쥐는 자리로 옮겨 쥐고 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const diagonal = groupLesson({
  key: "pll-diagonal",
  title: "PLL: 대각선 코너 블럭 둘 바꾸기",
  summary:
    "헤드라이트가 없고 대각선으로 놓인 코너 블럭 둘이 맞바뀐 넷이에요. Na는 Jb퍼뮤를 품고 있어요.",
  first: {
    body: "이웃한 코너 블럭 둘을 바꾸는 여섯을 익혔어요. 이제 대각선으로 놓인 코너 블럭 둘과 엣지 블럭이 함께 맞바뀐 넷을 익혀요. 넷 모두 헤드라이트가 없어요. Y퍼뮤는 2단계에서 배웠지만, 이제는 엣지 블럭까지 맞게 쥐어야 해요. Na퍼뮤는 「PLL: 이웃한 코너 블럭 둘 바꾸기」 강의 Jb퍼뮤를 품고 있어요.\nNa퍼뮤·Nb퍼뮤는 네 옆면 모두 나란히 같은 색인 두 스티커가 있어 어느 쪽으로 쥐어도 돼요.",
    caseId: "pll-v",
    quiz: {
      question:
        "같은 색 두 스티커가 양쪽에서 둘러싼 코너 블럭은 어디에 있나요?",
      choices: ["앞-왼쪽", "앞-오른쪽", "뒤-왼쪽", "뒤-오른쪽"],
      answer: 0,
      why: "앞면 윗줄 왼쪽 두 스티커와 왼쪽 면 윗줄 앞쪽 두 스티커가 각각 같은 색이고, 그 사이 코너 블럭이 앞-왼쪽이에요. V퍼뮤는 이 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
    },
  },
  spot: {
    kind: "quiz",
    body: [
      "넷을 익혔어요. 넷 모두 헤드라이트가 없으니, 옆면 윗줄에 나란히 같은 색인 두 스티커가 어디에 있는지로 가려요.",
      "네 옆면 모두 있으면 Na퍼뮤나 Nb퍼뮤예요. 각 옆면을 마주 보아 오른쪽 두 스티커면 Na퍼뮤, 왼쪽 두 스티커면 Nb퍼뮤예요.",
      "두 옆면에만 있고, 둘이 한 코너 블럭을 사이에 두고 붙어 있으면 V퍼뮤, 서로 다른 코너 블럭에 붙어 있으면 Y퍼뮤예요.",
      "알아본 뒤에는 쥐는 법대로 쥐고 공식을 쳐요.",
    ].join("\n"),
    setup: { alg: heldSetup(pllCase("pll-y")) },
    mask: MASK,
    quiz: {
      question: "헤드라이트가 없어요. 어느 것일까요?",
      choices: ["Y퍼뮤", "V퍼뮤", "Na퍼뮤", "Nb퍼뮤"],
      answer: 0,
      why: "나란히 같은 색인 두 스티커가 앞면과 오른쪽 면에만 있고, 서로 다른 코너 블럭에 붙어 있어요.",
    },
  },
  last: "대각선 코너 블럭 둘을 바꾸는 넷 가운데 하나가 나와요. 어느 것인지 알아보고, 쥐는 법대로 쥔 뒤 공식을 쳐요. 「다른 상황」으로 넷을 모두 만나 보세요.",
});

const g = groupLesson({
  key: "pll-g",
  title: "PLL: G퍼뮤 넷",
  summary:
    "코너 블럭 셋과 엣지 블럭 셋이 함께 도는 넷이에요. 넷 모두 헤드라이트를 왼쪽에 두고 쥐고, Gc는 Ga퍼뮤와, Gb는 Gd퍼뮤와 함께 외워요.",
  first: {
    body: "대각선 코너 블럭 둘을 바꾸는 넷을 익혔어요. 마지막으로 코너 블럭 셋과 엣지 블럭 셋이 함께 도는 넷(G퍼뮤 넷)을 익혀요. 넷 모두 헤드라이트가 한 면이고, 넷 모두 헤드라이트를 왼쪽에 두고 쥐어요. 그때 나란히 같은 색인 두 스티커가 어디에 붙는지로 가려요. 공식은 둘씩 함께 외우는 꼴이라 Ga퍼뮤와 Gc퍼뮤, Gd퍼뮤와 Gb퍼뮤 차례로 익혀요. 표의 화살표 가운데 검은 줄 셋이 코너 블럭, 흰 줄 셋이 엣지 블럭이에요.",
    caseId: "pll-gb",
    quiz: {
      question: "헤드라이트는 어디에 있나요?",
      choices: ["왼쪽", "오른쪽", "앞", "뒤"],
      answer: 0,
      why: "왼쪽 옆면 윗줄 양 끝이 같은 색이에요. 헤드라이트를 왼쪽에 둔 채 오른쪽 면 윗줄 뒤쪽 두 스티커가 같은 색이면 Gb퍼뮤예요.",
    },
  },
  spot: spotStep(
    "넷을 익혔어요. 헤드라이트를 왼쪽에 두면 나란히 같은 색인 두 스티커가 넷 모두 한 곳에만 있고, 그 자리가 서로 달라요.",
    ["pll-ga", "pll-gc", "pll-gd", "pll-gb"],
    "pll-gd",
  ),
  last: "G퍼뮤 넷 가운데 하나가 나와요. 헤드라이트를 왼쪽에 두고 나란히 같은 색인 두 스티커가 어디 붙었는지로 어느 것인지 가린 뒤 공식을 쳐요. 「다른 상황」으로 넷을 모두 만나 보세요.",
});

/** 묶음 강(권하는 차례, docs/57 2-2) */
export const PLL_GROUP_LESSONS: Lesson[] = [
  edges,
  corners,
  adjacent,
  diagonal,
  g,
];

const ALL_PLL = LL_CASES.filter((c) => c.id.startsWith("pll-")).map(
  (c) => c.id,
);

const nameQuiz = (
  id: string,
  body: string,
  choices: string[],
  why: string,
): LessonStep => {
  const c = pllCase(id);
  return {
    kind: "quiz",
    body,
    setup: { alg: heldSetup(c) },
    mask: MASK,
    quiz: {
      question: "이 큐브는 어느 것일까요?",
      choices,
      answer: choices.indexOf(permName(id)),
      why,
    },
  };
};

/** 「PLL 21 한 번에 알아보기」: 헤드라이트 수로 묶음을 좁히는 법 → 이름 맞히기 → 21 가운데 무작위 해 보기 */
export const PLL_RECOGNIZE: Lesson = {
  id: "cfop-pll-recognize",
  size: 3,
  title: "PLL 21 한 번에 알아보기",
  summary:
    "헤드라이트 수로 묶음을 좁히고, 21가지 가운데 무엇인지 알아본 뒤 바로 공식을 쳐요.",
  drill: "pll",
  drillGroup: "all",
  steps: [
    {
      kind: "quiz",
      body: "PLL 묶음 다섯을 모두 익혔어요. 이제 마지막 층이 21가지 가운데 무엇인지 바로 알아보는 법을 익혀요. 먼저 헤드라이트가 몇 면인지 세요. 윗줄 셋이 모두 같은 색인 옆면도 양 끝이 같은 색이니 헤드라이트로 세요. 헤드라이트는 네 면, 한 면, 하나도 없음 셋 가운데 하나로만 생겨요.",
      setup: { alg: heldSetup(pllCase("pll-ga")) },
      mask: MASK,
      sheet: "ll-pll-all",
      quiz: {
        question: "이 큐브에는 헤드라이트가 몇 면 있나요?",
        choices: ["네 면", "한 면", "하나도 없음"],
        answer: 1,
        why: "왼쪽 옆면 윗줄 양 끝만 같은 색이에요.",
      },
    },
    {
      kind: "quiz",
      body: "헤드라이트가 네 면이면 코너 블럭이 모두 서로 맞은 거예요. 엣지 블럭만 바꾸는 넷(Ua퍼뮤·Ub퍼뮤·H퍼뮤·Z퍼뮤) 가운데 하나예요.",
      setup: { alg: heldSetup(pllCase("pll-h")) },
      mask: MASK,
      quiz: {
        question: "헤드라이트가 네 면이에요. 어느 묶음일까요?",
        choices: [
          "엣지 블럭만 바꾸기",
          "코너 블럭만 바꾸기",
          "이웃한 코너 블럭 둘 바꾸기",
          "G퍼뮤 넷",
        ],
        answer: 0,
        why: "코너 블럭이 모두 서로 맞았으니 엣지 블럭만 자리를 바꾸면 돼요.",
      },
    },
    {
      kind: "quiz",
      body: "헤드라이트가 하나도 없으면 옆면 윗줄에 나란히 같은 색인 두 스티커가 있는지 봐요. 하나도 없으면 E퍼뮤, 있으면 대각선 코너 블럭 둘을 바꾸는 넷(Y퍼뮤·V퍼뮤·Na퍼뮤·Nb퍼뮤) 가운데 하나예요.",
      setup: { alg: heldSetup(pllCase("pll-y")) },
      mask: MASK,
      quiz: {
        question:
          "헤드라이트가 없고, 앞면 윗줄 왼쪽 두 스티커가 같은 색이에요. 어느 묶음일까요?",
        choices: ["코너 블럭만 바꾸기(E퍼뮤)", "대각선 코너 블럭 둘 바꾸기"],
        answer: 1,
        why: "나란히 같은 색인 두 스티커가 있으니 E퍼뮤가 아니에요. 대각선 코너 블럭 둘을 바꾸는 넷 가운데 하나예요.",
      },
    },
    spotStep(
      "헤드라이트가 한 면이면 열두 가지 가운데 하나예요. 모두 헤드라이트를 왼쪽에 두고 가려요. 먼저 헤드라이트 옆면의 윗줄 셋이 모두 같은 색이면 Ja퍼뮤·Jb퍼뮤·F퍼뮤 셋 가운데 하나예요. 그 옆면을 왼쪽에 두고 앞면·오른쪽 면·뒷면 윗줄에서 나란히 같은 색인 두 스티커를 찾아요.",
      ["pll-jb", "pll-ja", "pll-f"],
      "pll-f",
      "왼쪽 옆면 윗줄 셋이 모두 같은 색이에요. 어느 것일까요?",
    ),
    spotStep(
      "윗줄 셋이 같은 옆면이 없으면 남은 아홉 가지 가운데 하나예요. 헤드라이트를 왼쪽에 두고 나란히 같은 색인 두 스티커를 찾아요.",
      [
        "pll-t",
        "pll-ra",
        "pll-rb",
        "pll-aa",
        "pll-ab",
        "pll-ga",
        "pll-gb",
        "pll-gc",
        "pll-gd",
      ],
      "pll-gc",
    ),
    nameQuiz(
      "pll-nb",
      "헤드라이트가 없고 네 옆면 모두 나란히 같은 색인 두 스티커가 있어요.",
      ["Y퍼뮤", "V퍼뮤", "Na퍼뮤", "Nb퍼뮤"],
      "네 옆면 모두 같은 색 두 스티커가 있는데, 각 옆면을 마주 보면 왼쪽 두 스티커예요. Na퍼뮤는 오른쪽 두 스티커예요.",
    ),
    {
      kind: "try",
      body: "윗면이 노란 큐브에서 PLL 21가지 가운데 하나가 나와요. 헤드라이트 수로 묶음을 좁히고, 어느 것인지 알아본 뒤 쥐는 법대로 쥐고 공식을 쳐요. 「다른 상황」으로 여러 번 해 보세요.",
      cases: { set: "pll", ids: ALL_PLL },
      goal: "ll",
      mask: MASK,
    },
  ],
};

/** CFOP 강의에 PLL 강을 놓는 차례(첫 강 「전체 OLL·PLL로 넓히기」 바로 뒤) */
export const PLL_LESSONS: Lesson[] = [...PLL_GROUP_LESSONS, PLL_RECOGNIZE];
