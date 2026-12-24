// 큐브 맞추기 배우기·훈련 자료의 모양(docs/47 8절). 화면과 엔진은 이 자료를 읽기만 한다.
// 공식은 모두 WCA 표기 문자열이다(R U R' U', Rw, 2R, M E S, x y z). 기본 방향은 위 흰색·앞 초록·오른쪽 빨강.
import type { TwistFirstStageId } from "./twist-first-path";

export type CubeSize = 2 | 3 | 4 | 5 | 6 | 7;

/**
 * 맞아 있어야 할 조각 묶음 이름. "직접 해보기"의 통과 조건이다.
 * 엔진에서 구현할 것: 각 이름을 "어느 조각이 센터 색 기준으로 제자리·제방향인가"로 판정한다.
 * 큐브를 어느 쪽으로 들고 있든 센터 색으로 본다(흰 십자는 흰 센터가 위든 아래든 같다).
 */
export const GOALS = {
  solved: "다 맞춤",
  // 그림 큐브(docs/55): 센터 블럭 방향까지 다 맞음(`isSolved(…, { orientCenters: true })`)
  "picture-solved": "그림 큐브 다 맞춤(센터 방향까지)",
  // 조각 하나(3×3 「큐브의 조각」). 이름은 엔진 pieceName(닿은 면 U·D, F·B, R·L 차례)
  "piece:UFR": "흰-초록-빨강 코너 블럭이 제자리·바른 방향",
  "piece:UF": "흰-초록 엣지 블럭이 제자리·바른 방향",
  "white-cross": "흰 십자(흰 엣지 넷이 옆 센터 색까지 맞음)",
  cross: "십자(CFOP: 흰 엣지 넷, 흰 면이 아래)",
  "first-layer": "첫 층(흰 십자 + 흰 코너 넷)",
  "second-layer": "둘째 층까지(첫 층 + 가운데 줄 엣지 넷)",
  f2l: "F2L(아래 두 층 전부)",
  "f2l-pair:FR": "앞-오른쪽 자리 짝(코너 블럭+엣지 블럭)",
  "f2l-pair:FL": "앞-왼쪽 자리 짝",
  "f2l-pair:BR": "뒤-오른쪽 자리 짝",
  "f2l-pair:BL": "뒤-왼쪽 자리 짝",
  "yellow-cross": "노란 십자(아래 두 층 + 윗면 엣지 넷이 노란색 위)",
  oll: "윗면 한 색(아래 두 층 + 윗면 스티커 아홉이 노랑)",
  "yellow-corners":
    "위 코너 자리까지(윗면 노랑 + 코너 넷이 제자리, 윗면 돌리기로 맞출 수 있으면 됨)",
  ll: "위 층까지 다 맞음(윗면 돌리기 하나 남아도 됨)",
  "yellow-edges":
    "옆면 맞추기까지(노란 십자 + 위 엣지 넷의 옆색이 센터와 맞음, 윗면 돌리기 하나는 봐줌)",
  "ll-corners-placed":
    "코너 자리까지(위 엣지 맞음 + 위 코너 넷이 제자리, 방향은 안 봄)",
  // 2×2 목표 글(2026-12-05 2×2 처음 온 사람 점검): 센터 블럭이 없어 「옆색까지 맞음」은 색끼리 맞추는 말이 되고 뜻을
  // 알린 적도 없었다. 강 글처럼 제자리·방향으로 쓴다
  "2x2-first-layer": "2×2 첫 층(흰 코너 넷이 모두 제자리에 바른 방향으로)",
  "2x2-top-face": "2×2 윗면 한 색(첫 층 + 윗면 노랑)",
  "2x2-corners-placed":
    "2×2 위 코너 자리(첫 층 + 위 코너 넷이 제자리, 방향은 안 봄)",
  "2x2-first-face": "2×2 오르테가 첫 면(흰 스티커 넷이 한 면, 제자리는 안 봄)",
  "2x2-both-faces":
    "2×2 오르테가 위아래 면(흰 면·노란 면 모두, 제자리는 안 봄)",
  centers: "큰 큐브 센터 맞춤(면마다 센터 블럭이 한 색)",
  "edges-paired": "큰 큐브 엣지 묶기(센터 맞음 + 엣지 열둘이 모두 묶임)",
  "edge-pair:UF": "큰 큐브 엣지 하나 묶기(위-앞 엣지 자리가 한 엣지로 묶임)",
  "edges-ten":
    "큰 큐브 엣지 열 묶기(센터 맞음, 안 묶인 엣지 자리가 둘 이하, 마지막 둘은 다음 강)",
  // 다른 해법(judge-methods.ts). 자리는 지금 들고 있는 방향으로 본다
  "roux-fb": "루 첫 블록(왼쪽 1×2×3)",
  "roux-sb": "루 두 블록(왼쪽·오른쪽 1×2×3)",
  cmll: "두 블록 + 위 코너(윗면 돌리기 하나는 남아도 됨)",
  "lse-eo": "위 코너까지 + 엣지 방향(흰·노랑 스티커가 위아래)",
  "lse-ulur": "엣지 방향 + 왼쪽·오른쪽 위 엣지",
  eo: "엣지 방향(나쁜 엣지 없음)",
  eoline: "EO라인(엣지 방향 + 아래 앞·뒤 엣지)",
  "zz-left": "EO라인 + 왼쪽 블록",
  "petrus-222": "페트루스 2×2×2(왼쪽-뒤-아래)",
  "petrus-223": "페트루스 2×2×3(왼쪽 아래 두 층)",
  // 판정은 지금 쥔 방향의 윗면에 닿지 않는 조각 모두(바닥 색은 안 봄, judge-methods.ts)
  "petrus-f2l": "아래 두 층(F2L)",
  "yau-ud-centers": "4×4 흰·노랑 센터(맞은편 두 면)",
  "yau-cross3": "4×4 흰·노랑 센터 + 흰 십자 엣지 셋",
  "yau-centers": "4×4 센터 여섯 + 흰 십자 엣지 셋",
  "yau-cross": "4×4 센터 여섯 + 흰 십자 엣지 넷",
  // 코너 먼저(judge-methods.ts). 코너 여덟까지는 센터 기준, 엣지 열둘은 가운데 층이 돌아 센터 대신 코너 블럭 기준
  "cf-white-corners": "코너 먼저 첫 층 코너(흰 코너 넷, 엣지는 안 봄)",
  "cf-corners-placed":
    "코너 먼저 위 코너 자리(흰 코너 넷 + 위 코너 넷이 제자리, 위 코너 방향·엣지는 안 봄)",
  "cf-corners": "코너 여덟(센터 기준 제자리·바른 방향, 엣지는 안 봄)",
  "cf-white-edges":
    "코너 여덟 + 흰 엣지 넷(코너 블럭 기준, 가운데 층 센터는 안 봄)",
  "cf-yellow-edges":
    "코너 여덟 + 흰·노란 엣지 여덟(코너 블럭 기준, 가운데 층 센터는 안 봄)",
} as const;
export type GoalName = keyof typeof GOALS;

