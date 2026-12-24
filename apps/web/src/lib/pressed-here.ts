/**
 * 포인터 이벤트로 바로 움직이는 카드·판·단추가 어떤 누름을 받을지 정하는 한 곳. 브라우저의 click은 오른쪽 단추와 다른
 * 곳에서 시작한 누름을 걸러 주지만 pointerdown·pointerup은 그대로 온다. 손가락과 펜 끝은 왼쪽 단추와 같은 값(0)으로 온다.
 * 펜의 옆 단추와 지우개는 값이 달라 받지 않는다
 */

/** 왼쪽 단추로 누른 것인가. 맥은 Control을 누른 클릭도 오른쪽 클릭이라 뺀다 */
export function mainPress(e: { button: number; ctrlKey: boolean }): boolean {
  return e.button === 0 && !e.ctrlKey;
}

/** 포인터마다 마지막으로 누른 자리: 그 순간의 요소부터 문서까지. `mainPress`가 아니면 빈 목록 */
const presses = new Map<number, readonly EventTarget[]>();

/**
 * 떼거나 취소되면 지운다. 손가락은 누를 때마다 번호가 새로 붙어, 두면 쌓이고 사라진 요소까지 붙든다. 떼는 처리를 받는 쪽이
 * 먼저 읽도록 이 이벤트가 끝난 뒤에 지우고, 그 사이 같은 번호로 새로 눌렀으면 둔다
 */
function forgetLater({ pointerId }: PointerEvent) {
  const press = presses.get(pointerId);
  setTimeout(() => {
    if (presses.get(pointerId) === press) presses.delete(pointerId);
  });
}

// 안쪽에서 `stopPropagation`을 불러도 받도록 창에서 먼저 받는다(capture)
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (e) => presses.set(e.pointerId, mainPress(e) ? e.composedPath() : []),
    true,
  );
  window.addEventListener("pointerup", forgetLater, true);
  window.addEventListener("pointercancel", forgetLater, true);
}

/** 뗄 때(pointerup) 움직이는 카드와 판이, 바로 이 카드나 판에서 `mainPress`로 시작한 누름인지 본다 */
export function pressedHere(e: {
  pointerId: number;
  currentTarget: EventTarget;
}): boolean {
  return presses.get(e.pointerId)?.includes(e.currentTarget) ?? false;
}
