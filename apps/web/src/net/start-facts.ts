import type { Commitment, LobbySeat, LobbyState } from "./protocol";

/**
 * 방장이 시작을 알린 때의 규칙·방 종류·컴퓨터 단계·자리·약속. 참가자는 게임이 끝날 때까지 이 값으로 화면을 그리고
 * 기록을 확인한다(`docs/13-mental-poker.md` 「시작할 때 들은 값」). 연결·투표처럼 게임 중에 바뀌는 것은 넣지 않는다
 */
export interface StartFacts {
  /** 이 방에서 몇 번째 게임의 것인가 */
  gameNo: number;
  ruleCode: string;
  fair?: LobbyState["fair"];
  botLevel?: number;
  botPlan?: number;
  /** 방장 화면이 따르는 약속 번호. 없으면 1이거나, 이것을 남기기 전에 시작한 게임이다 */
  roomPlan?: number;
  seats: Pick<LobbySeat, "seat" | "name" | "kind">[];
  /** 내가 앉은 자리. 이것을 남기기 전 화면이 남긴 값에는 없다 */
  mySeat?: number;
  /** 시작을 알린 방장 연결. 이미 하던 게임에 이어졌거나, 이것을 남기기 전 화면이 남긴 값이면 없다 */
  hostLink?: string;
  /** 처음 들은 약속. 시드는 이 가운데 것으로만 센다 */
  commitments: Commitment[];
  /** 새로고침한 뒤에 들은 것이라 정말 시작할 때의 것인지는 모른다 */
  unheard?: true;
  /** 시작을 알린 말에서 찾은 문제. 새로고침해도 이 게임의 결과로 남는다 */
  problem?: string;
  /** 이 게임에 쓸 비밀 값을 방장에게 보냈다. 보내기 전에 남긴다 */
  revealed?: true;
  /** 이 게임의 시드나 화면을 받았다 */
  begun?: true;
  /** 이 게임의 화면을 받았다 */
  shown?: true;
  /** 이 게임의 끝 기록을 받았다 */
  over?: true;
}

export function startFactsOf(
  lobby: LobbyState,
  heard: Pick<StartFacts, "gameNo" | "commitments"> & {
    unheard: boolean;
    problem: string | null;
    mySeat: number | null;
    hostLink: string | null;
  },
): StartFacts {
  return {
    gameNo: heard.gameNo,
    ruleCode: lobby.ruleCode,
    ...(lobby.fair ? { fair: { group: lobby.fair.group } } : {}),
    ...(lobby.botLevel !== undefined ? { botLevel: lobby.botLevel } : {}),
    ...(lobby.botPlan !== undefined ? { botPlan: lobby.botPlan } : {}),
    ...(lobby.roomPlan !== undefined ? { roomPlan: lobby.roomPlan } : {}),
    seats: lobby.seats.map(({ seat, name, kind }) => ({ seat, name, kind })),
    ...(heard.mySeat !== null ? { mySeat: heard.mySeat } : {}),
    ...(heard.hostLink !== null ? { hostLink: heard.hostLink } : {}),
    commitments: heard.commitments.map(({ seat, hash }) => ({ seat, hash })),
    ...(heard.unheard ? { unheard: true as const } : {}),
    ...(heard.problem ? { problem: heard.problem } : {}),
  };
}

/** 앞서 들은 약속에 없거나 바뀌었거나 두 번 적힌 자리. 모두 맞으면 null(값을 내지 못한 사람 것은 빠질 수 있다) */
export function changedCommitment(
  told: readonly Commitment[],
  heard: readonly Commitment[],
): number | null {
  const left = new Map(heard.map((c) => [c.seat, c.hash]));
  for (const { seat, hash } of told) {
    if (left.get(seat) !== hash) return seat;
    left.delete(seat);
  }
  return null;
}

/** 내 약속(`hash`)이 적힌 참가자 자리. 한 번만 적혀 있을 때만 안다 */
export function guestSeatOf(
  hash: string,
  commitments: readonly Commitment[],
): number | null {
  const [mine, again] = commitments.filter((c) => c.hash === hash);
  return mine && !again && mine.seat !== 0 ? mine.seat : null;
}

/** 시작할 때 사람이 앉지 않은 자리나 같은 자리에 두 번 적힌 약속. 없으면 null */
export function strayCommitment({
  seats,
  commitments,
}: StartFacts): number | null {
  const people = new Set(
    seats.filter((s) => s.kind !== "bot").map((s) => s.seat),
  );
  for (const { seat } of commitments) if (!people.delete(seat)) return seat;
  return null;
}

/**
 * 게임 중에 받은 대기실 소식을 시작할 때 들은 값에 맞춘다. 정직한 방장에게 생기는 변화 둘만 받는다.
 *
 * - 사람 자리가 컴퓨터 자리로: 시작을 알린 뒤 비밀 값을 내기 전에 나간 사람의 자리다. 컴퓨터 자리는 수를 모두 다시
 *   계산하므로 더 엄하게 본다. 반대로는 받지 않는다(컴퓨터가 둔 수를 확인에서 빼는 셈이다)
 * - 컴퓨터 계획 판이 섞였다(`botPlanMixed`): 방장이 게임 중에 새 화면으로 새로고침했다. 결과에 「확인하지 못했어요」로 보인다
 */
export function holdStart(lobby: LobbyState, facts: StartFacts): LobbyState {
  const { fair: _, botLevel: _level, botPlan, ...rest } = lobby;
  const now = new Map(lobby.seats.map((s) => [s.seat, s]));
  return {
    ...rest,
    ruleCode: facts.ruleCode,
    ...(facts.fair ? { fair: facts.fair } : {}),
    ...(lobby.botPlanMixed
      ? botPlan !== undefined
        ? { botPlan }
        : {}
      : {
          ...(facts.botLevel !== undefined ? { botLevel: facts.botLevel } : {}),
          ...(facts.botPlan !== undefined ? { botPlan: facts.botPlan } : {}),
        }),
    seats: facts.seats.map((start) => {
      const seat = now.get(start.seat);
      if (seat?.kind === start.kind) return { ...seat, name: start.name };
      if (start.kind === "guest" && seat?.kind === "bot") return seat;
      return { ...start, connected: start.kind !== "guest" };
    }),
  };
}

/** 사람 자리가 비어 컴퓨터가 맡았으면 기억한 것도 바꾼다(다시 사람 자리라고 해도 받지 않게) */
export function vacatedIn(facts: StartFacts, lobby: LobbyState): StartFacts {
  const bots = new Map(
    lobby.seats.filter((s) => s.kind === "bot").map((s) => [s.seat, s.name]),
  );
  return {
    ...facts,
    seats: facts.seats.map((s) =>
      s.kind === "guest" && bots.has(s.seat)
        ? { ...s, kind: "bot" as const, name: bots.get(s.seat) as string }
        : s,
    ),
  };
}