/**
 * 가리기(마스크) 이름. 「가리기」 모드에서 색으로 보일 스티커 묶음이고, 나머지는 까맣게 한다.
 * 엔진에서 구현할 것: 스티커마다 「보임 / 까맣게 / 회색」을 돌려주는 함수(docs/47 2-3).
 */
export const MASKS = {
  none: "모두 까맣게(조각을 찾아 누르면 그 조각 색이 드러난다)",
  centers: "센터 여섯만 보임(조각은 모두 까맣게)",
  "centers:U":
    "위 센터 블럭 하나만 보임(색 배치 찾기: 글이 「흰색이 위」라 밝힌 조각은 보이고, 찾을 맞은편 센터는 가린다)",
  "centers:UF":
    "위·앞 센터 블럭 둘만 보임(색 배치 문제: 나머지 센터 색으로 답이 드러나지 않게)",
  corners: "코너만 보임(3×3에서 엣지·센터를 지우면 2×2)",
  "corners-centers":
    "코너 블럭과 센터만 보임(코너 먼저 「코너 여덟」: 엣지 블럭은 보지 않고 제자리는 센터 색으로 찾는다)",
  "piece:UFR": "흰-초록-빨강 코너 블럭과 센터만 보임",
  "piece:UF": "흰-초록 엣지 블럭과 센터만 보임",
  "piece:UFL":
    "흰-초록-주황 코너 블럭과 센터만 보임(센터가 없는 2×2에서는 그 블럭 하나. 이웃한 코너 블럭의 색을 묻는 문제에서 답이 드러나지 않게)",
  cross: "십자 엣지와 센터만 보임",
  "first-layer": "첫 층(십자 + 코너)과 센터만 보임",
  f2l: "아래 두 층과 센터만 보임",
  oll: "노란 스티커만 보임(나머지는 회색)",
  "ll-cross":
    "아래 두 층 + 윗층 엣지 블럭의 노란 스티커만 보임(윗층 코너 블럭과 엣지 블럭의 다른 스티커는 회색. 노란 십자 모양만 드러난다)",
  "ll-edges":
    "아래 두 층 + 윗층 엣지 블럭만 보임(윗층 코너 블럭은 회색. 옆면 맞추기에서 엣지 블럭만 보게)",
  pll: "아래 두 층 + 윗층 전부 보임(윗면은 회색으로 둬도 됨)",
  coll: "아래 두 층 + 윗층 코너 블럭 + 윗층 엣지 블럭의 노란 스티커만 보임(엣지 블럭의 옆 스티커는 회색. ZZ(COLL·EPLL) COLL 연습에서 엣지 블럭 자리가 드러나지 않게, docs/47 16-60)",
  "ll-twist":
    "아래 두 층 + 윗층 엣지 블럭 + 윗층 코너 블럭의 노란 스티커만 보임(코너 블럭의 다른 스티커는 회색. 엣지가 맞은 뒤 코너 방향 단계, 2026-11-27 사용자 「앞 단계까지 맞춘 조각은 색」)",
  "f2l-oll":
    "아래 두 층 + 윗층 조각의 노란 스티커만 보임(윗층의 다른 스티커는 회색. 아래 두 층을 맞춘 뒤 노란 면 단계, 2×2는 첫 층 + 위 층 노란 스티커)",
  all: "모두 보임(가리지 않음)",
  "roux-fb": "루 첫 블록(흰 면 아래로 쥐었을 때 왼쪽 블록)과 센터만 보임",
  "roux-fb:F":
    "루 초록 블록(흰-초록 쪽 1×2×3, 시연 섞기가 z2 y로 왼쪽에 두는 블록)과 센터만 보임",
  "roux-blocks": "루 두 블록과 센터만 보임",
  cmll: "루 두 블록 + 위 코너만 보임(나머지 엣지는 회색)",
  "eo-edges": "엣지와 센터만 보임(코너는 회색)",
  "petrus-f2l":
    "페트루스 아래 두 층(노란 면을 위로 쥐어 흰 쪽 두 층)과 센터만 보임, 위 층(노란 쪽) 조각은 회색",
  "petrus-222":
    "페트루스 2×2×2 블록(노란 면을 위로 쥐어 뒤-왼쪽 아래 구석)과 센터만 보임, 나머지는 회색",
  "petrus-223":
    "페트루스 2×2×3 블록(노란 면을 위로 쥐어 왼쪽 아래 두 층)과 센터만 보임, 나머지는 회색",
} as const;
export type MaskName = keyof typeof MASKS;

/**
 * 스스로 섞기 규칙. 「보통 큐브」 모드에서 상황을 무작위로 만든다(docs/47 2-3 일부만 섞기).
 * 엔진에서 구현할 것: 맞아 있어야 할 조각은 그대로 두고 나머지만 맞출 수 있는 조건 안에서 섞는다.
 */
