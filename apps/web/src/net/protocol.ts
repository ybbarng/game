import type {
  FairControl,
  PublicView as FairPublicView,
  FairWire,
  GroupName,
} from "@game/fair-play";
import type { Action, GameEvent, PlayerView } from "@game/mighty-engine";

import type { RejectWhy } from "@/game/host";
import type { KitLoggedAction } from "@/game/kit";

/** 대기실 자리 하나 */
export interface LobbySeat {
  seat: number;
  name: string;
  kind: "host" | "guest" | "bot";
  /** 사람 자리가 지금 연결되어 있는가. 끊기면 잠시 뒤 컴퓨터가 대신 둔다 */
  connected: boolean;
  /** 사람 자리의 연결 아이디. 참가자끼리 직접 보낸 알림이 그 자리에서 왔는지 맞춰 본다 */
  peerId?: string;
  /** 참가자 연결의 인증서 지문(same-device.ts) */
  print?: string;
}

/** 이 페이지는 모든 연결에 인증서 하나를 쓴다고 이어진 상대에게 알리는 말 */
export const ONE_CERTIFICATE = { t: "oneCertificate" } as const;

/**
 * 방장과 참가자가 주고받는 약속의 번호. 2부터 방장은 판을 끝내는 걸음을 약속하고(`EndPromise`), 앞 게임의 끝에 게임
 * 번호를 싣고, 거절에 그때의 기록 길이를 싣는다(`tellsRejectAt`)
 */
const ROOM_PLAN = 2;

/** 방장이 대기실 소식에 싣는 약속 번호 */
export const roomPlanField = { roomPlan: ROOM_PLAN };

/**
 * 방장이 이 약속이 생기기 전에 연 화면인가. 새로고침해 달라고 안내하고, 예전 화면이 하지 않을 수 있는 일(판을 끝내는
 * 걸음의 약속, 놓친 것을 다시 보내기)을 기다리지 않는 데 쓴다. 방장의 말일 뿐이라 이것으로 확인을 건너뛰지 않는다
 */
export const hostIsOutdated = (lobby: LobbyState | null): boolean =>
  lobby !== null && (lobby.roomPlan ?? 1) < ROOM_PLAN;

export interface LobbyState {
  /** 방장 화면이 따르는 약속 번호(`ROOM_PLAN`). 없으면 1 */
  roomPlan?: number;
  /** 어떤 게임의 방인가(게임 키트 id: mighty, hearts). 다른 게임의 방에는 들어가지 않는다 */
  game?: string;
  /** 규칙 문자열(마이티는 원작 형식, 하트는 h1-…) */
  ruleCode: string;
  /** 방장이 붙인 규칙 이름(내 규칙). 기본 규칙이면 없다 */
  ruleName?: string;
  /** 빈자리 컴퓨터의 실력 단계. 판 끝에 컴퓨터 수를 다시 계산해 방장이 조종하지 않았는지 본다 */
  botLevel?: number;
  /**
   * 빈자리 컴퓨터의 계획 판 번호(`GameKit.botPlan`). 참가자는 자기 번호와 같을 때만 컴퓨터 수를 다시 계산한다.
   * 없으면 1(번호를 싣기 전 화면, net/bot-plan.ts)
   */
  botPlan?: number;
  /**
   * 게임 중에 방장이 새로고침해 이 게임의 컴퓨터 수가 두 계획 판 번호에 걸쳤다. 이때는 `botLevel`을 싣지 않아
   * 이 칸을 모르는 옛 화면도 컴퓨터 수를 맞춰 보지 않는다
   */
  botPlanMixed?: true;
  seats: LobbySeat[];
  started: boolean;
  /**
   * 멘탈 포커로 섞고 나눈다(docs/13-mental-poker.md). 방장도 남의 패를 모른다.
   * `group`은 쓰는 수의 크기(비트)
   */
  fair?: { group: GroupName };
  /**
   * 멘탈 포커 판에서 끊긴 사람을 오래 기다리면 여는 끝내기 투표. 연결된 사람(방장과 참가자)이 표를 낸다.
   * 과반이 끝내기를 고르거나 방장이 고르면 게임을 끝낸다
   */
  endVote?: { votes: { seat: number; end: boolean }[] };
  /** 이 방에서 몇 번째 게임인가(한 판 더). 첫 게임이면 없다 */
  gameNo?: number;
  /** 바로 앞 게임을 첫 판을 나누다 접은 까닭. 다시 시작하면 뺀다 */
  folded?: Folded;
}

