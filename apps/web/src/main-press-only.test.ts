// 포인터 이벤트(pointerdown·pointerup)를 직접 받는 곳은 `lib/pressed-here`로 어떤 누름을 받을지 정한다. click과 달리 이
// 이벤트는 오른쪽 단추에도, 다른 곳에서 시작한 누름에도 와서, 그대로 받으면 오른쪽 클릭으로 카드가 나가고 돌이 놓인다
import { describe, expect, it } from "vitest";

const sources: Record<string, string> = import.meta.glob(
  [
    "./**/*.{ts,tsx}",
    "!./**/*.test.{ts,tsx}",
    "!./lab/**",
    "!./lib/pressed-here.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 어떤 단추로 눌렀는지 구별하지 않아도 되는 곳과 까닭 */
const ANY_PRESS: Record<string, string> = {
  "./components/hand-controls.ts": "손가락(touch)만 받는다",
  "./components/options/SoundSetting.tsx": "바뀐 크기로 소리만 들려준다",
  "./game/sound.ts": "첫 누름에 소리를 켠다",
  "./lib/space-for-focused.ts": "마지막에 누른 것이 포인터인지만 본다",
  "./minhwatu/components/MinhwatuTable.tsx": "마우스가 아닌지만 적는다",
  "./nyrongppong/components/NyrongppongGame.tsx":
    "마우스인지 손가락인지만 적는다",
  "./stardraw/components/IdleHint.tsx": "쉬는 시간을 잰다",
  "./stardraw/components/RoomView.tsx": "길게 누르기와 오른쪽 클릭이 같은 메뉴",
  "./stardraw/components/SkyBoard.tsx": "바깥을 누르면 닫는다",
  "./stardraw/components/StardrawNav.tsx": "바깥을 누르면 닫는다",
  "./stardraw/passkey-watch.ts": "사람이 화면을 만졌는지만 본다",
};

/** 포인터 누름을 받는 코드. 이벤트를 막기만 하는 줄은 뺀다 */
const takesPress = (src: string) =>
  /onPointer(?:Down|Up)(?:Capture)?(?:=\{|: )(?!\(e\) => e\.stopPropagation\(\)\})|"pointer(?:down|up)"/.test(
    src,
  );
const usesShared = (src: string) => /\b(?:mainPress|pressedHere)\(/.test(src);

const takers = Object.keys(sources).filter((path) =>
  takesPress(sources[path] ?? ""),
);

describe("포인터 누름", () => {
  it("직접 받는 곳은 공용 판단을 쓰거나 까닭이 적혀 있다", () => {
    const missing = takers.filter(
      (path) => !usesShared(sources[path] ?? "") && !(path in ANY_PRESS),
    );
    expect(missing).toEqual([]);
  });

  it("까닭을 적은 곳은 지금도 누름을 직접 받는다", () => {
    expect(
      Object.keys(ANY_PRESS).filter((path) => !takers.includes(path)),
    ).toEqual([]);
  });

  it("단추 번호를 따로 견주지 않는다(Control 클릭을 놓친다)", () => {
    const own = Object.keys(sources).filter((path) =>
      /\.button (?:!==|===) 0/.test(sources[path] ?? ""),
    );
    expect(own).toEqual([]);
  });

  it("누름을 받는 꼴을 알아본다", () => {
    expect(takesPress("onPointerUp={release}")).toBe(true);
    expect(takesPress("onPointerDown: (e) => {")).toBe(true);
    expect(takesPress("onPointerDownCapture={(e) => {")).toBe(true);
    expect(takesPress('c.addEventListener("pointerdown", down)')).toBe(true);
    expect(takesPress("onPointerDown={(e) => e.stopPropagation()}")).toBe(
      false,
    );
  });
});