export const SCRAMBLE_RULES = {
  "random-cross": "모두 섞음(십자 연습)",
  "cross-solved": "흰 십자만 맞음, 나머지 섞음",
  "first-layer-solved": "첫 층만 맞음",
  "second-layer-solved": "아래 두 층 맞음, 윗층만 섞음",
  "f2l-solved": "F2L 맞음, 윗층만 섞음(OLL 연습)",
  "oll-solved": "F2L과 윗면 맞음, 윗층 자리만 섞음(PLL 연습)",
  "yellow-cross-solved": "아래 두 층과 노란 십자 맞음",
  "yellow-face-solved": "아래 두 층과 윗면 맞음(코너 자리 연습)",
  "corners-placed": "윗층 코너까지 맞음(엣지 자리 연습)",
  "white-cross-up": "흰 십자만 맞음, 흰 면 위(첫 층 코너 연습)",
  "ll-cross-solved": "아래 두 층과 노란 십자 맞음(옆면 맞추기 연습)",
  "ll-edges-solved": "아래 두 층과 위 엣지 맞음(코너 자리 연습)",
  "ll-corners-placed": "코너 방향만 남음(코너 방향 연습)",
  "ll-corners-unplaced":
    "아래 두 층·위 엣지·윗면이 맞고 위 코너 자리만 섞임(코너 방향 먼저의 코너 위치 연습)",
  "f2l-one-slot": "십자와 F2L 자리 셋 맞음, 앞-오른쪽 짝만 흩어짐",
  "2x2-random": "2×2 모두 섞음",
  "2x2-first-layer-solved": "2×2 첫 층 맞음",
  "2x2-top-face-solved": "2×2 첫 층과 윗면 맞음",
  "2x2-corners-placed": "2×2 코너 방향만 남음",
  "4x4-random": "4×4 모두 섞음",
  "4x4-centers-solved": "4×4 센터만 맞음",
  "4x4-last-four-edges":
    "4×4 센터와 위·아래 층 엣지 여덟이 묶임, 가운데 줄 넷만 남음",
  "4x4-reduced": "4×4 센터와 엣지 묶기까지 맞음(3×3처럼 풀기)",
  "5x5-random": "5×5 모두 섞음",
  "5x5-centers-solved": "5×5 센터만 맞음",
  "5x5-two-edges-left": "5×5 엣지 둘만 남음",
  "5x5-reduced": "5×5 센터와 엣지 묶기까지 맞음(3×3처럼 풀기)",
  "bld-random": "블라인드 연습용 모두 섞음",
  "roux-fb-solved": "루 첫 블록만 맞음(흰 면 아래)",
  "roux-blocks-solved": "루 두 블록 맞음",
  "roux-cmll-solved": "루 두 블록과 코너 모두 맞음(LSE 연습)",
  "roux-eo-solved": "루 LSE 엣지 방향까지 맞음(M2·U로 섞음)",
  "roux-ulur-solved": "루 왼쪽·오른쪽 위 엣지까지 맞음(가운데 줄만 섞임)",
  "zz-eoline-solved": "ZZ EO라인 맞음(R·U·L로 섞음)",
  "petrus-eo-solved":
    "페트루스 2×2×3 블록과 엣지 방향 맞음(노란 면 위, R·U로 섞음, F2L 마무리 연습)",
  "petrus-random": "모두 섞음(페트루스 강의처럼 노란 면 위로 쥠)",
  "petrus-222-solved": "페트루스 2×2×2 블록만 맞음(노란 면 위, 2×2×3 연습)",
  "roux-random": "모두 섞음(루 강의처럼 흰 면 아래로 쥠)",
  "zz-random": "모두 섞음(ZZ 강의처럼 흰 면 아래로 쥠)",
  "4x4-yau-ud-centers": "4×4 흰·노랑 센터만 맞음",
  "4x4-yau-cross3": "4×4 흰·노랑 센터와 흰 십자 엣지 셋 맞음",
  "4x4-yau-centers": "4×4 센터 여섯과 흰 십자 엣지 셋 맞음",
  "4x4-yau-cross": "4×4 센터 여섯과 흰 십자 엣지 넷 맞음",
  "cf-white-corners-solved":
    "흰 코너 넷만 맞음, 노란 면 위(코너 먼저 위 코너 연습)",
  "cf-corners-solved": "코너 여덟만 맞음, 흰 면 위(코너 먼저 엣지 연습)",
  "cf-white-edges-solved":
    "코너 여덟과 흰 엣지 넷 맞음, 노란 면 위(코너 먼저 노란 엣지 연습)",
  "cf-ud-solved":
    "코너 여덟과 흰·노란 엣지 여덟 맞음, 가운데 층 엣지·센터만 섞임, 흰 면 왼쪽(z')으로 쥠(코너 먼저 가운데 줄 연습)",
} as const;
export type ScrambleRule = keyof typeof SCRAMBLE_RULES;

/** 상황 만들기: 맞춘 큐브에 적용할 공식, 또는 스스로 섞기 규칙 */
export type LessonSetup = { alg: string } | { rule: ScrambleRule };

/**
 * 단계 종류. 글만 읽고 넘기는 단계는 두지 않는다(사용자가 직접 하는 것이 있어야 한다, 2026-11-04).
 * - text: 글과 정지한 큐브 그림(남겨 둔 옛 자료용. 새 자료는 아래 상호작용 종류를 쓴다)
 * - demo: 공식을 천천히 돌려 보인다. 끝에 「직접 해 보기」로 같은 수를 쳐 볼 수 있다
 * - try: 정해진 상황에서 목표 모양(goal)을 만들면 통과
 * - look: 둘러보기. 큐브 전체 돌리기(x·y·z, 빈 곳 밀기)만 된다. `look`이 있으면 그 색이 그 면에 와야 통과
 * - find: 조각 찾기. 큐브에서 `find`에 맞는 칸을 누르면(3D·큐브 그림 모두) 통과
 * - quiz: 고르기 문제. 큐브 그림을 보고 `quiz.choices`에서 고른다
 * - turn: 한 수 해 보기. 시작 상황에서 `alg`를 직접 쳐서 같은 모양이 되면 통과
 * - play: 놀이판. 보고 싶은 조각만 색을 넣고 나머지는 까맣게 가린 큐브를 모든 키·밀기로 마음대로 돌려 본다.
 *   정해진 수는 없고, 층을 몇 번 돌리거나 그 조각이 자리를 몇 번 옮기면 통과(`play`)
 * - welcome: 환영. 섞였다가 해법대로 맞춰지는 큐브(첫 화면 연출)와 「따라오세요」 단추. 누르면 다음 단계로
 * - parts: 스티커로 보기 / 조각으로 보기. 칸을 누르면 붙은 조각 전체가 들린다(3×3)
 * - build: 가상 분해·조립. 축 → 센터 6 → 엣지 12 → 코너 8 차례로 빈자리를 눌러 끼운다(3×3, `learn/build.ts`)
 */
export type LessonStepKind =
  | "text"
  | "demo"
  | "try"
  | "look"
  | "find"
  | "quiz"
  | "turn"
  | "play"
  | "welcome"
  | "parts"
  | "build";

/** 면 이름. 색은 맞춘 큐브에서 그 면에 있던 색(U 흰, R 빨강, F 초록, D 노랑, L 주황, B 파랑) */
export type FaceLetter = "U" | "R" | "F" | "D" | "L" | "B";

/** 조각 종류(큰 큐브의 날개 엣지는 edge, 안쪽 센터는 center로 친다) */
export type PieceType = "center" | "edge" | "corner";

/**
 * 찾을 조각. 여럿 주면 모두 맞아야 한다.
 * - piece: 그 종류 아무 조각
 * - colors: 꼭 그 색들만 붙은 조각(색 차례 상관없음, 예: ["U","F"] = 흰-초록 엣지 블럭)
 * - has: 그 색이 붙어 있는 조각(예: ["D"] = 노란색이 붙은 조각 아무거나)
 * - at: 조각이 아니라 자리. 그 면들(센터 기준)에 닿은 자리(예: ["U","R"] = 흰 센터와 빨강 센터 사이).
 *   지금 그 자리에 어떤 조각이 있든 맞다
 */
export interface FindTarget {
  piece?: PieceType;
  colors?: FaceLetter[];
  has?: FaceLetter[];
  at?: FaceLetter[];
  /**
   * 제자리가 아닌 조각만(홀수 큐브). 조각의 색이 그 자리가 닿은 센터 블럭 색들과 다르면 맞다. 방향은 보지 않는다
   * (2026-11-05 「방향은 맞는데 자리는 틀린」 블럭 세기)
   */
  misplaced?: boolean;
}

/**
 * 둘러보기 목표. 색 `color`(맞춘 큐브의 그 면 색)가 면 `on`으로 오게 큐브를 돌리거나, 쥐어 보기 `grip`: 코너 방향 먼저
 * 그 단계의 다음 공식을 더 돌려 쥐지 않고 칠 수 있게 쥔다(`twist-first-path.ts` `gripReady`, 2026-11-27)
 */