/**
 * 첫 판을 나누다 게임을 접은 까닭: 한 명이 나갔다(`left`), 방장이 내보냈다(`kicked`), 끊긴 채 돌아오지 않는다(`lost`),
 * 이어져 있지만 새 약속을 내지 못했다(`late`), 여럿이 서로 다른 까닭으로 빠졌다(`mixed`), 방장이 새로고침했다(`reloaded`),
 * 문제를 찾아 멈췄다(`halted`)
 */
export type FoldReason =
  | "left"
  | "kicked"
  | "lost"
  | "late"
  | "mixed"
  | "reloaded"
  | "halted";

/**
 * `seat`은 빠진 사람의 자리. 이름은 받는 기기가 시작할 때 알던 대기실에서 찾는다. `all`은 친구 둘 이상이 모두 같은 까닭으로
 * 빠졌다
 */
export interface Folded {
  why: FoldReason;
  seat?: number;
  all?: true;
}

/**
 * 멘탈 포커 메시지가 속한 게임(한 판 더). 첫 게임 메시지는 꼬리표가 없다. 앞 게임에서 늦게 닿은 메시지
 * (뒤따라 보낸 섞기 증명 등)를 새 게임 진행에 넣지 않으려고 붙인다
 */
export function fairGameOf(message: FairMessage): number {
  const g = (message as { g?: unknown }).g;
  return typeof g === "number" ? g : 1;
}

/** 멘탈 포커 메시지에 게임 꼬리표를 붙인다(첫 게임은 그대로) */
export function tagFair(message: FairMessage, gameNo: number): FairMessage {
  if (gameNo <= 1) return message;
  const tagged: FairMessage & { g?: number } = { ...message };
  tagged.g = gameNo;
  return tagged;
}

/** 한 게임에만 쓰는 방장 메시지. 방장은 보낼 때 몇 번째 게임의 것인지(`gameNo`) 적는다 */
const GAME_BOUND: ReadonlySet<string> = new Set([
  "started",
  "seed",
  "fpRelay",
  "fpHistory",
  "snapshot",
  "audit",
]);

/** 한 게임에만 쓰는 메시지에 게임 번호를 적는다. 이미 적었으면(다시 보내는 앞 게임의 끝) 그대로 둔다 */
export function tagGame<M extends { t: string }>(message: M, gameNo: number) {
  if (!GAME_BOUND.has(message.t) || "gameNo" in message) return message;
  return { ...message, gameNo };
}

/**
 * 받은 메시지가 몇 번째 게임의 것인가. 게임에 매이지 않거나, 번호를 적지 않는 예전 화면의 방장이 보냈으면 null.
 *
 * 번호는 방장의 말이다. 참가자는 지난 게임이라고 적힌 것을 버리기만 하고, 확인을 건너뛰는 데 쓰지 않는다. 방장이 번호를
 * 속여 얻는 것은 그 메시지를 보내지 않은 것과 같다
 */
export function gameOf<V, E, A>(
  message: HostMessage<V, E, A> | FairMessage,
): number | null {
  if (isFairMessage(message)) return fairGameOf(message);
  if (message.t === "lobby") return message.lobby.gameNo ?? 1;
  if (!GAME_BOUND.has(message.t)) return null;
  const { gameNo } = message as { gameNo?: unknown };
  return typeof gameNo === "number" ? gameNo : null;
}

