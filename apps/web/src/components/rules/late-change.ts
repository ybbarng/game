import { type Clock, realClock } from "@game/fair-play/clock";

import type { StartFacts } from "@/net/start-facts";

/** 바뀐 것을 받은 지 이 안에 게임이 시작되면 읽어 볼 틈이 없었던 것으로 본다 */
export const LATE_CHANGE_MS = 5_000;

/** 방장이 대기실에서 바꿀 수 있는 것: 규칙과 방 종류(암호화방이면 `fair`가 있다) */
type LobbyTerms = Pick<StartFacts, "ruleCode" | "fair">;

/** 참가자 방(`GuestRoom`)에서 듣는 것 */
interface HeardRoom {
  readonly startFacts: StartFacts | null;
  on(event: "lobby", listener: (lobby: LobbyTerms) => void): unknown;
  on(event: "seat", listener: () => void): unknown;
}

/** 값 하나가 언제 무엇에서 바뀌었는지 */
class Watched<T> {
  private now: { value: T } | null = null;
  /** 아직 읽을 틈이 없었던 바뀜. `from`은 읽을 틈이 있었던 마지막 값 */
  private change: { from: T; at: number } | null = null;

  see(value: T, at: number): void {
    if (this.now && this.now.value !== value) {
      const fresh =
        this.change !== null && at - this.change.at <= LATE_CHANGE_MS;
      this.change = {
        from: fresh && this.change ? this.change.from : this.now.value,
        at,
      };
    }
    this.now = { value };
  }

  /** `at`에 시작했다. 읽은 값과 다른 값으로 시작했는가. 물어본 뒤에는 지금 값을 읽은 것으로 친다 */
  take(at: number): boolean {
    const { change, now } = this;
    this.change = null;
    return (
      change !== null &&
      at - change.at <= LATE_CHANGE_MS &&
      change.from !== now?.value
    );
  }
}

/**
 * 참가자 기기: 방장이 규칙이나 방 종류를 바꾸고 곧바로 시작했는지 본다. 시간은 이 기기가 받은 때부터 잰다.
 * 돌려주는 함수를 게임의 첫 화면을 열 때 부르면 알릴 글을 한 번 준다. 새로고침하면 새로 보기 시작해, 처음 받은 값은
 * 바뀐 것으로 치지 않는다
 */
export function watchLateChange(
  room: HeardRoom,
  clock: Clock = realClock,
): () => string | null {
  const rules = new Watched<string>();
  const fair = new Watched<boolean>();
  const see = (terms: LobbyTerms) => {
    const at = clock.now();
    rules.see(terms.ruleCode, at);
    fair.see(terms.fair !== undefined, at);
  };
  let told: string | null = null;
  let startedGame: number | null = null;
  room.on("lobby", see);
  // 시작을 들으면 그때의 값(`startFacts`)을 남기라고 자리 알림이 온다. 한 게임에 처음 온 것만 본다
  room.on("seat", () => {
    const facts = room.startFacts;
    if (!facts || facts.gameNo === startedGame) return;
    startedGame = facts.gameNo;
    const at = clock.now();
    told = lateChangeText(
      rules.take(at),
      fair.take(at),
      facts.fair !== undefined,
    );
  });
  return () => {
    const text = told;
    told = null;
    return text;
  };
}

function lateChangeText(
  rules: boolean,
  kind: boolean,
  fairNow: boolean,
): string | null {
  if (!rules && !kind) return null;
  const toKind = fairNow ? "암호화방으로 바꿨어요." : "일반방으로 바꿨어요.";
  const what = !kind
    ? "규칙을 바꿨어요."
    : rules
      ? `규칙을 바꾸고 ${toKind}`
      : toKind;
  return `방장이 시작 직전에 ${what}`;
}