export type LookGoal =
  | { color: FaceLetter; on: FaceLetter }
  | { grip: TwistFirstStageId };

/**
 * 놀이판(play) 자료. 색을 넣을 조각은 맞춘 큐브에서 `focus`에 맞는 조각들이다(여럿 주면 모두 더한다).
 * 통과는 둘 중 하나라도 채우면: 층 돌리기(큐브 전체 돌리기 빼고) `turns`번, 색 넣은 조각이 자리를 옮긴 것 `moved`번
 */
export interface PlaySpec {
  focus: FindTarget | FindTarget[];
  /** 센터 블럭에도 색을 넣는다(제자리를 볼 기준) */
  centers?: boolean;
  turns?: number;
  moved?: number;
  /** 「다른 조각 보기」: 센터·엣지·코너 단추나 큐브의 칸을 눌러 색 넣을 조각을 바꾼다 */
  choose?: boolean;
  /**
   * 글이 돌려 보라는 수 가운데 기본 단추 줄에 없는 것(큰 큐브 안쪽 층 2R 등). 단추로도 돌릴 수 있게 단추 줄에 더한다
   * (2026-12-05 2×2 처음 온 사람 점검: 4×4·5×5 조각 강의 「안쪽 층을 돌려 보세요」에 단추가 없었다)
   */
  buttons?: string[];
}

export interface QuizSpec {
  question: string;
  choices: string[];
  /** 맞는 답의 차례(0부터) */
  answer: number;
  /**
   * 고를 것이 차례 있는 값(수·크기 말)이라 화면에서 차례를 깨지 않는다(원래 차례나 거꾸로). 수만 든 고를 것이 작은 수부터나
   * 큰 수부터면 반드시 적는다(시험 `orderFlagFaults`, 공용 `tutorial/answer-slots.ts`)
   */
  ordered?: boolean;
  /** 고른 뒤 보여 줄 까닭 한두 문장 */
  why: string;
  /** 틀렸을 때 말(없으면 「아쉬워요. 그림을 다시 보고 골라 보세요.」). 그림에 답이 없는 문제는 무엇을 떠올릴지 적는다 */
  retry?: string;
  /**
   * 고를 것마다 큐브 그림(그림을 보고 고르는 문제). 있으면 단계 큐브 대신 고를 것 곁에 그림을 하나씩 둔다.
   * 차례는 `choices`와 같다
   */
  pictures?: { alg: string }[];
}

export interface LessonStep {
  kind: LessonStepKind;
  /** 짧은 한국어 문단(해요체) */
  body: string;
  /** 쪽 글 뒤에 붙일 기기마다 다른 돌리는 법(`touch-text.ts` HOW_TO: 휴대폰·컴퓨터 문장이 따로) */
  how?: "turn" | "keys";
  /** demo: 천천히 돌려 보일 공식. try: 모범 답(힌트로 보여 줌, 채점은 goal로 한다). turn: 직접 칠 수 */
  alg?: string;
  /** turn: 다 쳤을 때 보일 말(없으면 「잘했어요! 같은 모양이 됐어요.」). 일부러 흐트러뜨리는 수처럼 칭찬이 맞지 않을 때 */
  passedText?: string;
  /** 시작 상황(모든 종류). 없으면 맞춘 큐브 */
  setup?: LessonSetup;
  /**
   * 묶음 섞기(`setup` 대신): 공식 묶음의 경우 가운데 하나를 흰 면 아래로 쥐고 앞뒤 윗면 돌리기를 무작위로, 다른 칸은
   * 그 묶음 「보통」 훈련처럼(`step-start.ts`). 전체 OLL·PLL 묶음 강은 `ll-groups.ts` `llGroupSetup`. 판정 모듈
   * (judge.ts, Cubie와 같은 값)을 건드리지 않으려 따로 둔다
   */
  cases?: { set: AlgSet; ids: string[] };
  /** try: 통과 조건 */
  goal?: GoalName;
  /** 「가리기」 모드에서 쓸 마스크 */
  mask?: MaskName;
  /** try: 블라인드 연습. 외우는 동안은 다 보이고, 면을 처음 돌리면 모든 칸을 까맣게 가린다(`mask`·가리기 단추는 쓰지 않는다) */
  blindfold?: boolean;
  /** find: 찾을 조각 */
  find?: FindTarget;
  /**
   * find: 서로 다른 조각을 몇 개 찾아야 하나. 기본 1. 둘 이상이면 세기: 누를 때마다 골랐다는 표시가 붙고(가린 큐브면
   * 색이 드러난다) 「3 / 6」처럼 센다. 다시 누르면 고르기가 풀리고, 틀린 조각은 빨강으로 잠깐 보이고 세지 않는다
   */
  count?: number;
  /** look: 맞출 방향. 없으면 큐브 전체를 한 번 돌리면 통과 */
  look?: LookGoal;
  /** quiz: 문제 */
  quiz?: QuizSpec;
  /** play: 놀이판 */
  play?: PlaySpec;
  /** 단계 아래에 펼쳐 둘 표(블라인드 글자마다 준비 수 등) */
  sheet?: SheetName;
  /** 곁에 함께 보일 다른 크기 큐브(예: 2×2 단원에서 코너만 보이는 3×3). 정지 그림이다 */
  beside?: BesideCube;
  /** demo: 과정의 단계 지도 시연(단계마다 멈추고 띠의 칸으로 고른다). alg는 모든 단계 수를 이은 것 */
  stageMap?: boolean;
  /**
   * demo·turn: 공식을 덩어리로 나눈 짜임(docs/47 16-32). 덩어리 수를 이으면 `alg`의 끝부분(쥐는 수 뒤 공식)과 같고,
   * 화면은 공식 아래에 덩어리마다 수와 그 덩어리가 조각을 어떻게 옮기는지를 나란히 보인다
   */
  chunks?: AlgChunk[];
  /**
   * 쥐는 기준(시작 상태에서 보이는 자리 이름: UFR·UB·DF·F …). 큐브 그림·시연·문제 그림 모두에서 노란 고리를 두른다
   * (`learn/focus.ts`, 2026-11-27 사용자). 그냥 이름은 그 조각(조각을 따라 돈다), 「@」를 붙인 이름은 그 자리(넣을 자리,
   * 큐브 전체 돌리기는 따라가고 층을 돌려도 자리에 남는다). 강 글이 「○○가 △△에 오게 쥐어요」라고 하는 ○○와 같다
   */
  focus?: readonly string[];
  /**
   * demo: 쥐는 법 차례의 첫째인 맞출 조각(2026-11-27 사용자 「내가 무엇을 맞추고 싶은지를 먼저 정하고」). 있으면 시연이
   * 수 앞에 「맞출 조각」(이 조각에 고리) → 「들어갈 자리」(`focus`에 고리) 두 칸을 먼저 보인다. 기준이 자리인 쪽만
   */
  pick?: readonly string[];
  /** 쪽 글 아래 표(경우마다 같은 꼴의 줄을 표로 늘어놓을 때, ZBLL 알아보는 쪽) */
  table?: {
    head: readonly string[];
    rows: readonly (readonly string[])[];
  };
}

