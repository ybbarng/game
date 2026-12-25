import { obj, subj } from "@/lib/josa";

import type { Folded, FoldReason } from "./protocol";

const TEXTS: Record<FoldReason, (name: string) => string> = {
  left: (name) => `${subj(name)} 나가 게임을 시작하지 못했어요.`,
  kicked: (name) => `${obj(name)} 내보내 게임을 시작하지 못했어요.`,
  lost: (name) => `${subj(name)} 돌아오지 않아 게임을 시작하지 못했어요.`,
  reloaded: () => "방장이 새로고침해 게임을 시작하지 못했어요.",
  halted: () => "카드를 나누다 문제를 찾아 게임을 시작하지 못했어요.",
};

/** 접은 까닭과 빠진 사람의 이름. 이름은 이 기기가 아는 것이고, 모르면 null */
export interface FoldedNotice extends Folded {
  name: string | null;
}

/** 첫 판을 나누다 게임을 접었을 때 보일 글. 다른 화면이 모르는 까닭을 보냈으면 null */
export function foldedText({ why, name }: FoldedNotice): string | null {
  if (!Object.hasOwn(TEXTS, why)) return null;
  // 이름이 「나」·「내」인 친구는 「내가 나가」로 읽힌다
  const who = name === "나" || name === "내" ? null : name;
  return TEXTS[why](who ?? "한 명");
}

/** `HostRoom.start`·`rematch`가 첫 판을 나누다 게임을 접었다. 방은 그대로라 다시 시작할 수 있다 */
export class FoldedStart extends Error {
  constructor(folded: FoldedNotice) {
    super(foldedText(folded) ?? "");
    this.name = "FoldedStart";
  }
}
