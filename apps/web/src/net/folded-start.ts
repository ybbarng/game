import type { FoldReason, LobbyState } from "./protocol";

/** 첫 판을 나누다 게임을 접었을 때 방장과 참가자에게 보이는 글 */
export const FOLDED_TEXTS: Record<FoldReason, string> = {
  left: "한 명이 나가 게임을 시작하지 못했어요.",
  kicked: "한 명을 내보내 게임을 시작하지 못했어요.",
  lost: "한 명이 돌아오지 않아 게임을 시작하지 못했어요.",
  reloaded: "방장이 새로고침해 게임을 시작하지 못했어요.",
};

/** 대기실에 보일 글. 접은 적이 없거나 다른 화면이 모르는 까닭을 보냈으면 null */
export const foldedText = ({
  folded,
}: Pick<LobbyState, "folded">): string | null =>
  folded && Object.hasOwn(FOLDED_TEXTS, folded) ? FOLDED_TEXTS[folded] : null;

/** `HostRoom.start`·`rematch`가 첫 판을 나누다 게임을 접었다. 방은 그대로라 다시 시작할 수 있다 */
export class FoldedStart extends Error {
  constructor(why: FoldReason) {
    super(FOLDED_TEXTS[why]);
    this.name = "FoldedStart";
  }
}