/** 공식의 덩어리 하나: 수와 그 수가 하는 일(해요체 한두 문장) */
export interface AlgChunk {
  moves: string;
  says: string;
}

export interface BesideCube {
  size: CubeSize;
  /** 그림 아래 한 줄 */
  caption: string;
  setup?: { alg: string };
  mask?: MaskName;
}

/** 단계 아래에 보일 표. 화면은 이름으로 자료를 찾아 그린다 */
export const SHEETS = {
  "bld-edges": "블라인드 엣지 글자마다 준비 수(BLD_EDGE_TARGETS)",
  "bld-corners": "블라인드 코너 글자마다 준비 수(BLD_CORNER_TARGETS)",
  "2look-cases":
    "2단계 OLL·PLL 네 걸음의 모양 16가지 평면도(two-look-sheets.ts TWO_LOOK_GROUPS)",
  "ll-compare":
    "초보자 해법 마지막 층과 2단계 OLL·PLL 견주기(two-look-sheets.ts LL_COMPARE_TABLE)",
  // 3×3 처음 맞추기 단계마다 나올 수 있는 모든 경우(beginner-cases.ts, docs/47 16-32)
  "beginner-cross-look":
    "흰 십자: 흰 엣지 블럭이 있을 수 있는 여섯 모양(첫머리, 올리는 법을 배우기 전이라 할 일 없이)",
  "beginner-cross":
    "흰 십자: 흰 엣지 블럭의 여섯 모양과 모양마다 할 일(제자리는 두고, 아래 층은 올리고, 가운데·위 층은 내린다)",
  "beginner-cross-down":
    "아래 십자: 다른 흰 엣지 블럭 셋이 제자리일 때 흰-초록 엣지 블럭의 여섯 모양과 할 일(cross-down.ts)",
  // F2L 짝 41가지(f2l-teach.ts, docs/47 16-87): 다섯 갈래를 훑는 표(할 일 없이)와 갈래 강마다 그 갈래 표
  "beginner-f2l-look": "F2L 짝: 41가지 모양을 다섯 갈래 차례로(할 일 없이)",
  "beginner-f2l-basic": "F2L 짝: 기본 넣기 넷",
  "beginner-f2l-side": "F2L 짝: 흰색이 옆인 코너 블럭 열둘",
  "beginner-f2l-slot-one": "F2L 짝: 자리에 박힌 블럭 하나 열둘",
  "beginner-f2l-up": "F2L 짝: 흰색이 위인 코너 블럭 여덟",
  "beginner-f2l-slot-both": "F2L 짝: 자리에 박힌 두 블럭 다섯",
  "beginner-corners-look":
    "첫 층 코너: 흰 코너 블럭의 여섯 경우(첫머리, 공식을 배우기 전이라 횟수 없이)",
  "beginner-corners":
    "첫 층 코너: 흰 코너 블럭의 여섯 경우(코너 돌리기 사다리 차례)",
  "beginner-second": "둘째 층 엣지: 넣을 엣지 블럭의 네 경우",
  "beginner-yellow-cross": "노란 십자: 윗면 모양 넷",
  "beginner-edges": "옆면 맞추기: 윗면을 돌려 찾은 세 경우",
  "beginner-corner-place": "코너 자리: 제자리 코너 블럭으로 가르는 네 경우",
  "beginner-corner-twist": "코너 방향: 앞-오른쪽 위 코너 블럭의 세 경우",
  // 3×3 초보자(코너 방향 먼저, 신광사 설명서 1~7단계)(beginner-cases.ts, docs/47 16-33)
  "beginner-tf-cross": "흰 십자: 흰 엣지 블럭의 네 경우",
  "beginner-tf-corners": "첫 층 코너: 흰 코너 블럭의 네 경우",
  "beginner-tf-second": "둘째 층 엣지: 넣을 엣지 블럭의 세 경우",
  "beginner-tf-eo": "엣지 방향: 윗면 모양 넷",
  "beginner-tf-ep": "엣지 위치: 윗면을 반시계 방향으로 돌려 찾은 세 경우",
  "beginner-tf-twist": "코너 방향: 위 엣지가 맞은 윗면 모양 여덟",
  "beginner-tf-place": "코너 위치: 제자리 코너 블럭으로 가르는 경우",
  // 3×3 공식 하나로 맞추기(beginner-cases.ts OA_SHEETS, docs/56)
  "beginner-oa-corners-look":
    "첫 층 코너: 흰 코너 블럭의 여섯 경우(첫머리, 횟수를 배우기 전이라 할 일 없이)",
  "beginner-oa-corners": "첫 층 코너: 흰 코너 블럭의 여섯 경우와 트위스트 횟수",
  "beginner-oa-second": "둘째 층 엣지: 넣을 엣지 블럭의 세 경우",
  "beginner-oa-eo": "노란 십자: 윗면 모양 넷",
  "beginner-oa-ep": "위 엣지 위치: 윗면을 돌려 가며 센 경우",
  "beginner-oa-twist":
    "위 코너 방향: 노란 면 아래, 앞-오른쪽 아래 코너 블럭으로 보는 경우",
  "beginner-oa-place": "위 코너 위치: 제자리 코너 블럭으로 가르는 경우",
  // 페트루스 F2L 마무리(beginner-cases.ts PT_SHEETS, petrus-path.ts nextPetrusF2l)
  "beginner-pt-look":
    "페트루스 F2L 마무리: 나오는 모양 열여섯(첫머리, 할 일 없이)",
  "beginner-pt-base": "페트루스 F2L 마무리: 바닥 엣지 블럭의 두 경우",
  "beginner-pt-pair":
    "페트루스 F2L 마무리: 코너 블럭을 넣을 자리 위에 둔 짝 열둘과 할 일(만들기 → 기본 넣기)",
  "beginner-pt-out": "페트루스 F2L 마무리: 짝 조각이 자리에 박힌 두 경우",
  // 페트루스 블록 짝 넣기(beginner-cases.ts PT_BLOCK_SHEETS, petrus-path.ts nextBlockPair, docs/47 16-48)
  "beginner-pt-bl-pair":
    "페트루스 2×2×2 ③: 코너 블럭을 뒤-왼쪽 위에 둔 짝 스물넷과 할 일(파랑 위 열둘, 빨강 위 열둘)",
  "beginner-pt-bl-out": "페트루스 2×2×2 ③: 짝 조각이 위 층 밖에 있는 세 경우",
  "beginner-pt-fl-pair":
    "페트루스 2×2×3 ②: 코너 블럭을 앞-왼쪽 위에 둔 짝 스물넷과 할 일(초록 위 열둘, 빨강 위 열둘)",
  "beginner-pt-fl-out": "페트루스 2×2×3 ②: 짝 조각이 위 층 밖에 있는 두 경우",
  // 코너 먼저(beginner-cases.ts CF_SHEETS, corners-first-path.ts, docs/47 16-59)
  "beginner-cf-corners-look":
    "코너 먼저 첫 층 코너: 흰 코너 블럭의 여섯 경우(첫머리, 횟수 없이)",
  "beginner-cf-corners": "코너 먼저 첫 층 코너: 흰 코너 블럭의 여섯 경우",
  "beginner-cf-place":
    "코너 먼저 위 코너 자리: 윗면을 돌려 가며 센 제자리 코너 블럭으로 가르는 경우",
  "beginner-cf-twist": "코너 먼저 위 코너 방향: 앞-오른쪽 위 코너 블럭의 경우",
  "beginner-cf-white":
    "코너 먼저 흰 엣지: 넣을 엣지 블럭의 네 경우(빈자리를 위-왼쪽으로 쥐고)",
  "beginner-cf-yellow":
    "코너 먼저 노란 엣지: 넣을 엣지 블럭의 세 경우(빈자리를 위-오른쪽으로 쥐고)",
  "beginner-cf-middle": "코너 먼저 가운데 층 자리: 센터 블럭과 엣지 블럭 자리",
  "beginner-cf-flip": "코너 먼저 가운데 층 뒤집기: 이웃한 둘·대각선 둘",
  "tf-flow":
    "코너 방향 관계도: 모양마다 그림처럼 쥐고 공식을 한 번 치면 가는 모양(beginner-cases.ts TWIST_FLOW)",
  // 전체 OLL 57·PLL 21 묶음 열람 표(ll-sheets.ts, docs/57 3절 2): 경우마다 평면도(PLL은 화살표)·고른 공식·덩어리·알아보는
  // 법·쥐는 법과 그 경우 연습, 표 끝에 그 묶음 연습·다 익혔는지 확인. 「-all」은 묶음별 평면도만 훑는 표
  "ll-pll-all": "PLL 21: 묶음별 평면도",
  "ll-oll-all": "OLL 57: 묶음별 평면도",
  "ll-pll-edges": "PLL 엣지 블럭만 바꾸는 넷",
  "ll-pll-corners": "PLL 코너 블럭만 바꾸는 셋",
  "ll-pll-adjacent": "PLL 이웃한 코너 블럭 둘을 바꾸는 여섯",
  "ll-pll-diagonal": "PLL 대각선 코너 블럭 둘을 바꾸는 넷",
  "ll-pll-g": "PLL G퍼뮤 넷",
  "ll-oll-ocll": "OLL 엣지 블럭이 다 위를 보는 일곱",
  "ll-oll-tscw": "OLL T·네모·C·W 여덟",
  "ll-oll-ccp": "OLL 코너 블럭만 맞음·P 여섯",
  "ll-oll-ifish": "OLL 가로줄·물고기 여덟",
  "ll-oll-knight": "OLL 기사·어색한 모양 여덟",
  "ll-oll-l": "OLL L 여섯",
  "ll-oll-bolt": "OLL 번개 여섯",
  "ll-oll-dot": "OLL 점 여덟",
  // ZZ(COLL·EPLL) COLL 42 모양 묶음 열람 표(coll-picks.ts, docs/47 16-60). 짜임은 위 전체 OLL·PLL 표와 같다
  "ll-coll-all": "COLL 42: 모양별 평면도",
  "ll-coll-o": "COLL 코너 방향이 다 맞은 둘(T퍼뮤·Y퍼뮤)",
  "ll-coll-s": "COLL 수네 모양 여섯",
  "ll-coll-as": "COLL 안티수네 모양 여섯",
  "ll-coll-l": "COLL 나비넥타이 모양 여섯",
  "ll-coll-t": "COLL T 모양 여섯",
  "ll-coll-u": "COLL U 모양 여섯",
  "ll-coll-pi": "COLL 파이 모양 여섯",
  "ll-coll-h": "COLL H 모양 넷",
  // ZZ(ZBLL) ZBLL 472 묶음 열람 표(zbll-picks.ts, docs/47 16-68): 묶음 = COLL 경우 하나, 배우는 차례(ll-cases.ts ZBLL_SHAPES)
  "ll-zbll-all": "ZBLL 472: 묶음별 평면도",
  "ll-zbll-t2": "ZBLL T 모양 2 묶음 열둘",
  "ll-zbll-t4": "ZBLL T 모양 4 묶음 열둘",
  "ll-zbll-t1": "ZBLL T 모양 1 묶음 열둘",
  "ll-zbll-t3": "ZBLL T 모양 3 묶음 열둘",
  "ll-zbll-t5": "ZBLL T 모양 5 묶음 열둘",
  "ll-zbll-t6": "ZBLL T 모양 6 묶음 열둘",
  "ll-zbll-u4": "ZBLL U 모양 4 묶음 열둘",
  "ll-zbll-u3": "ZBLL U 모양 3 묶음 열둘",
  "ll-zbll-u1": "ZBLL U 모양 1 묶음 열둘",
  "ll-zbll-u2": "ZBLL U 모양 2 묶음 열둘",
  "ll-zbll-u5": "ZBLL U 모양 5 묶음 열둘",
  "ll-zbll-u6": "ZBLL U 모양 6 묶음 열둘",
  "ll-zbll-l5": "ZBLL 나비넥타이 모양 5 묶음 열둘",
  "ll-zbll-l6": "ZBLL 나비넥타이 모양 6 묶음 열둘",
  "ll-zbll-l1": "ZBLL 나비넥타이 모양 1 묶음 열둘",
  "ll-zbll-l2": "ZBLL 나비넥타이 모양 2 묶음 열둘",
  "ll-zbll-l3": "ZBLL 나비넥타이 모양 3 묶음 열둘",
  "ll-zbll-l4": "ZBLL 나비넥타이 모양 4 묶음 열둘",
  "ll-zbll-h1": "ZBLL H 모양 1 묶음 여덟",
  "ll-zbll-h2": "ZBLL H 모양 2 묶음 여덟",
  "ll-zbll-h3": "ZBLL H 모양 3 묶음 열둘",
  "ll-zbll-h4": "ZBLL H 모양 4 묶음 열둘",
  "ll-zbll-p1": "ZBLL 파이 모양 1 묶음 열둘",
  "ll-zbll-p3": "ZBLL 파이 모양 3 묶음 열둘",
  "ll-zbll-p2": "ZBLL 파이 모양 2 묶음 열둘",
  "ll-zbll-p4": "ZBLL 파이 모양 4 묶음 열둘",
  "ll-zbll-p5": "ZBLL 파이 모양 5 묶음 열둘",
  "ll-zbll-p6": "ZBLL 파이 모양 6 묶음 열둘",
  "ll-zbll-s1": "ZBLL 수네 모양 1 묶음 열둘",
  "ll-zbll-s4": "ZBLL 수네 모양 4 묶음 열둘",
  "ll-zbll-s2": "ZBLL 수네 모양 2 묶음 열둘",
  "ll-zbll-s3": "ZBLL 수네 모양 3 묶음 열둘",
  "ll-zbll-s5": "ZBLL 수네 모양 5 묶음 열둘",
  "ll-zbll-s6": "ZBLL 수네 모양 6 묶음 열둘",
  "ll-zbll-a1": "ZBLL 안티수네 모양 1 묶음 열둘",
  "ll-zbll-a5": "ZBLL 안티수네 모양 5 묶음 열둘",
  "ll-zbll-a2": "ZBLL 안티수네 모양 2 묶음 열둘",
  "ll-zbll-a3": "ZBLL 안티수네 모양 3 묶음 열둘",
  "ll-zbll-a4": "ZBLL 안티수네 모양 4 묶음 열둘",
  "ll-zbll-a6": "ZBLL 안티수네 모양 6 묶음 열둘",
  // CFOP(1LLL) 1LLL 가운데 ZBLL이 아닌 3,422 열람 표(algs-1lll.ts, docs/47 16-73): 묶음 = OLL 하나. 「-all」은 묶음 일곱(OLL 강
  // 묶음)으로 나눠 OLL마다 접고 펴는 평면도
  "ll-1lll-all": "1LLL 3,422: OLL별 평면도(OLL마다 접고 펴기)",
  "ll-1lll-o2": "1LLL OLL 2: 72가지",
  "ll-1lll-o1": "1LLL OLL 1: 40가지",
  "ll-1lll-o3": "1LLL OLL 3: 72가지",
  "ll-1lll-o4": "1LLL OLL 4: 72가지",
  "ll-1lll-o17": "1LLL OLL 17: 72가지",
  "ll-1lll-o18": "1LLL OLL 18: 72가지",
  "ll-1lll-o19": "1LLL OLL 19: 72가지",
  "ll-1lll-o20": "1LLL OLL 20: 22가지",
  "ll-1lll-o45": "1LLL OLL 45: 72가지",
  "ll-1lll-o33": "1LLL OLL 33: 72가지",
  "ll-1lll-o6": "1LLL OLL 6: 72가지",
  "ll-1lll-o5": "1LLL OLL 5: 72가지",
  "ll-1lll-o34": "1LLL OLL 34: 72가지",
  "ll-1lll-o46": "1LLL OLL 46: 72가지",
  "ll-1lll-o38": "1LLL OLL 38: 72가지",
  "ll-1lll-o36": "1LLL OLL 36: 72가지",
  "ll-1lll-o28": "1LLL OLL 28: 72가지",
  "ll-1lll-o57": "1LLL OLL 57: 40가지",
  "ll-1lll-o44": "1LLL OLL 44: 72가지",
  "ll-1lll-o43": "1LLL OLL 43: 72가지",
  "ll-1lll-o31": "1LLL OLL 31: 72가지",
  "ll-1lll-o32": "1LLL OLL 32: 72가지",
  "ll-1lll-o51": "1LLL OLL 51: 72가지",
  "ll-1lll-o56": "1LLL OLL 56: 40가지",
  "ll-1lll-o52": "1LLL OLL 52: 72가지",
  "ll-1lll-o55": "1LLL OLL 55: 40가지",
  "ll-1lll-o9": "1LLL OLL 9: 72가지",
  "ll-1lll-o10": "1LLL OLL 10: 72가지",
  "ll-1lll-o35": "1LLL OLL 35: 72가지",
  "ll-1lll-o37": "1LLL OLL 37: 72가지",
  "ll-1lll-o16": "1LLL OLL 16: 72가지",
  "ll-1lll-o15": "1LLL OLL 15: 72가지",
  "ll-1lll-o13": "1LLL OLL 13: 72가지",
  "ll-1lll-o14": "1LLL OLL 14: 72가지",
  "ll-1lll-o29": "1LLL OLL 29: 72가지",
  "ll-1lll-o30": "1LLL OLL 30: 72가지",
  "ll-1lll-o41": "1LLL OLL 41: 72가지",
  "ll-1lll-o42": "1LLL OLL 42: 72가지",
  "ll-1lll-o48": "1LLL OLL 48: 72가지",
  "ll-1lll-o47": "1LLL OLL 47: 72가지",
  "ll-1lll-o49": "1LLL OLL 49: 72가지",
  "ll-1lll-o50": "1LLL OLL 50: 72가지",
  "ll-1lll-o54": "1LLL OLL 54: 72가지",
  "ll-1lll-o53": "1LLL OLL 53: 72가지",
  "ll-1lll-o7": "1LLL OLL 7: 72가지",
  "ll-1lll-o8": "1LLL OLL 8: 72가지",
  "ll-1lll-o11": "1LLL OLL 11: 72가지",
  "ll-1lll-o12": "1LLL OLL 12: 72가지",
  "ll-1lll-o39": "1LLL OLL 39: 72가지",
  "ll-1lll-o40": "1LLL OLL 40: 72가지",
  // 2단계 OLL·PLL 걸음마다의 강 첫머리 열람 표(ll-groups.ts TWO_LOOK_STEP_CASES, docs/47 16-69). 짜임은 위 표와 같고,
  // 끝에 그 걸음을 건너뛰는 모양 한 칸을 더 둔다
  "ll-2look-oll-edges": "노란 십자 걸음: 가로줄·ㄱ자·점과 십자",
  "ll-2look-oll-corners": "노란 면 걸음: 일곱 모양과 노란 면",
  "ll-2look-pll-corners": "코너 자리 걸음: T퍼뮤·Y퍼뮤와 네 면 모두 헤드라이트",
  "ll-2look-pll-edges": "엣지 자리 걸음: Ua·Ub·H·Z퍼뮤와 다 맞음",
} as const;
export type SheetName = keyof typeof SHEETS;

