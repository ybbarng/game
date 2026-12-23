import { slotOfToken } from "./slot-token";

/*
 * 그만둔 게임의 화면. 끊긴 사람의 열쇠가 없거나 판이 끝까지 가지 않아 끝내 열리지 않는 카드가 있다(섞는 중이던 손패,
 * 방금 먹은 카드, 마이티에서 남이 버린 카드). 참가자 기기는 카드가 열린 화면부터 차례대로 넘기므로, 그 카드를
 * 기다리면 끝 화면이 영영 오지 않는다. 그런 카드는 빼고 끝 화면까지 넘긴다. 자리 표는 화면에 남기지 않는다
 */

const unopened = (card: unknown): boolean =>
  typeof card === "string" && slotOfToken(card) !== null;

/**
 * 화투·원카드 화면에서 열지 못한 카드(자리 표)를 뺀다: 내 손패에서는 그 카드만, 방금 먹은 카드는 비운다. 결과 손패
 * (`result.hands`)는 내 자리(`seat`)면 그 카드만 빼고(끝 화면이 내 손패를 여기서 그린다), 남의 손패는 통째로 null로
 * 둔다(화면은 그 자리를 뒷면 부채로 그린다). 그러고도 자리 표가 남으면 null
 */
export function hideUnopenedHands<View>(view: View, seat: number): View | null {
  const v = view as {
    hand?: unknown;
    drawn?: unknown;
    result?: { hands?: unknown } | null;
  };
  const next: Record<string, unknown> = { ...v };
  if (Array.isArray(v.hand)) next.hand = v.hand.filter((c) => !unopened(c));
  if (unopened(v.drawn)) next.drawn = null;
  if (Array.isArray(v.result?.hands))
    next.result = {
      ...v.result,
      hands: (v.result.hands as unknown[]).map((h, s) => {
        if (!Array.isArray(h) || !h.some(unopened)) return h;
        return s === seat ? h.filter((c) => !unopened(c)) : null;
      }),
    };
  return JSON.stringify(next).includes('"?_') ? null : (next as View);
}

/**
 * 끝난 게임의 화면에서 못 연 카드를 빼도 되는 때를 정한다. 참가자 기기가 화면을 넘길 때(`flush`) 본다.
 *
 * 열쇠를 모두 공개한 판(마지막 턴, 판 끝)은 곧 다 열리므로 기다렸다가 진짜 카드로 넘긴다. 열린 판은 판 끝 검증이 받은
 * 화면과 다시 계산한 화면을 글자까지 견주므로, 먼저 가린 화면을 넘기면 정직한 방장을 짚는다. 열쇠가 끝내 오지 않으면
 * (그 순간에 끊긴 사람) 검증도 그 판을 다시 계산하지 못하니, 검증과 같은 시간만 기다린 뒤 가린다
 */
export class QuitViews {
  private ended = false;
  private gaveUp = false;

  constructor(
    private readonly options: {
      /** 이 판의 열쇠를 모두 공개했나 */
      revealed: (round: number) => boolean;
      /** 공개한 판이 다 열릴 때까지. 제한 시간이 지나면 false */
      whenOpened: (round: number) => Promise<boolean>;
      flush: () => void;
    },
  ) {}

  /** 게임이 끝난 화면이 왔다 */
  end(round: number): void {
    if (this.ended) return;
    this.ended = true;
    if (!this.options.revealed(round)) return;
    void this.options.whenOpened(round).then((opened) => {
      if (!opened) this.gaveUp = true;
      this.options.flush();
    });
  }

  /** 이 판 화면에서 못 연 카드를 빼고 넘겨도 되나 */
  mayHide(round: number): boolean {
    return this.ended && (this.gaveUp || !this.options.revealed(round));
  }
}
