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
/**
 * 마지막으로 초점을 옮길 만한 입력이 마우스·손가락이었나. 대화 상자를 닫으면 연 단추로 초점이 코드로 돌아오는데
 * (`Dialog`), 마우스로 열고 닫았으면 그것도 마우스로 받은 초점이다
 */
let byPointer = false;
/** 초점을 옮기는 키 */
const FOCUS_KEYS = [
  "Tab",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
];

/** 창에 한 번 단다(문서마다 하나). 시험은 새 문서마다 다시 단다 */
export function watchFocusSource(win: Window): void {
  const flag = win as Window & { __spaceForFocused?: boolean };
  if (flag.__spaceForFocused) return;
  flag.__spaceForFocused = true;
  win.addEventListener(
    "pointerdown",
    () => {
      byPointer = true;
    },
    true,
  );
  win.addEventListener(
    "keydown",
    (e) => {
      if (FOCUS_KEYS.includes(e.key)) byPointer = false;
    },
    true,
  );
  win.addEventListener(
    "focusin",
    (e) => {
      pointerFocused =
        byPointer && e.target instanceof Element ? e.target : null;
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

/**
 * 창 단위 단축키를 판이 받아도 되는 키인가. 글을 쓰는 칸과 열린 대화 상자에서 누른 키, 브라우저·운영체제 단축키
 * (⌘1, Ctrl+Space 등)는 판의 것이 아니다
 */
export function boardMayTake(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (!(e.target instanceof Element)) return true;
  return !e.target.closest(
    'input, textarea, select, [contenteditable="true"], [aria-modal="true"]',
  );
}

/**
 * 수를 두는 단추(카드·윷)가 제 초점에서 받은 키를 처리한다. Enter·Space를 처음 누를 때 한 번만 `act`를 부르고, 브라우저가
 * 그 키로 단추를 또 누르지 않게 막는다. 맡은 키면 true
 */
export function pressWithKey(
  e: Pick<KeyboardEvent, "key" | "repeat" | "preventDefault">,
  act: () => void,
): boolean {
  if (e.key !== "Enter" && e.key !== " ") return false;
  e.preventDefault();
  if (!e.repeat) act();
  return true;
}

/**
 * Enter·Space로 판이 수를 두어도 되는가. 되돌릴 수 없는 수(카드 내기·외침·던지기)가 나가므로, 초점이 스스로 눌리는 것
 * (단추·링크·펴고 접는 줄)에 있으면 그것이 눌리게 둔다. `afterPointer`는 마우스로 눌러 초점만 남은 단추를 판에 둔다
 * (화면 단추로 숫자를 넣고 Enter로 내는 것처럼 눌렀던 단추를 다시 누를 까닭이 없을 때). 누른 채 있는 키는 앞에서 이미
 * 무언가를 눌렀으니 새 수를 두지 않는다. `held`는 누르고 있어도 되는 키(숫자를 올리고 내리는 화살표 등)만 켠다
 */
export function boardMayAct(
  e: KeyboardEvent,
  { afterPointer = false, held = false } = {},
): boolean {
  if (!boardMayTake(e) || (e.repeat && !held)) return false;
  if (!(e.target instanceof Element)) return true;
  if (e.target.closest("a[href]")) return false;
  return afterPointer
    ? !spaceForFocused(e.target)
    : e.target.closest(PRESSABLE) === null;
}