export interface Lesson {
  id: string;
  size: CubeSize;
  title: string;
  /** 한 줄 소개 */
  summary: string;
  steps: LessonStep[];
  /** 이 단원과 짝인 공식 훈련 묶음. 단원 끝에 「이 공식 훈련하기」로 잇는다 */
  drill?: AlgSet;
  /**
   * 전체 OLL·PLL 강(docs/57 3절 5·6): 강 끝 연습을 `drill` 묶음 가운데 이 묶음 강 키(`ll-groups.ts`, 예 `pll-g`)로 좁히고
   * 「다 익혔는지 확인」도 함께 잇는다. 「all」이면 그 묶음 전부를 연습·확인한다
   */
  drillGroup?: string;
  /** 과정의 단계 지도 단원(단계마다 그림이 붙은 띠를 크게 보인다) */
  stageMap?: boolean;
  /** 그림 큐브 강(docs/55): 이 강의 큐브는 모두 센터 블럭에 무늬를 그린다(`picture/current-mark.ts`) */
  picture?: boolean;
  /**
   * 해법 화면에서 이 강을 묶는 소제목(ZBLL 묶음 강 40은 모양 이름 「T 모양」 등, docs/47 16-68). 같은 소제목의 이어진 강을
   * 걸음 아래 접고 펴는 묶음 하나로 보인다
   */
  section?: string;
  /**
   * 쪽을 나중에 불러오는 강(ZBLL 강, 고른 공식 자료가 커서 강을 열 때만 받는다, docs/47 16-68). 있으면 사이트에서는 `steps`가
   * 비어 있고 강 화면이 이것으로 쪽을 받는다. 단위 시험은 같은 쪽을 바로 만든다(`zbll-sync.ts`)
   */
  load?: () => Promise<LessonStep[]>;
  /** `load` 강의 해 보기 쪽 수(해법 화면 「해보기 0/n」) */
  tries?: number;
  /**
   * 이 강 하나를 열기 전에 보면 좋은 강 id. 깊은 주소로 바로 온 사람의 강 머리 「먼저 배우면 좋아요」가 강의(`requires`) 대신
   * 이것을 보인다(1LLL OLL 강 → 「1LLL 소개」, ZBLL 묶음 강 → 「ZBLL 소개」, docs/47 16-81)
   */
  before?: string[];
}

