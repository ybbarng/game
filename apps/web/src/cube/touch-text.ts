/**
 * 키보드 없는 기기의 글(2026-11-05 점검): 배우기 글은 「R을 쳐 보세요」처럼 키보드로 치는 것을 전제한다.
 * 휴대폰은 큐브를 밀거나 단추·키 그림을 눌러 돌리므로 「돌려 보세요」로 읽히게 바꾼다. 수 표기와 다른 글은 그대로 둔다.
 */
const TOUCH_WORDS: [RegExp, string][] = [
  [/힌트의 키를 눌러요/g, "힌트를 봐요"],
  [/쳐 보세요/g, "돌려 보세요"],
  [/쳐 봐요/g, "돌려 봐요"],
  [/쳐서/g, "돌려서"],
  [/더 쳐 /g, "더 돌려 "],
  [/쳐요/g, "돌려요"],
];

/**
 * 기기마다 다른 돌리는 법(쪽 자료 `how`, 2026-12-05 처음 온 사람 점검): 휴대폰은 스티커를 밀면 그 층이, 빈 곳을 밀면
 * 큐브 전체가 돌고, 마우스로 끌면 보는 각도만 바뀐다(`view/cube-view.ts` onPointerDown). 쪽 글 뒤 문단으로 붙는다.
 * - turn: 처음 돌려 보는 쪽(2강 1쪽). 단추는 면 이름(표기를 배우기 전)
 * - keys: 수를 치는 법(3강 「수」를 알리는 쪽). 휴대폰은 글자 단추, 컴퓨터는 키
 */
export const HOW_TO = {
  turn: {
    // 단추가 도는 쪽과 「반대 방향」은 처음 보는 독자 검토에서 막혔다(2026-12-05): 해 보기 힌트를 단추로 따라 하려면 필요하다
    touch:
      "휴대폰에서는 스티커 위를 손가락으로 밀면 그 층이 돌고, 큐브 밖 빈 곳을 밀면 큐브 전체가 돌아요. 큐브 밑에 놓인 「윗면」·「앞면」 같은 단추를 눌러도 돌아요. 단추는 그 면을 마주 볼 때 시곗바늘이 도는 쪽으로 돌리고, 「반대 방향」을 켜면 거꾸로 돌려요.",
    pointer:
      "컴퓨터에서는 큐브 밑에 놓인 「윗면」·「앞면」 같은 단추를 눌러 돌려요. 단추는 그 면을 마주 볼 때 시곗바늘이 도는 쪽으로 돌리고, 「반대 방향」을 켜면 거꾸로 돌려요. 마우스로 큐브를 끌면 보는 각도만 바뀌어요.",
  },
  keys: {
    // 작은따옴표·2가 붙은 수를 단추로 치는 법(3강 해 보기에서 바로 쓴다)
    touch:
      "휴대폰에서는 큐브 아래 글자 단추를 눌러 수를 쳐요. 작은따옴표가 붙은 수는 「′ 반대」를 켜고 누르고, 2가 붙은 수는 같은 단추를 두 번 눌러요.",
    pointer:
      "컴퓨터에서는 키보드 키를 눌러 수를 쳐요. 어느 키를 칠지는 「해 보기」의 노란 칸에 보여요.",
  },
} as const;
export type HowTo = keyof typeof HOW_TO;

export function howText(how: HowTo, noKeyboard: boolean): string {
  return HOW_TO[how][noKeyboard ? "touch" : "pointer"];
}

export function touchText(text: string, noKeyboard: boolean): string {
  if (!noKeyboard) return text;
  let out = text;
  for (const [from, to] of TOUCH_WORDS) out = out.replace(from, to);
  return out;
}