/** 게임 꼬리표를 뗀다(멘탈 포커 진행에는 원래 메시지만 넣는다) */
export function untagFair(message: FairMessage): FairMessage {
  if (!("g" in message)) return message;
  const { g: _, ...bare } = message as FairMessage & { g?: number };
  return bare as FairMessage;
}

/**
 * 한 사람에게만 보낸 메시지(하트에서 넘긴 카드 열쇠)에 하나를 더한다. 그 사람이 돌아오면 다시 보내려고 두는 것이라 지난
 * 게임·지난 판 것은 뺀다
 */
export function keepDirect(
  list: readonly FairMessage[] | undefined,
  message: FairMessage,
): FairMessage[] {
  const dealOf = (m: FairMessage) => (m as { deal?: number }).deal ?? 0;
  return [
    ...(list ?? []).filter(
      (m) =>
        fairGameOf(m) === fairGameOf(message) && dealOf(m) >= dealOf(message),
    ),
    message,
  ];
}

/**
 * 부정을 찾았다. 찾은 기기가 모두에게 직접 알린다(방장을 거치지 않는다).
 * 받은 쪽은 "그 사람의 주장"으로 보여 주고, 자기 기기가 찾은 것만 판을 멈추는 근거로 쓴다.
 */
export interface IncidentReport {
  t: "incident";
  /** 몇 번째 게임에서 찾았나. 예전 화면은 알리지 않는다 */
  gameNo?: number;
  /** 알린 사람 자리 */
  reporter: number;
  /** 탓한 자리. 누군지 가릴 수 없으면 null */
  seat: number | null;
  reason: string;
  /** 부정은 확실하지만 누가 했는지 확인하는 중(확정 알림이 뒤따른다) */
  pending?: boolean;
}

/** 내가 하는 게임(`mine`)이 아닌 다른 게임에서 찾은 부정인가 */
export function ofOtherGame(report: IncidentReport, mine: number): boolean {
  return typeof report.gameNo === "number" && report.gameNo !== mine;
}

/**
 * 부정 알림이 탓한 자리. 다른 게임에서 찾은 것이면 그 자리에 지금은 다른 사람이 앉아 있을 수 있어 방장만 가리킨다. 누군지
 * 모르면 null
 */
export function accusedSeat(
  report: IncidentReport,
  mine: number,
): number | null {
  if (typeof report.seat !== "number") return null;
  return report.seat > 0 && ofOtherGame(report, mine) ? null : report.seat;
}

/** 멘탈 포커 메시지(섞은 덱, 공개한 열쇠, 물음과 답, 판 기록). 기기끼리 모두에게 직접 보낸다 */
export type FairMessage = FairWire | FairControl;

export function isFairMessage(value: unknown): value is FairMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { t?: unknown }).t === "fp" &&
    typeof (value as { k?: unknown }).k === "string"
  );
}

/**
 * 참가자가 판 끝 검증 결과를 모두에게 직접 알린다(방장을 거치지 않는다).
 * 방장이 섞기를 조작했다면 그 결과를 숨길 수 없게 하려는 것이다.
 */
export interface AuditReport {
  t: "auditReport";
  seat: number;
  name: string;
  ok: boolean;
  reason?: string;
  /** 통과했지만 맞춰 보지 못한 것(컴퓨터 계획 판 번호가 달라 컴퓨터 수 확인 못 함 등) */
  unchecked?: string;
  /** 기록에 문제가 없지만 게임이 도중에 끝났다 */
  midway?: true;
}

/** 채팅 한 줄 */
export interface ChatMessage {
  id: string;
  seat: number;
  name: string;
  text: string;
}

/** 채팅 한 줄의 최대 길이 */
export const CHAT_MAX_LENGTH = 80;

/** 공정한 섞기: 처음에는 해시만, 시작할 때 원래 값을 낸다 (docs/07-security.md 5절) */
export interface Commitment {
  seat: number;
  hash: string;
}
export interface Reveal {
  seat: number;
  secret: string;
}

