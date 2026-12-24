/**
 * 포인터 이벤트로 바로 움직이는 카드·판·단추가 어떤 누름을 받을지 정하는 한 곳. 브라우저의 click은 오른쪽 단추와 다른
 * 곳에서 시작한 누름을 가려 주지만 pointerdown·pointerup은 그대로 온다. 손가락과 펜은 왼쪽 단추와 같은 값(0)으로 온다
 */

/** 왼쪽 단추로 누른 것인가. 맥은 Control을 누른 클릭도 오른쪽 클릭이라 뺀다 */
export function mainPress(e: { button: number; ctrlKey: boolean }): boolean {
  return e.button === 0 && !e.ctrlKey;
}

/** 포인터마다 마지막으로 누른 자리: 그 순간의 요소부터 문서까지. `mainPress`가 아니면 빈 목록 */
const presses = new Map<number, readonly EventTarget[]>();

if (typeof window !== "undefined")
  window.addEventListener(
    "pointerdown",
    (e) => presses.set(e.pointerId, mainPress(e) ? e.composedPath() : []),
    true,
  );

/** 뗄 때(pointerup) 움직이는 카드와 판이, 바로 이 카드나 판에서 `mainPress`로 시작한 누름인지 본다 */
export function pressedHere(e: {
  pointerId: number;
  currentTarget: EventTarget;
}): boolean {
  return presses.get(e.pointerId)?.includes(e.currentTarget) ?? false;
}
