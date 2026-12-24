import type { BackView, CubeSettings } from "./settings";

/**
 * 뒷면 보기(docs/47 5절, 2026-11-04): 설정 「거울 / 끔」과 놓인 자리에서 실제로 무엇을 보일지 정한다.
 * 화면 틀(React)을 모르는 순수 함수라 시험한다. 자리 재기는 `components/StageBox.tsx`의 `useBackView`.
 * 펼친 그림(전개도)은 없앴다(2026-11-05 사용자 「전개도는 쓰지 말고」).
 */

/**
 * 거울 판을 보일 가장 좁은 자리(CSS px). 판은 큐브보다 작아서(칸 간격 0.6) 이보다 좁으면 판 칸이 손가락으로
 * 누르기 어려울 만큼 작아진다. 그때는 거울 없이 큐브만 보인다(배우기 곁 그림 220px 등, 끌어서 둘러본다)
 */
export const MIRROR_MIN_WIDTH = 300;

/**
 * 칸을 누르지 않고 보기만 하는 큐브(모양 만들기의 목표 그림 등)의 거울 판 최소 자리(CSS px). 판 칸을 누를 일이 없어
 * 작아도 되고, 이보다 좁으면 큐브와 판이 알아보기 어렵다(2026-11-12 사용자 「거울 상 일관성」, docs/47 9-10)
 */
export const MIRROR_VIEW_MIN_WIDTH = 140;

/**
 * 지금 보일 뒷면 보기. 3D를 못 그리면 끔(큐브 그림 둘이 여섯 면을 다 보인다), 거울인데 자리가 `minWidth`보다 좁으면 끔.
 * `width`가 아직 재지 않은 값(null)이면 설정대로
 */
export function backViewFor(
  setting: BackView,
  width: number | null,
  can3d: boolean,
  minWidth: number = MIRROR_MIN_WIDTH,
): BackView {
  if (!can3d) return "off";
  if (setting === "mirror" && width !== null && width < minWidth) return "off";
  return setting;
}

/**
 * 이 자리에 거울 판이 들어가나(설정과 상관없이). 거울을 말하는 글은 설정값이 아니라 이 값도 본다. 아직 폭을 재지 않았으면
 * null이라, 재기 전에 「거울이 있다」고 알려 글이 바뀌었다 돌아오지 않는다
 */
export function mirrorFits(
  width: number | null,
  can3d: boolean,
  minWidth?: number,
): boolean | null {
  if (can3d && width === null) return null;
  return backViewFor("mirror", width, can3d, minWidth) === "mirror";
}

/**
 * 배우기 강 안 큐브의 뒷면 보기(docs/47 16-37, 2026-11-27 사용자 「강의 안의 큐브도 거울상 만들어서 큐비랑 맞춰줘」).
 * 강의 모든 큐브(시연·문제·찾기·곁 그림·단계 띠·경우 표)가 해 보기 큐브와 같은 스위치를 따른다: 설정 「거울 / 끔」이
 * 거울이고, 해 보기 큐브 곁 「거울」 스위치(`backViewShown`)가 켜져 있을 때만 거울. Cubie가 메뉴 「거울」 하나로
 * 맞추기·다시 보기를 함께 켜고 끄는 것과 같다
 */
export function lessonBackView(
  settings: Pick<CubeSettings, "backView" | "backViewShown">,
): BackView {
  return settings.backView === "mirror" && settings.backViewShown
    ? "mirror"
    : "off";
}

/**
 * 배우기 글은 뒤쪽 칸을 거울에서 고르라고 쓴다(「뒤쪽은 끌어서 둘러보거나 거울에서 눌러요」). 뒷면 보기를 껐으면
 * 거울을 가리키는 말을 둘러보기로 바꾼다
 */
export function backViewText(text: string, mode: BackView): string {
  if (mode === "mirror") return text;
  return text
    .replace(
      /끌어서 둘러보거나 거울(에서| 판에서) 눌러요/g,
      "끌어서 둘러보고 눌러요",
    )
    .replace(
      /큐브를 끌어 둘러보거나, 큐브 둘레의 거울 판에서 눌러요\. 거울 판은 [^.]*\./g,
      "큐브를 끌어 둘러보고 눌러요.",
    )
    .replace(/\(거울에서도 돼요\)/g, "(끌어서 둘러봐도 돼요)")
    .replace(/\(뒤쪽은 거울에서\)/g, "(뒤쪽은 끌어서 둘러보고)");
}
