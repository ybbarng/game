// 공식 연습·상황 놓기 머리(말풍선 제목·창 머리·공식 목록 머리): 「단계 · 상황」. 상황 이름에 단계 이름이 낱말로 이미
// 들어 있으면(「F2L 35 …」·「OLL 1 …」처럼 출처 번호로 부르는 묶음, 「토끼이빨(OLL 패리티, …)」) 단계 이름을 앞에 다시
// 붙이지 않는다(「F2L · F2L 35 …」가 되지 않게). 앱 코어 `cubie-native/src/drill.rs` `stage_case_title`과 같은 글이다.
import { NAME_DOT } from "@/lib/bracket-josa";

/** 단계 이름 앞에 올 수 있는 글자(없으면 맨 앞) */
const BEFORE = new Set([" ", "("]);
/** 단계 이름 뒤에 올 수 있는 글자(없으면 맨 끝) */
const AFTER = new Set([" ", ",", ")"]);

/** 상황 이름에 단계 이름이 낱말 하나로 들어 있나(「OLLCP」 안의 「OLL」, 「패리티를」 안의 「패리티」는 아니다) */
export function namesStage(stage: string, caseName: string): boolean {
  for (
    let at = caseName.indexOf(stage);
    at >= 0;
    at = caseName.indexOf(stage, at + 1)
  ) {
    const before = caseName[at - 1];
    const after = caseName[at + stage.length];
    if (
      (before === undefined || BEFORE.has(before)) &&
      (after === undefined || AFTER.has(after))
    )
      return true;
  }
  return false;
}

export function stageCaseTitle(stage: string, caseName: string): string {
  if (namesStage(stage, caseName)) return caseName;
  return `${stage}${NAME_DOT}${caseName}`;
}
