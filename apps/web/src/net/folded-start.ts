import { obj, subj } from "@/lib/josa";

import type { Folded, FoldReason } from "./protocol";

const TEXTS: Record<FoldReason, (name: string) => string> = {
  left: (name) => `${subj(name)} 나가 게임을 시작하지 못했어요.`,
  kicked: (name) => `${obj(name)} 내보내 게임을 시작하지 못했어요.`,
  lost: (name) => `${subj(name)} 돌아오지 않아 게임을 시작하지 못했어요.`,
  late: (name) => `${subj(name)} 아직 준비되지 않아 게임을 시작하지 못했어요.`,
  mixed: () => "함께할 친구가 없어 게임을 시작하지 못했어요.",
  reloaded: () => "방장이 새로고침해 게임을 시작하지 못했어요.",
  halted: () => "카드를 나누다 문제를 찾아 게임을 시작하지 못했어요.",
};

/** 친구 둘 이상이 같은 까닭으로 빠졌을 때 */
const ALL_TEXTS: Partial<Record<FoldReason, string>> = {
  left: "친구가 모두 나가 게임을 시작하지 못했어요.",
  kicked: "친구를 모두 내보내 게임을 시작하지 못했어요.",
  lost: "친구가 모두 돌아오지 않아 게임을 시작하지 못했어요.",
  late: "친구가 모두 아직 준비되지 않아 게임을 시작하지 못했어요.",
};

/** 접은 까닭과 빠진 사람의 이름. 이름은 이 기기가 아는 것이고, 모르면 null */
export interface FoldedNotice extends Folded {
  name: string | null;
}

/** 첫 판을 나누다 게임을 접었을 때 보일 글. 다른 화면이 모르는 까닭을 보냈으면 null */
export function foldedText({ why, name, all }: FoldedNotice): string | null {
  if (!Object.hasOwn(TEXTS, why)) return null;
  const everyone = all ? ALL_TEXTS[why] : undefined;
  if (everyone) return everyone;
  // 이름이 「나」·「내」인 친구는 「내가 나가」로 읽힌다
  const who = name === "나" || name === "내" ? null : name;
  return TEXTS[why](who ?? "한 명");
}

/** 함께 시작하려다 빠진 친구와 그 까닭 */
export interface MissingFriend {
  seat: number;
  name: string;
  token: string;
  why: "left" | "kicked" | "lost" | "late";
}

/** 시작하지 못하게 한 친구들. `alone`이면 함께할 친구가 한 명도 남지 않아 멈췄다 */
export interface Missing {
  friends: [MissingFriend, ...MissingFriend[]];
  alone: boolean;
}

/** 빠진 친구들의 까닭을 하나로 말한다. 까닭이 서로 다르면 모두에게 맞는 말을 고른다 */
export function noticeOf(friends: Missing["friends"]): FoldedNotice {
  const [{ why, seat, name }, ...others] = friends;
  if (others.length === 0) return { why, seat, name };
  return others.every((friend) => friend.why === why)
    ? { why, all: true, name: null }
    : { why: "mixed", name: null };
}

/** 친구를 기다리는 사이 방장이 방을 닫아 `HostRoom.start`·`rematch`를 그만뒀다. 알릴 방이 없어 화면에 보이지 않는다 */
export class ClosedStart extends Error {
  constructor() {
    super("방을 닫아 게임을 시작하지 않았어요.");
    this.name = "ClosedStart";
  }
}

/** `HostRoom.start`·`rematch`가 첫 판을 나누다 게임을 접었다. 방은 그대로라 다시 시작할 수 있다 */
export class FoldedStart extends Error {
  constructor(folded: FoldedNotice) {
    super(foldedText(folded) ?? "");
    this.name = "FoldedStart";
  }
}