/** 참가자 → 방장. `A`는 게임의 행동(기본 마이티) */
export type GuestMessage<A = Action> =
  | {
      t: "join";
      name: string;
      /**
       * 재접속 증명: SHA-256("mighty-token|토큰|받는 사람 연결 아이디"). 토큰 자체는 보내지 않는다.
       * 받는 사람마다 값이 달라서, 방에 있는 다른 사람이 엿들어 방장에게 다시 보내도 쓸 수 없다.
       */
      tokenProof: string | null;
      commit: string;
      /** 이 약속은 이미 시작을 들은 게임의 것이다. 새 자리를 주면 새 약속(`recommit`)을 기다려야 한다 */
      used?: boolean;
      /** 방장 서명에 넣을 임의의 값(identity.ts) */
      nonce?: string;
      /** 접은 게임(`rematch`의 `folded`)을 안다. 예전 화면은 싣지 않는다 */
      folds?: true;
      /** 자리를 잃은 뒤 방장이 부르면(`comeBack`) 다시 청한다. 예전 화면은 싣지 않는다 */
      returns?: true;
      /** 암호화방 원카드에서 파산하면 다시 섞기 전에 내 패를 연다. 예전 화면은 싣지 않는다 */
      bankruptBack?: true;
      /** 이 게임에서 내가 빠짐없이 가진 섞기 번호. 이어진 채 놓친 것만 청할 때 싣고, 없으면 모두 다시 받는다 */
      have?: number[];
    }
  /**
   * `nth`: 기록에 들어가면 내 몇 번째 행동인가(1부터, 화면의 `mine`으로 센다). 다시 이어진 뒤 같은 행동을 한 번 더 보내도
   * 방장이 한 번만 처리한다. `id`: 행동마다 새로 짓는 이름(다시 보내도 같다). `again`: 다시 보낸 것이다. 예전 판 참가자는
   * `id`·`again`을 싣지 않는다
   */
  | { t: "action"; action: A; nth?: number; id?: string; again?: boolean }
  | { t: "reveal"; secret: string }
  | { t: "chat"; text: string }
  /** 끝내기 투표의 표(`LobbyState.endVote`) */
  | { t: "vote"; end: boolean }
  /** 앞 게임 검증을 마쳤거나(한 판 더) 다음 게임에 새로 앉은 참가자가 새 게임 비밀 값의 약속(해시)을 낸다 */
  | { t: "recommit"; gameNo: number; commit: string }
  | AuditReport
  | IncidentReport
  | typeof ONE_CERTIFICATE
  /** 스스로 나간다. `tokenProof`는 `join`의 것과 같다. 예전 화면은 싣지 않는다 */
  | { t: "leave"; tokenProof?: string };

