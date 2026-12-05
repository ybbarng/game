// 표기(R·U 같은 글자)를 배우기 전 강의 돌리기 단추(2026-12-05 처음 온 사람 점검): 2강에서 R L U D F B M x y z 단추가
// 설명 없이 나왔다. 표기를 배우기 전 강(learn/notation-taught.ts)은 단추를 면 이름으로 쓰고, 면 돌리기 여섯과 반대 방향·
// 되돌리기만 둔다(가운데 층·큐브 전체 돌리기 단추는 표기 읽기에서 배운다). 강 화면(LearnApp)이 이 문맥을 켠다.
import { createContext } from "react";

/** 면 돌리기 단추 이름(1강에서 배운 면 이름) */
export const FACE_BUTTON_NAMES: Readonly<Record<string, string>> = {
  R: "오른쪽 면",
  L: "왼쪽 면",
  U: "윗면",
  D: "아랫면",
  F: "앞면",
  B: "뒷면",
};

/** 켜면 큐브 아래 단추 줄이 면 이름 여섯만 보인다 */
export const FaceNamesContext = createContext(false);
