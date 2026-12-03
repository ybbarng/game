// 「2단계 OLL·PLL」 걸음 강의 열람 표에 보이는 경우(docs/47 16-69, 고정 규칙 1절 「공식이 많은 단계는 윗면 평면도와 공식을
// 나란히 열람, 누르면 훈련, 다 익혔는지 확인」). 공식·덩어리는 강의 시연(lessons-2look.ts)과 같은 것을 쓰고, 이름은 강 글이
// 부르는 이름 그대로다. 알아보는 법·쥐는 법은 강 글을 한 줄씩으로 줄인 것이다. 화면은 CFOP 묶음 열람 표(LlSheet)가 그린다.
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import {
  type CaseLesson,
  CORNER_CASES,
  CROSS_CASES,
  EDGE_CASES,
  FACE_CASES,
} from "./lessons-2look";
import type { LlShown } from "./ll-sheets";

const U_GRIP =
  "다 맞은 옆면이 뒤에 오게 쥐어요(오른쪽이면 y', 왼쪽이면 y, 앞이면 y2).";

/** 경우마다 이름·알아보는 법·쥐는 법 */
const WORDS: Record<string, { name: string; look: string; grip: string }> = {
  "2look-oll-line": {
    name: "가로줄",
    look: "노란 엣지 블럭 둘이 노란 센터 블럭을 사이에 두고 한 줄이에요.",
    grip: "줄이 왼쪽에서 오른쪽으로 가로놓이게 쥐어요.",
  },
  "2look-oll-l": {
    name: "ㄱ자",
    look: "노란 엣지 블럭 둘이 노란 센터 블럭과 꺾여 이어져요.",
    grip: "노란 엣지 블럭 둘이 뒤와 왼쪽에 오게 쥐어요.",
  },
  "2look-oll-dot": {
    name: "점",
    look: "노란 센터 블럭만 위를 보고, 위를 보는 노란 엣지 블럭이 없어요.",
    grip: "어느 쪽으로 쥐어도 돼요. 가로줄 공식 뒤 앞과 오른쪽에 생긴 ㄱ자는 돌리지 말고 그대로 쥔 채 이어 쳐요.",
  },
  "2look-oll-27": {
    name: "수네 모양",
    look: "위를 보는 노란 코너 블럭이 하나예요. 그 코너 블럭을 앞-왼쪽에 두면 앞-오른쪽 코너 블럭의 노랑이 앞을 봐요.",
    grip: "위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
  },
  "2look-oll-26": {
    name: "안티수네 모양",
    look: "위를 보는 노란 코너 블럭이 하나예요. 그 코너 블럭을 앞-왼쪽에 두면 앞-오른쪽 코너 블럭의 노랑이 오른쪽을 봐요.",
    grip: "위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  },
  "2look-oll-21": {
    name: "H 모양",
    look: "위를 보는 노란 코너 블럭이 없고, 노란 스티커 둘이 나란히 선 옆면이 서로 맞은편에 둘이에요.",
    grip: "그 두 옆면을 앞과 뒤에 두고 쥐어요.",
  },
  "2look-oll-22": {
    name: "파이 모양",
    look: "위를 보는 노란 코너 블럭이 없고, 노란 스티커 둘이 나란히 선 옆면이 하나예요.",
    grip: "그 옆면을 왼쪽에 두고 쥐어요.",
  },
  "2look-oll-23": {
    name: "U 모양",
    look: "위를 보는 노란 코너 블럭이 이웃한 둘이고, 나머지 두 코너 블럭의 노랑은 한 옆면에 나란히 서요.",
    grip: "위를 보는 노란 코너 블럭 둘을 앞-왼쪽과 앞-오른쪽에, 나란히 선 노란 스티커 둘을 뒤 옆면에 두고 쥐어요.",
  },
  "2look-oll-24": {
    name: "T 모양",
    look: "위를 보는 노란 코너 블럭이 이웃한 둘이고, 나머지 두 코너 블럭의 노랑은 서로 맞은편 옆면을 봐요.",
    grip: "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  },
  "2look-oll-25": {
    name: "나비넥타이 모양",
    look: "위를 보는 노란 코너 블럭 둘이 대각선으로 놓여요.",
    grip: "위를 보는 노란 코너 블럭 둘을 앞-왼쪽과 뒤-오른쪽에 두고, 앞-오른쪽 코너 블럭의 노랑이 앞을 보게 쥐어요. 오른쪽을 보면 U2로 돌려 쥐어요.",
  },
  "2look-pll-headlights": {
    name: "T퍼뮤",
    look: "헤드라이트가 한 면에만 있어요.",
    grip: "헤드라이트를 왼쪽에 두고 쥐어요.",
  },
  "2look-pll-diagonal": {
    name: "Y퍼뮤",
    look: "어느 옆면에도 헤드라이트가 없어요.",
    grip: "어느 쪽으로 쥐어도 돼요.",
  },
  "2look-pll-ua": {
    name: "Ua퍼뮤",
    look: "위 층 엣지 블럭 셋이 돌았어요. 다 맞은 옆면을 뒤에 두면 앞 엣지 블럭의 제자리가 오른쪽이에요.",
    grip: U_GRIP,
  },
  "2look-pll-ub": {
    name: "Ub퍼뮤",
    look: "위 층 엣지 블럭 셋이 돌았어요. 다 맞은 옆면을 뒤에 두면 앞 엣지 블럭의 제자리가 왼쪽이에요.",
    grip: U_GRIP,
  },
  "2look-pll-h": {
    name: "H퍼뮤",
    look: "맞은편 엣지 블럭끼리 두 쌍이 자리가 바뀌었어요.",
    grip: "어느 쪽으로 쥐어도 돼요.",
  },
  "2look-pll-z": {
    name: "Z퍼뮤",
    look: "이웃한 엣지 블럭끼리 두 쌍이 자리가 바뀌었어요.",
    grip: "바뀐 두 쌍이 앞·왼쪽 엣지 블럭끼리와 오른쪽·뒤 엣지 블럭끼리가 되게 쥐어요. 그렇게 쥐면 공식 끝의 U'까지 쳐야 끝나요.",
  },
};

function shown(c: CaseLesson): LlShown {
  const data = [...TWO_LOOK_OLL, ...TWO_LOOK_PLL].find((x) => x.id === c.id);
  const words = WORDS[c.id];
  if (!data || !words) throw new Error(`2단계 경우 없음: ${c.id}`);
  const alg = c.alg ?? (data.algs[0] as string);
  return {
    id: c.id,
    picture: alg,
    auf: "",
    alg,
    chunks: c.chunks.map(({ moves }) => ({ moves })),
    look: words.look,
    grip: words.grip,
  };
}

/** 열람 표에 보이는 2단계 경우(강 차례) */
export const TWO_LOOK_SHOWN: LlShown[] = [
  ...CROSS_CASES,
  ...FACE_CASES,
  ...CORNER_CASES,
  ...EDGE_CASES,
].map(shown);

/** 열람 표·확인 화면이 부르는 경우 이름(강 글과 같은 이름) */
export function twoLookCaseName(id: string): string {
  return WORDS[id]?.name ?? id;
}

/**
 * 걸음마다 표 끝에 두는 「건너뛰는 모양」(그 걸음이 이미 끝난 모양). 그림은 맞춘 큐브(흰 면 아래)에서 `picture`의 거꾸로를
 * 친 모양이다. 코너 자리 걸음은 코너 블럭끼리는 맞고 엣지 블럭만 남은 모양(Ua퍼뮤로 풀리는 모양)
 */
export const TWO_LOOK_DONE: Record<
  string,
  { picture: string; name: string; note: string }
> = {
  // 표 제목(걸음 이름)과 같은 이름이면 그 걸음의 모양인지 끝난 모양인지 헷갈려 「이미」를 붙인다
  "2look-oll-edges": {
    picture: "",
    name: "이미 노란 십자",
    note: "건너뛰어요.",
  },
  "2look-oll-corners": {
    picture: "",
    name: "이미 노란 면",
    note: "건너뛰어요.",
  },
  "2look-pll-corners": {
    picture: TWO_LOOK_PLL.find((c) => c.id === "2look-pll-ua")
      ?.algs[0] as string,
    name: "네 면 모두 헤드라이트",
    note: "U로 코너 블럭을 제자리에 맞추고 건너뛰어요.",
  },
  "2look-pll-edges": { picture: "", name: "다 맞음", note: "끝이에요." },
};
