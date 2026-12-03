import { arrowMark } from "./arrow";
import type { CubeKind } from "./kind";
import type { PictureMark } from "./mark";

/**
 * 지금 쓰는 그림 큐브 무늬. 무늬를 바꿀 때는 이 줄 하나만 다른 무늬 모듈로 바꾼다(docs/55 3절 3번).
 * 무늬는 화살표(센터 블럭에만, 2026-12-03 사용자가 맡겨 HQ가 정함, docs/55 4-1).
 */
export const PICTURE_MARK: PictureMark = arrowMark;

/** 종류에 맞는 무늬(일반이면 없음) */
export function pictureMarkFor(kind: CubeKind): PictureMark | null {
  return kind === "picture" ? PICTURE_MARK : null;
}