/** 방장 → 참가자. `V`·`E`·`A`는 게임의 화면·이벤트·행동(기본 마이티) */
export type HostMessage<V = PlayerView, E = GameEvent, A = Action> =
  | {
      t: "welcome";
      seat: number;
      token: string;
      /** 방장 서명: 공개 열쇠와 서명(identity.ts). 초대 링크의 지문과 맞아야 방장으로 믿는다 */
      proof?: { key: string; sig: string };
      /** 이 방에서 지금 몇 번째 게임인가(한 판 더). 첫 게임이면 없다 */
      gameNo?: number;
    }
  /**
   * 자리가 없거나 이미 시작했다. `proof`는 입장 요청에 답할 때 붙이는 방장 서명(`refusalStatement`). `again`은 이어져 있으면
   * 다음 게임에 부른다는 뜻이다(`comeBack`). 둘 다 예전 화면의 방장은 붙이지 않는다
   */
  | { t: "full"; proof?: { key: string; sig: string }; again?: true }
  /** 방장이 대기실에서 내보냈다. 같은 방에는 다시 들어올 수 없다. `proof`는 위와 같다 */
  | { t: "kicked"; proof?: { key: string; sig: string } }
  /** 자리를 잃은 채 이어져 있는 사람을 다음 게임에 부른다. 그 사람은 `join`부터 다시 보낸다 */
  | { t: "comeBack" }
  /** 방장이 방을 닫는다. 이 메시지 없이 연결이 끊기면 참가자는 잠시 다시 연결을 기다린다 */
  | { t: "closed" }
  | { t: "lobby"; lobby: LobbyState }
  /** 게임 시작: 방장 것까지 모든 약속(해시)을 먼저 알린다. 참가자는 이걸 받은 뒤 비밀 값을 방장에게만 보낸다 */
  | { t: "started"; commitments: Commitment[] }
  /**
   * `resync`: 다시 연결한 참가자에게 보내는 지금 화면(사건 없음).
   * `mine`: 기록에 든 그 사람의 행동 수(방장 시계가 넣은 시간패와 컴퓨터가 대신 둔 수는 빼고). 새로고침한 방장이 받지 못한
   * 행동을 참가자가 다시 보낸다. `stopped`: 방장이 부정을 찾아 판을 멈춘 알림(그때 끊겨 있었으면 처음 듣는다)
   */
  | {
      t: "snapshot";
      view: V;
      events: E[];
      resync?: boolean;
      mine?: number;
      stopped?: IncidentReport;
    }
  /**
   * `nth`·`id`: 거절한 행동의 것(실려 왔을 때만). `at`: 거절할 때의 기록 길이. `why`: 엔진이 아닌 까닭(없으면 엔진이
   * 거절했다). 참가자가 게임 끝에 이 거절이 맞는지 본다(net/rejection.ts). 예전 판 방장은 `at`·`why`를 싣지 않는다
   */
  | {
      t: "rejected";
      error: string;
      nth?: number;
      id?: string;
      at?: number;
      why?: RejectWhy;
    }
  /** 게임이 끝나면 모든 비밀 값과 행동 기록을 공개한다. 참가자가 시드와 진행을 직접 다시 계산해 확인한다 */
  | {
      t: "audit";
      reveals: Reveal[];
      log: KitLoggedAction<A>[];
      /** 실제로 시드에 쓴 약속(값을 내지 않아 빠진 자리를 뺀 것) */
      commitments?: Commitment[];
    }
  /** 채팅. 방장이 받은 말을 모두에게 다시 보낸다(이름은 방장이 붙인다) */
  | { t: "chat"; message: ChatMessage }
  /**
   * 멘탈 포커 판: 시드는 덱을 정하지 않으므로(덱은 모두가 함께 섞는다) 시작하자마자 공개한다.
   * 참가자는 이 값으로 판마다 진행을 다시 계산한다
   */
  | { t: "seed"; reveals: Reveal[]; commitments: Commitment[] }
  /** 다시 연결된 참가자에게 그동안 오간 멘탈 포커 메시지를 다시 보낸다 */
  | { t: "fpRelay"; items: { from: number; message: FairMessage }[] }
  /** 다시 연결된 참가자에게 걸음별 사건을 다시 보낸다(자리 주인을 되살린다) */
  | { t: "fpHistory"; items: { events: GameEvent[]; pub: FairPublicView }[] }
  /**
   * 한 판 더: 같은 방·같은 규칙으로 `gameNo`번째 게임을 시작한다. 앞 게임 판 끝 기록(`audit`)은 이미 보냈다.
   * 참가자는 그 검증을 마친 뒤 앞 게임 상태를 지우고 새 비밀 값의 약속을 낸다(`recommit`). `folded`: 앞 게임은 첫 판을
   * 나누다 접어 기록이 없다
   */
  | { t: "rematch"; gameNo: number; folded?: Folded }
  | AuditReport
  | IncidentReport;

function hasTag(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { t?: unknown }).t === "string"
  );
}

/** 받은 값이 메시지 모양인지만 본다. 내용 검증은 받는 쪽(방장 엔진)이 한다 */
export function isGuestMessage<A = Action>(
  value: unknown,
): value is GuestMessage<A> {
  return hasTag(value);
}

export function isHostMessage<V = PlayerView, E = GameEvent, A = Action>(
  value: unknown,
): value is HostMessage<V, E, A> {
  return hasTag(value);
}
