import { type Clock, realClock } from "@game/fair-play/clock";

import { afterSeen, HOST_HAS_ALL } from "@/components/lobby-change";
import { ro } from "@/lib/josa";
import type { LobbyState } from "@/net/protocol";
import type { StartFacts } from "@/net/start-facts";

import { type RuleChange, ruleChange } from "./rule-change";
import type { RuleList } from "./rule-list";

/** 바뀐 뒤 대기실이 이만큼 보였으면 읽은 것으로 본다 */
export const LATE_CHANGE_MS = 5_000;

/** 바뀐 규칙이 이만큼까지면 이름과 값을 말하고, 넘으면 개수와 다시 볼 자리를 말한다 */
const TOLD_CHANGES = 2;

/** 방장이 대기실에서 바꿀 수 있는 것: 규칙과 방 종류(암호화방이면 `fair`가 있다) */
type LobbyTerms = Pick<LobbyState, "ruleCode" | "ruleName" | "fair">;

/** 참가자 방(`GuestRoom`)에서 듣는 것 */
interface HeardRoom {
  readonly startFacts: Pick<StartFacts, "gameNo"> | null;
  on(event: "lobby", listener: (lobby: LobbyTerms) => void): unknown;
  on(event: "seat", listener: () => void): unknown;
}

/** 지금 값과, 참가자가 마지막으로 읽은 값 */
class Watched<T> {
  private values: { read: T; now: T } | null = null;
  private cancel = () => {};
  private readonly clock: Clock;
  private readonly differs: (a: T, b: T) => boolean;

  constructor(clock: Clock, differs: (a: T, b: T) => boolean) {
    this.clock = clock;
    this.differs = differs;
  }

  see(value: T): void {
    // 처음 받은 값은 바뀐 것이 아니다
    this.values ??= { read: value, now: value };
    const changed = this.differs(this.values.now, value);
    this.values.now = value;
    if (!changed) return;
    this.cancel();
    this.cancel = afterSeen(this.clock, LATE_CHANGE_MS, () => this.markRead());
  }

  /** 시작했다. 읽은 값과 지금 값을 돌려주고, 지금 값을 읽은 것으로 친다 */
  take(): { read: T; now: T } | null {
    const values = this.values && { ...this.values };
    this.cancel();
    this.markRead();
    return values;
  }

  private markRead(): void {
    if (this.values) this.values.read = this.values.now;
  }
}

/**
 * 참가자 기기: 방장이 규칙이나 방 종류를 바꾸고 참가자가 읽기 전에 시작했는지 본다. 다른 탭을 보는 동안은 읽는 시간으로
 * 치지 않는다. 규칙은 대기실이 보이는 목록(`listOf`)으로 견줘, 효과 없는 옵션만 바뀐 것은 알리지 않는다.
 * 돌려주는 함수를 게임의 첫 화면을 열 때 부르면 알릴 글을 한 번 준다. 새로고침하면 새로 보기 시작한다
 */
export function watchLateChange(
  room: HeardRoom,
  /** 대기실에 보이는 규칙 목록. 읽지 못하는 규칙이면 null */
  listOf: (lobby: LobbyTerms) => RuleList | null,
  clock: Clock = realClock,
): () => string | null {
  const rules = new Watched<RuleList>(
    clock,
    (a, b) => ruleChange(a, b) !== null,
  );
  const fair = new Watched<boolean>(clock, (a, b) => a !== b);
  let told: string | null = null;
  let startedGame: number | null = null;
  room.on("lobby", (lobby) => {
    const list = listOf(lobby);
    if (!list) return;
    rules.see(list);
    fair.see(lobby.fair !== undefined);
  });
  // 시작을 들으면 그때의 값(`startFacts`)을 남기라고 자리 알림이 온다. 한 게임에 처음 온 것만 본다
  room.on("seat", () => {
    const facts = room.startFacts;
    if (!facts || facts.gameNo === startedGame) return;
    startedGame = facts.gameNo;
    const list = rules.take();
    const kind = fair.take();
    told = lateChangeText(
      list && ruleChange(list.read, list.now),
      kind && kind.read !== kind.now ? kind.now : null,
    );
  });
  return () => {
    const text = told;
    told = null;
    return text;
  };
}

function lateChangeText(
  rules: RuleChange | null,
  /** 바뀐 방 종류(암호화방이면 true). 바뀌지 않았으면 null */
  fair: boolean | null,
): string | null {
  const parts: string[] = [];
  if (rules) {
    parts.push(
      rules.renamed
        ? `규칙을 ${ro(rules.renamed)} 바꿨어요.`
        : "규칙을 바꿨어요.",
    );
    const count = rules.changed.length + rules.gone.length;
    if (count > 0 && count <= TOLD_CHANGES && rules.gone.length === 0)
      parts.push(...rules.changed.map((d) => `${d.label}: ${d.value}.`));
    else if (count > 0)
      parts.push(
        `달라진 규칙은 ${count}개예요. 지금 규칙은 「설정」에서 볼 수 있어요.`,
      );
  }
  if (fair !== null)
    parts.push(
      `${rules ? "방 종류도 " : ""}${ro(fair ? "암호화방" : "일반방")} 바꿨어요.`,
      ...(fair ? [] : [HOST_HAS_ALL]),
    );
  return parts.length > 0 ? `방장이 시작 직전에 ${parts.join(" ")}` : null;
}