/** 과정의 큰 단계 하나(단계 지도 띠의 칸, stage-map.ts) */
export interface CourseStage {
  /** 짧은 이름(띠 칸에 그대로 쓴다) */
  title: string;
  /** 이 단계를 가르치는 단원 id */
  lessons: string[];
  /** 이 단계가 끝난 모습(시험이 시연 경계를 확인한다) */
  goal?: GoalName;
}

/** 단원을 차례로 묶은 과정(초보자 3×3 등) */
export interface Course {
  id: string;
  size: CubeSize;
  /**
   * 해법 배우기 크기 탭에서 이 과정을 보일 크기들. 없으면 `size` 하나. 6×6·7×7로 넓히기처럼 두 크기에 함께 쓰는 과정이
   * 둘 모두의 탭에 보인다(단원 크기는 단원마다 `Lesson.size`)
   */
  sizes?: CubeSize[];
  title: string;
  summary: string;
  lessons: Lesson[];
  /** 먼저 배우면 좋은 과정 id. 목록에 보이기만 하고 잠그지 않는다. 과정 끝 「다음에 할 것」은 이것의 거꾸로다 */
  requires?: string[];
  /** 이 과정을 다 끝냈으면 목록에서 눈에 띄게 한다(예: 3×3 초보자 → 3×3을 아는 사람의 2×2) */
  recommendAfter?: string;
  /**
   * 이 과정 바로 뒤에 이어 읽는 과정 id(큐브의 기초 → 3×3 초보자, docs/47 16-27). 마지막 단원의 「다음 단원」은
   * 그 과정 첫 단원이고, 용어 순서 시험은 이 과정을 그 과정 앞에 이어 읽는다
   */
  continues?: string;
  /** 큰 단계(준비 단원·마무리는 넣지 않는다). 단원 머리에 「n단계 중 k단계」 띠를 보인다 */
  stages?: CourseStage[];
  /**
   * 같은 과정 안에서 다른 해법 카드의 단계로 배우는 강의 띠(CFOP 강의의 1LLL 강은 CFOP(1LLL) 카드의 「십자 → F2L → 1LLL」,
   * docs/47 16-73). 이 칸들에 든 강은 단원 머리에 `stages` 대신 이 띠를 보인다(`stagesFor`)
   */
  altStages?: CourseStage[];
  /** 단계 지도 시연(단계마다 나눈 수, stage-map.ts) */
  stageDemo?: { scramble: string; moves: string[] };
}

