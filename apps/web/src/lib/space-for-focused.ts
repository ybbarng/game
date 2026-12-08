/** Space로 누르는 컨트롤(단추·스위치·체크 상자 등) */
const PRESSABLE = [
  "button",
  '[role="button"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  "summary",
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
].join(",");

/**
 * 마우스·손가락으로 눌러 초점을 받은 요소. `:focus-visible`로는 가를 수 없다: Chrome은 초점이 있는 요소에서 키를
 * 누르는 순간 그 요소를 `:focus-visible`로 바꿔, 마우스로 누른 뒤 남은 초점도 keydown 때는 키보드 초점처럼 보였다
 */
let pointerFocused: Element | null = null;
let pointerDown = false;

/** 창에 한 번 단다(문서마다 하나). 시험은 새 문서마다 다시 단다 */
export function watchFocusSource(win: Window): void {
  const flag = win as Window & { __spaceForFocused?: boolean };
  if (flag.__spaceForFocused) return;
  flag.__spaceForFocused = true;
  win.addEventListener(
    "pointerdown",
    () => {
      pointerDown = true;
    },
    true,
  );
  for (const type of ["pointerup", "pointercancel"])
    win.addEventListener(
      type,
      () => {
        pointerDown = false;
      },
      true,
    );
  win.addEventListener(
    "focusin",
    (e) => {
      pointerFocused =
        pointerDown && e.target instanceof Element ? e.target : null;
    },
    true,
  );
}

if (typeof window !== "undefined") watchFocusSource(window);

/**
 * 창 단위로 Space를 쓰는 화면(큐브 타이머 시작·멈춤, 핑거 트릭 반복 표시)이 이 Space를 양보해야 하는지.
 * 키보드(Tab)로 초점을 옮긴 누를 수 있는 컨트롤에서 누른 Space는 그 컨트롤의 것이다. 창이 막으면(`preventDefault`)
 * 스위치·단추가 켜지지 않았다(타이머 설정 스위치, 2026-12-08). 마우스로 눌러 초점이 남은 컨트롤은 화면의 Space로 둔다
 * (눌렀던 단추가 Space로 다시 눌리지 않게)
 */
export function spaceForFocused(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest(PRESSABLE);
  if (!control) return false;
  return control !== pointerFocused && !control.contains(pointerFocused);
}
