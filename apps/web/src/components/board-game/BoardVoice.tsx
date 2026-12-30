import { type ReactNode, useState } from "react";

import { LiveBox } from "@/components/LiveBox";

/** 기물을 옮기는 판에서 겨눈 자리에 덧붙일 말: 고른 기물인지, 고른 기물이 갈 수 있는 곳인지 */
export function cursorNote(
  cursor: number,
  selected: number | null,
  targets: ReadonlyMap<number, unknown>,
): string {
  if (cursor === selected) return ", 고름";
  return targets.has(cursor) ? ", 갈 수 있는 곳" : "";
}

/**
 * 판을 보지 않고 두는 사람에게 알리는 글. 판 그림은 화면 읽기 도구에 그림 하나로만 보여, 화살표로 겨눈 자리와 상대가 둔
 * 수를 따로 말해 준다. 화면에는 보이지 않고, 바뀐 쪽만 읽힌다
 */
export function BoardVoice<Side extends string | number>({
  turn,
  moved,
  cursor,
  children,
}: {
  /** 내가 둘 차례면 내 편, 아니면 null */
  turn: Side | null;
  /**
   * 마지막 수와 둔 편. 상대가 둔 수만 알린다. 판을 끝내 내 차례가 오지 않는 수도 알리려고 내 편을 기억해 둔다. 내 차례가
   * 온 적 없는 판(수순을 넘겨 보는 화면)은 저마다 알리는 글이 있어 말하지 않는다
   */
  moved: { by: Side; text: string } | null;
  /** 겨눈 자리와 거기 있는 것 */
  cursor: string | null;
  /** 판 그림 */
  children: ReactNode;
}) {
  const [mine, setMine] = useState(turn);
  if (turn !== null && turn !== mine) setMine(turn);
  return (
    <>
      {children}
      <LiveBox partly className="sr-only">
        <p data-voice="moved">
          {mine !== null && moved && moved.by !== mine && moved.text}
        </p>
        <p data-voice="cursor">{cursor}</p>
      </LiveBox>
    </>
  );
}