export type AlgSet =
  | "oll"
  | "pll"
  | "f2l"
  | "2look-oll"
  | "2look-pll"
  | "ortega-oll"
  | "ortega-pbl"
  | "parity-4x4"
  | "edges-5x5"
  | "bld-op"
  | "coll"
  | "zbll"
  | "1lll";

export interface AlgCase {
  id: string;
  set: AlgSet;
  /** 한국어 이름. 굳은 이름(T퍼뮤 등)은 그대로 쓰고 설명을 곁들인다 */
  name: string;
  /** 모양 묶음(OLL의 「점」·「물고기」 등) */
  group?: string;
  /** 대표 공식 먼저, 대안 1~2개 */
  algs: string[];
  /** 대표 공식의 수마다 손가락 표기(FINGER_NOTATION 낱말을 띄어쓰기로, 수 개수와 같게) */
  fingers?: string;
  /** 상황 만드는 공식. 없으면 대표 공식의 거꾸로 */
  setup?: string;
  /** 알아보는 법·주의 한 줄 */
  note?: string;
  /** false: 기억이 확실하지 않거나 시험으로 확인하지 못함 */
  verified?: false;
}

/**
 * 손가락 표기 규칙(실물 큐브, 오른손잡이 기준). AlgCase.fingers·FingerDrill.fingers가 이 낱말을 쓴다.
 * 공식의 수 하나에 낱말 하나. 큐브 전체 돌리기(x y z)는 "rot"로 적는다.
 */
export const FINGER_NOTATION = {
  RW: "오른 손목 돌리기(R·R'·R2, r·r')",
  LW: "왼 손목 돌리기(L·L'·L2, l·l')",
  RI: "오른 검지로 윗면 앞쪽을 왼쪽으로 밀기(U)",
  LI: "왼 검지로 윗면 앞쪽을 오른쪽으로 밀기(U')",
  RI2: "오른 검지로 두 번 밀기(U2, 검지·가운뎃손가락 이어 밀기 포함)",
  LI2: "왼 검지로 두 번 밀기(U2')",
  RIb: "오른 검지로 윗면 뒤쪽을 오른쪽으로 당기기(U)",
  LIb: "왼 검지로 윗면 뒤쪽을 왼쪽으로 당기기(U')",
  RIf: "오른 검지로 앞면 위쪽을 오른쪽으로 밀기(F, R' 뒤라 검지가 앞면 위에 와 있다)",
  LIf: "왼 검지로 앞면 위쪽을 왼쪽으로 당기기(F')",
  LT: "왼 엄지로 앞면 왼쪽을 위로 밀기(F)",
  RT: "오른 엄지로 앞면 오른쪽을 위로 밀기(F')",
  LR: "왼 약지로 아랫면 앞쪽을 오른쪽으로 밀기(D)",
  RR: "오른 약지로 아랫면 앞쪽을 왼쪽으로 밀기(D')",
  RIB: "오른 검지로 뒷면 위쪽을 오른쪽으로 당기기(B')",
  RRm: "오른 약지로 가운데 줄 뒤쪽을 아래로 당기기(M')",
  LRm: "왼 약지로 가운데 줄 아래쪽을 뒤로 밀기(M)",
  rot: "큐브 전체 돌리기(x·y·z, 손으로 다시 쥐기)",
} as const;
export type FingerToken = keyof typeof FINGER_NOTATION;

export interface FingerDrill {
  id: string;
  title: string;
  alg: string;
  /** 수마다 손가락 표기 */
  fingers: string;
  note: string;
  /** 기본 반복 횟수(실물로 돌리며 스페이스바로 표시) */
  reps: number;
}
