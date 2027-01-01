import type { Card } from "@game/mighty-engine";
import { obj, subj } from "@game/mighty-engine/josa";
import { type Clock, KEY_WAIT_MS, realClock } from "./clock";
import { hostChanged, UNDONE_DIFFERS } from "./key-release";
import { type PassNotes, samePass } from "./pass-check";
import {
  hash,
  isGroupHex,
  type KeyProof,
  type KeyStatement,
  proveKeys,
  readKeyProof,
  verifyKeys,
} from "./proof";
import {
  type DealBegun,
  encodedDeck,
  Party,
  type PartySnapshot,
  type PassKept,
  PublicLedger,
  type RevealReason,
  type StepPrint,
} from "./protocol";
import { loadRistretto255 } from "./ristretto";
import {
  answerShuffle,
  challengeBits,
  commitShuffle,
  nonceCommit,
  proofBind,
  type ShuffleAnswer,
  type ShuffleCommit,
  type ShuffleLabel,
  ShuffleMismatch,
  type ShuffleWork,
  shuffleNonce,
  verifyShuffle,
} from "./shuffle-proof";
import { GROUP_1024, GROUP_2048, modInverse, type SraGroup } from "./sra";
import type { SeededTestRandom } from "./test-random";

/*
 * 메시지로 하는 멘탈 포커. 기기마다 FairDevice 하나가 섞기 사슬에 끼고, 열쇠를 공개하고, 자기 카드를 연다.
 * 메시지는 모두 모두에게 보낸다(공개 정보). 보낸 기기가 정말 그 기기인지는 부르는 쪽이 확인해 넘긴다.
 * 어느 자리를 누구에게 줄지는 부르는 쪽이 공개 정보(엔진 화면)로 정해 `assign`으로 알린다.
 * 기기는 거기에 맞춰서만 남의 자리 열쇠를 내준다.
 */

/** 내 카드가 이만큼 안 열리면 섞기 증명을 그냥 만든다(scheduleShuffleProof). 남이 기다리는 시간(proofTimeoutMs)보다 짧아야 한다 */
export const PROOF_DEFER_MS = 10_000;

/** 잠그기 군. r255(타원곡선 ristretto255)가 기본이고, 곱셈군은 예전 방과 시험용이다 */
export type GroupName = "1024" | "2048" | "r255";
const GROUPS: Partial<Record<GroupName, SraGroup>> = {
  "1024": GROUP_1024,
  "2048": GROUP_2048,
};

/** 군을 쓸 수 있게 준비한다(r255는 libsodium을 불러온다). 기기를 만들기 전에 부른다 */
export async function prepareGroup(name: GroupName): Promise<SraGroup> {
  if (name === "r255") GROUPS.r255 ??= await loadRistretto255();
  return groupOf(name);
}

/** 준비한 군. 준비하지 않았으면 던진다 */
export function groupOf(name: GroupName): SraGroup {
  const g = GROUPS[name];
  if (!g)
    throw new Error(`잠그기 군 ${obj(name)} 준비하지 않았다(prepareGroup)`);
  return g;
}

type Stage = "shuffle" | "relock" | "convert" | "poolShuffle" | "poolRelock";

export type FairWire =
  | {
      t: "fp";
      k: "chain";
      deal: number;
      /** 같은 판의 몇 번째 사슬인가(다시 나누기마다 하나씩 는다) */
      round: number;
      stage: Stage;
      index: number;
      deck: string[];
      /**
       * 다시 잠그는 단계(relock·poolRelock)에서 V = g^u. 공개한 자리 열쇠를 증명할 때 쓴다(proof.ts).
       * 다시 나누기 바꾸기(convert)에서는 V = g^(1/p)(p는 그 단계 섞기 열쇠)
       */
      v?: string;
      /** 섞는 단계(shuffle·poolShuffle)에서 섞기 증명의 nonce 해시(shuffle-proof.ts) */
      nc?: string;
      /** 받아서 이어 한 앞사람 결과의 지문(`chainPrint`). 맨 처음 차례와 예전 화면에는 없다 */
      in?: string;
    }
  | {
      t: "fp";
      k: "keys";
      deal: number;
      from: number;
      /**
       * 누구의 열쇠인가(없으면 보낸 기기). 하트에서 넘겨받은 카드를 낼 때 넘겨준 사람 열쇠를 대신 공개한다.
       * 틀린 열쇠면 카드가 열리지 않아 드러난다
       */
      of?: number;
      reason: RevealReason;
      keys: [number, string][];
      /** 열쇠 증명: 이 열쇠들이 다시 잠글 때 쓴 것이다. 사슬(처음 나누기·다시 나누기)마다 하나 */
      proofs?: { round: number; proof: KeyProof }[];
      /** 남의 열쇠를 대신 낼 때: 옮겨 실은 증명을 확인하며 쓴 덱과 V의 지문(`relockPrint`). 예전 화면에는 없다 */
      in?: string;
    }
  /** 하트 카드 넘기기: 넘기는 카드의 내 열쇠를 받는 기기에게만 직접 보낸다(방장을 거치지 않는다) */
  | {
      t: "fp";
      k: "handover";
      deal: number;
      from: number;
      to: number;
      keys: [number, string][];
      /** 자리마다 열쇠 증명. 받은 기기가 그 카드를 낼 때 넘겨준 사람 열쇠와 함께 그대로 공개한다 */
      proofs?: [number, KeyProof][];
    }
  /**
   * 섞기 증명(shuffle-proof.ts). 섞은 덱을 넘긴 뒤 따로 보낸다: 약속(중간 덱들) → 모두의 약속이 모이면
   * nonce 공개 → 모두의 nonce로 정한 도전값에 응답. 판 진행은 이것을 기다리지 않는다
   */
  | {
      t: "fp";
      k: "sproof";
      deal: number;
      from: number;
      round: number;
      stage: "shuffle" | "poolShuffle";
      commit?: ShuffleCommit;
      nonce?: string;
      answers?: ShuffleAnswer[];
      /** 응답과 함께: 도전값을 정할 때 쓴 모두의 `nc`의 지문. 예전 화면에는 없다 */
      ncs?: string;
    }
  /** 6·7마 바꾸기(convert) 증명: 판 끝에 공개한 자리 열쇠로 그 단계를 정직하게 했는지 */
  | {
      t: "fp";
      k: "cproof";
      deal: number;
      from: number;
      proof: KeyProof;
    };

/** 섞는 단계 하나(`${round}:${stage}`)의 섞기 증명 진행 */
interface ShuffleState {
  round: number;
  stage: "shuffle" | "poolShuffle";
  /** 기기 → nonce 해시(사슬 메시지에 걸었다) */
  nc: Map<number, string>;
  commits: Map<number, ShuffleCommit>;
  nonces: Map<number, string>;
  answers: Map<number, ShuffleAnswer[]>;
  /** 기기 → 그 응답이 쓴 모두의 `nc`의 지문 */
  ncs: Map<number, string>;
  bits: number[] | null;
  /** 기기 → 확인 결과 */
  checked: Map<number, Promise<boolean>>;
  work: ShuffleWork | null;
  /** 내 증명을 만들 때가 됐는데 모두의 섞은 덱을 아직 받지 못했다. 다 받으면 만든다 */
  due: boolean;
  proving: boolean;
  /** 이 탭에서 섞었다. 새로고침한 뒤 돌려받은 섞기면 false. 받은 덱은 바꾸지 않으므로 참이면 섞을 때의 덱 그대로다 */
  mixedHere: boolean;
  /** 다른 기기들의 약속을 탭에 남겼거나, 남긴 것과 같은 것을 확인했다(`keepPledged`) */
  pledged: boolean;
  sentNonce: boolean;
  sentAnswer: boolean;
  /** 도전값이 정해진 뒤 응답 기다리기가 끝났다 */
  timedOut: boolean;
}

export interface DeviceEvents {
  /** 내 자리 카드를 열었다 */
  cards: (deal: number, cards: ReadonlyMap<number, Card>) => void;
  /** 새 자리들이 생겼다(처음 나누기·다시 나누기). 첫 자리 번호와 수 */
  slots: (deal: number, base: number, count: number) => void;
  /**
   * `from`이 직접 보낸 섞은 덱, 모두에게 낸 열쇠, 바꾸기 증명을 받아 쓴다. 방장이 전해 준 것과 내게만 넘긴 열쇠는 알리지
   * 않는다. 덱은 차례마다, 증명은 기기마다 하나이고 열쇠는 자리마다 알린다. 아는 칸만 정해진 표기로 옮기며, 열쇠에 딸린
   * 증명은 싣지 않는다
   */
  used: (from: number, message: UsedWire) => void;
  /** 누가 열쇠를 공개했다 */
  keys: (deal: number, from: number, slots: number[]) => void;
  /**
   * 이상한 일(내 카드가 안 열린다, 같은 자리에 다른 열쇠 등). `pending`이면 부정은 확실하지만
   * 누군지 확인하는 중이라 확정 알림이 뒤따른다
   */
  problem: (
    deal: number,
    reason: string,
    device: number | null,
    pending?: boolean,
  ) => void;
  /** 새 열쇠를 만들었다(새로고침에 대비해 남겨 둘 때) */
  persist: () => void;
  /**
   * 시간 재기(연결 진단). `begin`은 새 판을 시작한 때(ms 0), 그 밖은 이 기기가 한 무거운 계산에
   * 걸린 시간: `compute`(섞기·다시 잠그기 단계), `proof`(섞기 증명 약속), `answer`(섞기 증명 응답)
   */
  timing: (
    deal: number,
    what: "begin" | "compute" | "proof" | "answer",
    ms: number,
    stage?: string,
  ) => void;
}

interface DealCtx {
  id: number;
  devices: number[];
  party: Party;
  ledger: PublicLedger;
  /** 자리 → 받는 기기 */
  owners: Map<number, number>;
  /** 사슬 결과: `${round}:${stage}:${index}` → 덱 */
  chains: Map<string, bigint[]>;
  /** 그 차례의 사람이 이어 했다고 한 앞 차례(`chains`의 열쇠)와 그 지문 */
  inputs: Map<string, { before: string; round: number; print: string }>;
  /** 섞은 덱이 사람마다 다르다. 누가 다르게 보냈는지 가릴 수 없어, 이 판의 섞기로는 아무도 짚지 않는다 */
  split: boolean;
  /** 진행 중인 사슬 */
  round: number;
  pool: number[] | null;
  /** 처음 나눌 때 내가 받은 자리. 카드를 넘겨도 남는다 */
  dealtToMe: Set<number>;
  /** 내가 이미 공개한 자리 */
  published: Set<number>;
  /** 내가 연 카드 */
  mine: Map<number, Card>;
  initial: Card[];
  done: Set<string>;
  /**
   * 넘겨받은 카드: 자리 → 넘겨준 기기와 그 열쇠, 그 열쇠 증명. `proven`은 증명을 확인해 맞았다는, `refused`는 틀려 버렸다는
   * 표시다
   */
  handed: Map<
    number,
    {
      of: number;
      key: bigint;
      proof?: KeyProof;
      proven?: true;
      refused?: true;
    }
  >;
  /** 다시 잠그는 단계의 V(`${round}:${index}` → V) */
  commitments: Map<string, bigint>;
  /** 남이 공개한 열쇠의 증명(`${slot}:${기기}` → 그 열쇠를 낸 메시지). 카드가 안 열릴 때 누가 틀렸는지 본다 */
  proofs: Map<string, ProofRecord>;
  /** 본인에게 직접 받지 못하고 방장이 전해 준 열쇠(`${slot}:${기기}`) */
  told: Set<string>;
  /** 본인이 아니라 카드를 넘겨받을 수 있는 사람이 직접 대신 낸 열쇠(`${slot}:${기기}`) */
  standIns: Set<string>;
  /** 남이 대신 냈지만 아직 맞는지 모르는 열쇠. 자리마다 앞에 둔 것과 다른 데서 들은 것(`other`) 둘까지 맡는다. 카드가 열리면 장부에 올린다 */
  held: Map<number, HeldKey>;
  /** 본인에게 직접 받지 못하고 방장이 전해 준 사슬 결과(`chains`의 열쇠) */
  toldChains: Set<string>;
  /** 본인에게 직접 받지 못하고 방장이 전해 준 섞기·바꾸기 증명(`proofId`) */
  toldProofs: Set<string>;
  /** 이미 탓한 자리(같은 자리를 두 번 알리지 않는다) */
  blamed: Set<number>;
  /** 섞는 단계마다 섞기 증명 진행 */
  shuffles: Map<string, ShuffleState>;
  /** 내 카드가 열리기를 기다리는 내 섞기 증명(scheduleShuffleProof) */
  deferredProofs: Set<ShuffleState>;
  /** 기기 → 바꾸기(convert) 증명 */
  cproofs: Map<number, KeyProof>;
  /** 판 끝 공개를 했는데 섞기 사슬이 아직이다(새로고침 뒤 다시 처리할 때). 끝나면 공개한다 */
  auditPending: boolean;
  /** 계산해 보낸 사슬 차례 */
  sent: Set<string>;
  /** 내가 계산한 차례(`chains`의 열쇠)마다 그때 받은 덱과 넘긴 것의 지문 */
  steps: Map<string, StepPrint>;
  /** 판을 시작할 때 들은 것. 새로고침한 뒤에도 처음 들은 것이다. 그것을 적지 않던 화면이 남긴 판이면 null */
  begun: DealBegun | null;
  /** 자리마다 방장이 처음 말한 주인. 방장 기기는 스스로 정하니 적지 않는다 */
  dealt: Map<number, number>;
  /** 섞는 단계(`${round}:${stage}`)마다 다른 기기들이 낸 섞기 증명 약속의 지문. 그것을 적지 않던 화면이 남긴 판이면 null */
  pledged: Map<string, string> | null;
  /** 새로고침한 뒤 들은 것이 `begun`이나 `dealt`, `steps`, `pledged`와 달라 멈췄다. 이 판의 것은 아무것도 내지 않는다 */
  undone: boolean;
  /** 마지막으로 보낸 내 사슬 결과. 다른 판의 덱을 보낸 뒤 비운다 */
  lastChain: ChainWire | null;
  /** 이 판의 것을 처음 들었을 때의 방장 연결. 새로고침한 뒤에도 그대로다 */
  link: string | null;
  /** 방장이 낸 덱(`chains`의 열쇠)과 여는 값(「자리:기기」)을 들었을 때의 방장 연결 */
  heardOn: Map<string, string | null>;
  /** 새로고침하고 돌아와 새로 계산한 내 차례(방장만 적는다). 참가자는 그 앞에 낸 덱을 이어 했을 수 있다 */
  remade: Set<string>;
  /** 판 도중에 내 열쇠를 모두에게 공개한 자리(나눠 줄 때와 판 끝에 공개한 것은 다시 만들어 보내므로 뺀다) */
  revealed: Set<number>;
  /** 넘기려고 고른 자리들과 건넨 자리들(하트). 고른 것을 적지 않던 화면에서 이어받았으면 `picked`가 null */
  picked: number[][] | null;
  given: number[] | null;
  /** 건넨 기기. 건네지 않았거나 적지 않던 화면에서 이어받았으면 null */
  givenTo: number | null;
  /** 이어받은 판이면 위 세 칸을 얼마나 믿을 수 있나 */
  passKept: PassKept | null;
}

/** 섞기 사슬에서 한 기기가 계산해 보낸 결과 */
export type ChainWire = Extract<FairWire, { k: "chain" }>;
/** 카드를 다시 여는 데 드는 메시지 */
export type UsedWire = Extract<FairWire, { k: "chain" | "keys" | "cproof" }>;

/** 공개된 열쇠 몇 개와 그 증명. `sender`는 메시지를 보낸 기기(넘겨받은 열쇠를 대신 공개하면 `device`와 다르다) */
interface ProofRecord {
  device: number;
  sender: number;
  round: number;
  keys: [number, bigint][];
  proof: KeyProof;
  /** 방장이 전해 준 것이다 */
  told: boolean;
  /** 대신 낸 사람이 증명을 확인하며 쓴 덱과 V의 지문 */
  print?: string;
  /** 확인한 결과(한 번만 계산한다) */
  checked?: Promise<boolean>;
}

/** 남이 대신 낸 `of`의 열쇠. `source`는 누구에게 들었나 */
interface HeldKey {
  of: number;
  key: bigint;
  source: number;
  rec: ProofRecord | undefined;
  /** 이 값으로 열리지 않아 누가 틀렸는지 보고 있다 */
  tried?: true;
  /** 다른 데서 들은 다른 값. 이것으로 카드가 열리면 이것을 쓴다 */
  other?: HeldKey;
}

/** 열쇠를 누구에게 들었나. 클수록 믿는다: 방장이 전해 줌 < 넘겨받을 수 있는 사람이 직접 대신 냄 < 본인이 직접 냄 */
const TOLD = 0;
const STAND_IN = 1;
const OWN = 2;

/** 그 판의 그 자리 카드를 넘기는 기기와 받는 기기. 넘기지 않으면 null */
export type PassRoute = (
  deal: number,
  slot: number,
) => { from: number; to: number } | null;

export interface FairDeviceOptions {
  id: number;
  group: GroupName;
  send: (message: FairWire) => void;
  /** 한 기기에게만 보낸다(하트 카드 넘기기 열쇠) */
  sendTo?: (message: FairWire, device: number) => void;
  /**
   * 이 판에서 그 자리의 카드를 누가 누구에게 넘길 수 있는가(하트). 넣지 않으면 카드를 넘기지 않는 게임이라, 남의 여는 값을 대신
   * 낸 것과 카드를 넘긴다는 메시지를 받지 않는다
   */
  passedTo?: PassRoute;
  /** 새로고침 전에 남겨 둔 열쇠(`snapshotAll`) */
  restore?: Record<number, PartySnapshot>;
  /** 새로고침 전에 탭에 다 남기지 못한 마지막 판. 그 판까지는 `restore`보다 뒤에 들은 것이 있을 수 있다. 없으면 0 */
  lostUpTo?: number | undefined;
  /** 새로고침 전에 열쇠를 더 내지 않기로 했다(`seal`) */
  sealed?: boolean;
  /** 마지막으로 확인한 방장 연결(참가자). 바뀌면 방장이 새로고침한 것이다 */
  hostLink?: (() => string | null) | undefined;
  /** 섞기 증명 도전값이 정해진 뒤 응답을 기다리는 시간. 지나면 그만 기다린다 */
  proofTimeoutMs?: number;
  /** 제한 시간을 재는 시계. 시험은 ManualClock을 넣는다 */
  clock?: Clock;
  /** 시험 전용: 섞기 순서·열쇠를 씨앗으로 정한다(`test-random.ts`). 제품은 넘기지 않는다(Web Crypto) */
  testRandom?: SeededTestRandom;
}

/** 섞기가 끝나지 않은 판(게임 끝 결과를 정할 때 본다) */
export interface OpenShuffle {
  /** 섞은 덱이 없는 기기 */
  device: number;
  /** 다시 섞던 중에 그만둬 끝나지 않은 것이 정상일 수 있다(원카드) */
  atQuit: boolean;
}

/** 바꾸기 증명(`cproof`)이 증명하는 단계 */
const CONVERT_PROOF_STAGE = { round: 1, stage: "convert" } as const;

/** 판이 시작되기 전에 먼저 온 메시지 */
interface EarlyWire {
  message: Exclude<FairWire, { k: "keys" }>;
  from: number;
  told: boolean;
  /** 본인 연결로 지금 받았으면 글자 수. 방장이 다시 보냈거나 저장해 둔 것이면 null */
  chars: number | null;
  /** 받았을 때의 방장 연결 */
  link: string | null;
}

/**
 * 한 사람에게서 직접 받아 맡아 두는 판의 수. 섞기는 모두가 함께 해 지금 판과 다음 판뿐이지만, 섞기 증명은 10초까지
 * (`PROOF_DEFER_MS`) 미뤄 보내니 그사이 여러 번 다시 섞으면 앞 판 것과 겹친다
 */
export const EARLY_DEALS = 8;
/** 그 판마다 맡는 메시지의 수. 가장 많은 일곱 명 마이티에서 한 사람이 12개를 보낸다 */
export const EARLY_PER_DEAL = 32;
/** 그 판마다 맡는 글자 수 */
export const EARLY_CHARS_PER_DEAL = 300_000;

/** 그 판마다 맡는 여는 값 메시지의 수. 사람 둘이 컴퓨터 다섯과 하는 마이티에서 한 사람이 53개를 보낸다 */
export const EARLY_KEYS_PER_DEAL = 512;

/** 받는 섞은 덱의 가장 큰 장수. 가장 큰 덱(원카드 54장)보다 넉넉하다 */
export const MAX_DECK = 128;

/** 자리나 판이 생기기 전에 먼저 온 여는 값 */
interface EarlyKeys {
  message: Extract<FairWire, { k: "keys" }>;
  /** `message`를 적은 글. 똑같은 메시지인지 견준다(판과 보낸 사람도 들어 있다) */
  text: string;
  from: number;
  told: boolean;
  /** 아래 둘은 `EarlyWire`와 같다 */
  chars: number | null;
  link: string | null;
}

/**
 * 직접 받은 것을 하나 더 맡으려 할 때, 그대로 둘 목록. 더 맡을 수 없으면 null. 보낸 사람마다 센다. 새로고침한 기기는 지금이
 * 몇째 판인지 아직 모르니, 내가 시작한 판이 아니라 그 사람이 보낸 판끼리 견준다
 */
function roomForOne<
  T extends { message: { deal: number }; from: number; chars: number | null },
>(
  list: T[],
  { deal, from, chars }: { deal: number; from: number; chars: number },
  perDeal: number,
): T[] | null {
  if (!Number.isInteger(deal)) return null;
  const same = list.filter((e) => e.chars !== null && e.from === from);
  // 한 판이 넘치면 새로 온 것을 받지 않는다. 먼저 맡은 것은 밀어내지 않는다.
  const sameDeal = same.filter((e) => e.message.deal === deal);
  const total = sameDeal.reduce((sum, e) => sum + (e.chars ?? 0), chars);
  if (sameDeal.length >= perDeal || total > EARLY_CHARS_PER_DEAL) return null;
  // 판의 수가 넘치면 가장 앞 판을 버린다. 뒤의 판이 지금 하는 판에 가깝다.
  const deals = new Set(same.map((e) => e.message.deal)).add(deal);
  if (deals.size <= EARLY_DEALS) return list;
  const oldest = Math.min(...deals);
  if (oldest === deal) return null;
  return list.filter(
    (e) => e.chars === null || e.from !== from || e.message.deal !== oldest,
  );
}

const LONG_DECK = "섞은 덱의 카드가 너무 많아요.";

const fitsDeck = (deck: unknown): boolean =>
  Array.isArray(deck) && deck.length <= MAX_DECK;

/** 다시 잠그는 단계에서 푸는 섞기 열쇠(그 단계의 V를 낸다) */
const RELOCK_PASSES: Partial<Record<Stage, readonly string[]>> = {
  relock: ["shuffle"],
  poolRelock: ["pool", "poolShuffle"],
};

export class FairDevice {
  readonly id: number;
  readonly g: SraGroup;
  private readonly send: (message: FairWire) => void;
  private readonly sendTo: ((message: FairWire, device: number) => void) | null;
  private readonly passedTo: PassRoute;
  /** 카드를 넘기는 게임이다(하트) */
  private readonly passes: boolean;
  private readonly proofTimeoutMs: number;
  private readonly clock: Clock;
  private readonly testRandom: SeededTestRandom | null;
  private readonly deals = new Map<number, DealCtx>();
  private work: Promise<void> = Promise.resolve();
  private readonly listeners: {
    [K in keyof DeviceEvents]: Set<DeviceEvents[K]>;
  } = {
    cards: new Set(),
    slots: new Set(),
    used: new Set(),
    keys: new Set(),
    problem: new Set(),
    persist: new Set(),
    timing: new Set(),
  };
  /** 새로고침 전에 남겨 둔 열쇠(판 번호 → 열쇠) */
  private readonly restored: Map<number, PartySnapshot>;

  constructor(options: FairDeviceOptions) {
    this.id = options.id;
    this.g = groupOf(options.group);
    this.isSealed = options.sealed ?? false;
    const { send, sendTo } = options;
    this.send = (m) => {
      if (this.maySend(m)) send(m);
    };
    this.sendTo = sendTo
      ? (m, device) => {
          if (this.maySend(m)) sendTo(m, device);
        }
      : null;
    this.passedTo = options.passedTo ?? (() => null);
    this.passes = options.passedTo !== undefined;
    this.proofTimeoutMs = options.proofTimeoutMs ?? 30_000;
    this.clock = options.clock ?? realClock;
    this.testRandom = options.testRandom ?? null;
    this.hostLink = options.hostLink ?? (() => null);
    this.returned = options.id === 0 && options.restore !== undefined;
    this.lostUpTo = options.lostUpTo ?? 0;
    // 다 남기지 못했을 수 있는 판인데 내 덱을 낸 적이 없다고 남아 있으면, 남기지 못한 판과 같이 새 열쇠로 다시 시작한다.
    this.restored = new Map(
      Object.entries(options.restore ?? {})
        .map(([deal, snap]) => [Number(deal), snap] as const)
        .filter(
          ([deal, { sent }]) => deal > this.lostUpTo || sent?.length !== 0,
        ),
    );
  }

  private readonly lostUpTo: number;

  /** 이 판에서 방장에게 들은 것 가운데 잊은 것이 있을 수 있다. 그러면 방장의 말로 새 열쇠를 내지 않는다 */
  mayHaveForgotten(deal: number): boolean {
    return deal <= this.lostUpTo && this.restored.has(deal);
  }

  /**
   * 새로고침하기 전에 잃은 것이 있을 수 있는 마지막 판. 이어받은 판과 이 탭에서 처음 섞은 판 앞까지다. 뒤 판이 앞 판의 다시
   * 섞기보다 먼저 시작하기도 해, 이어받은 판 사이가 비어 있을 수 있다. 이 탭에서 새로 섞은 판이 없으면 아직 모른다(null)
   */
  get lastLostDeal(): number | null {
    const fresh = [...this.deals.values()].filter(
      ({ id, steps }) => steps.size > 0 && !this.restored.has(id),
    );
    if (fresh.length === 0) return null;
    return Math.max(
      ...this.restored.keys(),
      Math.min(...fresh.map(({ id }) => id)) - 1,
    );
  }

  /** 새로고침할 때 하고 있던 판인데 탭에 남기지 못했을 수 있다. 이 탭에서 새 판을 섞고 나면 그 뒤의 판은 아니다 */
  private mayHaveBegun(deal: number): boolean {
    return (
      deal <=
      Math.min(this.lostUpTo, this.lastLostDeal ?? Number.POSITIVE_INFINITY)
    );
  }

  /** 이 판의 것을 처음 듣는 지금의 방장 연결 */
  private linkOf(deal: number): string | null {
    const early = [...this.early, ...this.earlyKeys].find(
      (e) => e.message.deal === deal,
    );
    return early?.link ?? this.hostLink();
  }

  private readonly hostLink: () => string | null;
  /** 이 게임을 하다가 새로고침하고 돌아온 방장이다 */
  private readonly returned: boolean;
  /** 돌아와 새로 계산한 내 덱을 이어 한 참가자. 그 뒤로는 앞 진행의 것을 보내지 않는다 */
  private readonly caughtUp = new Set<number>();

  /**
   * 방장이 새로고침하며 이 판을 새로 섞어, 그 앞에 오간 것과 이어지지 않는다. 누구 탓도 아닐 수 있어 이름 없이 멈추고, 참가자는
   * 열쇠를 더 내지 않는다
   */
  private stopUndone(ctx: DealCtx): void {
    if (!ctx.undone) this.sayUndone(ctx.id);
  }

  private sayUndone(deal: number): void {
    if (this.id !== 0) this.seal();
    this.emit("problem", deal, UNDONE_DIFFERS, null);
  }

  private isSealed: boolean;

  /** 이제부터 내 열쇠를 아무에게도 내지 않는다. 섞은 덱과 증명은 계속 주고받는다 */
  seal(): void {
    this.isSealed = true;
  }

  get sealed(): boolean {
    return this.isSealed;
  }

  private maySend({ k, deal }: FairWire): boolean {
    if (this.deals.get(deal)?.undone) return false;
    return !this.isSealed || (k !== "keys" && k !== "handover");
  }

  /** 내가 섞은 덱을 모두 안다(이 게임에서 새로고침한 적이 없다) */
  private ownDecksKnown = false;

  /** 받은 덱의 지문을 싣는 화면을 쓰는 다른 기기(지문을 한 번이라도 직접 받았다) */
  private readonly printing = new Set<number>();

  /** 이 게임에서 새로고침한 적이 없다고 알려 준다. 방장이 돌려준 「내가 섞은 덱」 가운데 내가 모르는 것은 쓰지 않는다 */
  neverReloaded(): void {
    this.ownDecksKnown = true;
  }

  /** 이 게임에서 새로고침하고 돌아왔을 수 있다. 탭에 이 판이 남아 있지 않아도 전에 한 것이 있을 수 있다 */
  private get mayBeBack(): boolean {
    return this.id === 0 ? this.returned : !this.ownDecksKnown;
  }

  /** 모든 판의 내 열쇠(새로고침에 대비해 남긴다). 이어받고 아직 다시 시작하지 않은 판은 이어받은 그대로 */
  snapshotAll(): Record<number, PartySnapshot> {
    const out: Record<number, PartySnapshot> = Object.fromEntries(
      this.restored,
    );
    for (const [deal, ctx] of this.deals)
      out[deal] = {
        ...ctx.party.snapshot(),
        handed: [...ctx.handed].map(([slot, h]) =>
          h.proof
            ? [slot, h.of, h.key.toString(16), h.proof]
            : [slot, h.of, h.key.toString(16)],
        ),
        sent: [...ctx.sent],
        steps: [...ctx.steps],
        ...(ctx.begun ? { begun: ctx.begun } : {}),
        ...(ctx.link !== null ? { link: ctx.link } : {}),
        ...(this.id !== 0 ? { dealt: [...ctx.dealt] } : {}),
        ...(ctx.pledged ? { pledged: [...ctx.pledged] } : {}),
        ...(ctx.lastChain ? { chain: ctx.lastChain } : {}),
        ...(ctx.remade.size > 0 ? { remade: [...ctx.remade] } : {}),
        ...(ctx.revealed.size > 0 ? { revealed: [...ctx.revealed] } : {}),
        ...this.keptPass(ctx),
      };
    return out;
  }

  /** 하트에서 고른 자리와 건넨 자리. 고른 것이 없어도 적는다(칸이 없으면 이것을 적지 않던 화면이 남긴 것이다) */
  private keptPass(
    ctx: DealCtx,
  ): Pick<
    PartySnapshot,
    "picked" | "given" | "givenTo" | "passKept" | "handedOn"
  > {
    const { picked, given, givenTo, passKept } = ctx;
    const handedOn = [...ctx.handed].flatMap(([slot, { of }]) => {
      const link = of === 0 ? ctx.heardOn.get(`${slot}:0`) : null;
      return link ? [[slot, link] as [number, string]] : [];
    });
    return {
      ...(passKept ? { passKept } : {}),
      ...(handedOn.length > 0 ? { handedOn } : {}),
      ...(this.passes && picked ? { picked: picked.map((p) => [...p]) } : {}),
      ...(given ? { given: [...given] } : {}),
      ...(givenTo !== null ? { givenTo } : {}),
    };
  }

  on<K extends keyof DeviceEvents>(
    event: K,
    listener: DeviceEvents[K],
  ): () => void {
    const set = this.listeners[event] as Set<DeviceEvents[K]>;
    set.add(listener);
    return () => set.delete(listener);
  }

  private emit<K extends keyof DeviceEvents>(
    event: K,
    ...args: Parameters<DeviceEvents[K]>
  ): void {
    // 멈춘 판에서는 멈췄다는 것만 알린다.
    if (
      event === "problem" &&
      args[1] !== UNDONE_DIFFERS &&
      this.deals.get(args[0] as number)?.undone
    )
      return;
    for (const l of this.listeners[event] as Set<
      (...a: Parameters<DeviceEvents[K]>) => void
    >)
      l(...args);
  }

  /** 순서대로 처리한다(계산이 비동기라 메시지가 겹쳐 와도 섞이지 않게) */
  private queue(task: () => Promise<void> | void): Promise<void> {
    this.queued++;
    this.work = this.work
      .then(task)
      .catch((e) => {
        this.emit(
          "problem",
          -1,
          e instanceof Error ? e.message : String(e),
          null,
        );
      })
      .finally(() => {
        this.queued--;
        // 섞기 증명 상태는 작업 줄 안에서 바뀐다. 끝나기를 기다리는 범인 찾기를 깨운다.
        this.wakeProofWaiters();
      });
    return this.work;
  }

  /** 작업 줄에 남은 일의 수 */
  private queued = 0;

  /** 지금 할 일(작업 줄·섞기 증명 계산)이 남았나(시험용) */
  busy(): boolean {
    return this.queued > 0 || this.background.size > 0;
  }

  /** 작업 줄 밖에서 도는 계산(섞기 증명). idle이 함께 기다린다 */
  private readonly background = new Set<Promise<unknown>>();
  private track(p: Promise<unknown>): void {
    this.background.add(p);
    const forget = () => this.background.delete(p);
    p.then(forget, forget);
  }

  /** 작업 줄(받은 메시지 처리)이 빌 때까지 기다린다. 섞기 증명 계산은 기다리지 않는다 */
  async settled(): Promise<void> {
    for (;;) {
      const work = this.work;
      await work;
      if (work === this.work) return;
    }
  }

  /** 작업 줄과 섞기 증명 계산이 모두 끝날 때까지 기다린다(시험용) */
  async idle(): Promise<void> {
    for (;;) {
      const work = this.work;
      const background = [...this.background];
      await Promise.all([work, ...background.map((p) => p.catch(() => {}))]);
      if (work === this.work && this.background.size === 0) return;
    }
  }

  ledger(deal: number): PublicLedger | null {
    return this.deals.get(deal)?.ledger ?? null;
  }

  devicesOf(deal: number): readonly number[] {
    return this.deals.get(deal)?.devices ?? [];
  }

  /** 내가 연 카드(자리 → 카드) */
  myCards(deal: number): ReadonlyMap<number, Card> {
    return this.deals.get(deal)?.mine ?? new Map();
  }

  ownerOf(deal: number, slot: number): number | undefined {
    return this.deals.get(deal)?.owners.get(slot);
  }

  /** 새 판을 나눈다. `devices` 순서로 섞고, `cards`는 그 규칙의 덱 */
  start(
    deal: number,
    devices: readonly number[],
    cards: readonly Card[],
  ): void {
    if (this.deals.has(deal)) return;
    const random = this.testRandom?.child(`device${this.id}/deal${deal}`);
    const saved = this.restored.get(deal);
    // 계산해 보낸 차례가 없으면 아직 아무도 내 덱을 못 봤으니, 지금 들은 것으로 시작한다.
    const started = saved !== undefined && saved.sent?.length !== 0;
    const heard: DealBegun = { devices: [...devices], cards: [...cards] };
    const begun = started ? (saved.begun ?? null) : heard;
    const ctx: DealCtx = {
      id: deal,
      devices: [...devices],
      party: saved
        ? Party.restore(
            this.g,
            begun
              ? sentKeysOnly(
                  saved,
                  begun.devices.indexOf(this.id),
                  begun.cards.length,
                )
              : saved,
            random,
          )
        : new Party(this.id, this.g, random),
      ledger: new PublicLedger(this.g),
      owners: new Map(),
      chains: new Map(),
      inputs: new Map(),
      split: false,
      round: 0,
      pool: null,
      dealtToMe: new Set(),
      published: new Set(),
      mine: new Map(),
      initial: [...cards],
      done: new Set(),
      handed: new Map(),
      commitments: new Map(),
      proofs: new Map(),
      told: new Set(),
      standIns: new Set(),
      held: new Map(),
      toldChains: new Set(),
      toldProofs: new Set(),
      blamed: new Set(),
      shuffles: new Map(),
      deferredProofs: new Set(),
      cproofs: new Map(),
      auditPending: false,
      sent: new Set(saved?.sent),
      steps: new Map(saved?.steps),
      begun,
      dealt: new Map(started ? saved.dealt : []),
      pledged:
        started && !saved.pledged
          ? null
          : new Map(started ? saved.pledged : []),
      undone: false,
      lastChain: this.restored.get(deal)?.chain ?? null,
      link:
        saved || this.mayHaveBegun(deal)
          ? (saved?.link ?? null)
          : this.linkOf(deal),
      heardOn: new Map(),
      remade: new Set(this.restored.get(deal)?.remade),
      revealed: new Set(this.restored.get(deal)?.revealed),
      picked: this.restored.has(deal)
        ? (this.restored.get(deal)?.picked ?? null)
        : [],
      given: this.restored.get(deal)?.given ?? null,
      givenTo: this.restored.get(deal)?.givenTo ?? null,
      passKept: this.restored.get(deal)?.passKept ?? null,
    };
    // 새로고침 전에 넘겨받은 열쇠를 되살린다(장부에 자리가 생기면 들어간다).
    for (const [slot, of, hex, proof] of this.restored.get(deal)?.handed ??
      []) {
      const key = BigInt(`0x${hex}`);
      ctx.handed.set(slot, { of, key, ...(proof ? { proof } : {}) });
      this.pendingKeys.push({ deal, slot, from: of, key });
    }
    for (const [slot, link] of this.restored.get(deal)?.handedOn ?? [])
      ctx.heardOn.set(`${slot}:0`, link);
    this.deals.set(deal, ctx);
    // 참가자는 어느 방장 연결에서 시작한 판인지 바로 남긴다.
    if (!saved && this.id !== 0) this.emit("persist");
    // 주인을 적지 않은 저장본이면 견줄 것이 없다.
    const undealt = started && this.id !== 0 && !saved.dealt;
    if (!sameHeard(begun, heard) || undealt) this.stopBegun(ctx);
    this.emit("timing", deal, "begin", 0);
    // 새로고침 전에 연 카드는 그대로 쓴다. 넘긴 카드(하트)는 이제 남의 자리라 다시 열 수 없지만 화면에는 남는다.
    for (const [slot, card] of ctx.party.hand) ctx.mine.set(slot, card);
    if (ctx.mine.size > 0)
      void this.queue(() => this.emit("cards", deal, ctx.mine));
    // 시작 명령보다 먼저 온 사슬 결과·열쇠를 먼저 넣는다. 새로고침 뒤라면 내가 전에 보낸 결과도
    // 여기 들어 있어서, 내 차례를 다시 계산하지 않는다(다시 섞으면 남들이 쓴 덱과 달라진다).
    this.replayEarly(deal);
    void this.queue(() => this.advance(ctx));
  }

  /** 6·7마 다시 나누기: `pool` 자리들을 새 자리로 섞는다 */
  reshuffle(deal: number, pool: readonly number[]): void {
    const ctx = this.deals.get(deal);
    if (!ctx || ctx.pool) return;
    ctx.pool = [...pool];
    ctx.round = 1;
    if (ctx.begun) {
      const mixed = [...ctx.sent].some((step) => step.startsWith("1:"));
      if (!mixed) ctx.begun = { ...ctx.begun, pool: [...pool] };
      else if (ctx.begun.pool?.join() !== pool.join()) this.stopBegun(ctx);
    }
    this.replayEarly(deal);
    void this.queue(() => this.advance(ctx));
  }

  /** 자리들을 그 기기에게 준다. 내 것이 아니면 내 열쇠를 공개하고, 내 것이면 다 모이는 대로 연다 */
  assign(deal: number, owners: ReadonlyMap<number, number>): void {
    const ctx = this.deals.get(deal);
    if (!ctx) return;
    if (this.id !== 0 && !this.keepDealt(ctx, owners)) return;
    for (const [slot, first] of owners) {
      if (first === this.id) ctx.dealtToMe.add(slot);
      // 새로고침하기 전에 넘겨받은 자리(하트)는 처음 나눈 사람이 아니라 내 것이다. 되돌리면 그 카드를 다시 열지 않는다.
      const device = ctx.handed.has(slot) ? this.id : first;
      const before = ctx.owners.get(slot);
      if (before !== undefined && before !== device) {
        this.emit(
          "problem",
          deal,
          `자리 ${obj(String(slot))} 두 사람에게 주려 했어요.`,
          null,
        );
        continue;
      }
      ctx.owners.set(slot, device);
      if (device === this.id) ctx.party.mySlots.add(slot);
    }
    void this.queue(() => this.publishGrants(ctx));
  }

  /**
   * 방장이 말한 주인을 열쇠를 내기 전에 탭에 남긴다. 새로고침하기 전에 들은 것과 다르거나 다르게 들었을 수 있으면 멈추고
   * false. 이 탭에서 두 번 다르게 들은 것은 `assign`이 본다
   */
  private keepDealt(
    ctx: DealCtx,
    owners: ReadonlyMap<number, number>,
  ): boolean {
    let grown = false;
    for (const [slot, first] of owners) {
      const before = ctx.dealt.get(slot);
      if (before === first || ctx.owners.has(slot)) continue;
      if (before !== undefined || this.mayHaveForgotten(ctx.id)) {
        this.stopBegun(ctx);
        return false;
      }
      ctx.dealt.set(slot, first);
      grown = true;
    }
    // 내 덱을 보내기 전이면 그때 함께 남긴다(`advance`).
    if (grown && ctx.sent.size > 0) this.emit("persist");
    return true;
  }

  /**
   * 하트 카드 넘기기: 내 자리 몇 개를 다른 기기에게 넘긴다. 그 자리 내 열쇠를 그 기기에게만 직접 보낸다.
   * 나머지 기기 열쇠는 처음 나눠 줄 때 이미 공개됐으므로 받는 기기만 연다
   */
  handover(deal: number, slots: readonly number[], to: number): void {
    const ctx = this.deals.get(deal);
    // 같은 기기 안에서 넘기면(방장과 컴퓨터 사이) 카드는 그대로 이 기기에 있다.
    if (!ctx || slots.length === 0 || to === this.id) return;
    // 넘긴 카드도 내가 본 카드로 남긴다(화면의 "넘긴 카드"). 낼 수 있는지는 손패 자리 표로 따진다.
    for (const slot of slots) {
      ctx.owners.set(slot, to);
      ctx.party.mySlots.delete(slot);
    }
    const keys: [number, string][] = slots.map((slot) => [
      slot,
      ctx.party.revealKey(slot, "audit").toString(16),
    ]);
    this.sendTo?.(
      { t: "fp", k: "handover", deal, from: this.id, to, keys },
      to,
    );
    // 증명은 계산이 비동기라 뒤따라 보낸다. 받는 기기가 그 카드를 하나씩 낼 때 그대로 옮겨 공개하도록
    // 자리마다 따로 증명한다.
    void this.queue(async () => {
      const proofs: [number, KeyProof][] = [];
      for (const slot of slots) {
        const one = (await this.prove(ctx, [slot]))[0];
        if (one) proofs.push([slot, one.proof]);
      }
      if (proofs.length > 0)
        this.sendTo?.(
          { t: "fp", k: "handover", deal, from: this.id, to, keys, proofs },
          to,
        );
    });
  }

  /** 이 판에서 이 자리들의 카드를 모두 `from`이 `to`에게 넘길 수 있는가 */
  private canPass(
    deal: number,
    keys: readonly [number, string][],
    from: number,
    to: number,
  ): boolean {
    return keys.every(([slot]) => {
      const route = this.passedTo(deal, slot);
      return route?.from === from && route.to === to;
    });
  }

  /** 넘겨받은 열쇠. `from`은 부르는 쪽이 연결로 확인한 기기 */
  receiveHandover(
    message: Extract<FairWire, { k: "handover" }>,
    from: number,
    link = this.hostLink(),
  ): void {
    if (message.to !== this.id || message.from !== from) return;
    // 자리는 정수만 받는다. 배열이나 글자로 된 자리는 쌓지 않는다
    const pairs = <T>(list: unknown) =>
      Array.isArray(list) &&
      list.every((pair) => Array.isArray(pair) && Number.isInteger(pair[0]))
        ? (list as [number, T][])
        : [];
    const keys = pairs<string>(message.keys);
    if (!this.canPass(message.deal, keys, from, this.id)) return;
    void this.queue(async () => {
      const ctx = this.deals.get(message.deal);
      if (!ctx) return;
      // 증명은 탭에 남기므로 쓰는 세 칸만 옮긴다. 읽지 못한 증명은 틀린 증명으로 본다
      const proofs = new Map<number, KeyProof>();
      const unreadable = new Set<number>();
      for (const [slot, proof] of pairs<unknown>(message.proofs)) {
        const read = readKeyProof(proof);
        if (read) proofs.set(slot, read);
        else unreadable.add(slot);
      }
      const slots: number[] = [];
      for (const [slot, hex] of keys) {
        if (!isGroupHex(hex)) continue;
        const key = BigInt(`0x${hex}`);
        const id = `${slot}:${from}`;
        const before = ctx.handed.get(slot);
        // 앞서 내게 준 값이나 본인이 모두에게 낸 값과 다르다. 둘 다 본인에게 직접 받았다.
        const known =
          before?.key ??
          (this.heardFrom(ctx, id) === OWN
            ? ctx.ledger.keys.get(slot)?.get(from)
            : undefined);
        if (known !== undefined && known !== key) {
          if (from === 0 && hostChanged(ctx.heardOn.get(id), link)) {
            this.stopUndone(ctx);
            return;
          }
          this.emit(
            "problem",
            ctx.id,
            `자리 ${slot}의 카드를 여는 값을 앞서 준 것과 다르게 줬어요.`,
            from,
          );
          continue;
        }
        if (from === 0) ctx.heardOn.set(id, link);
        // 맞다고 본 증명이 있으면 새로 온 것으로 바꾸지 않는다.
        const proof = before?.proven ? undefined : proofs.get(slot);
        const refused = !before?.proven && !proof && unreadable.has(slot);
        ctx.handed.set(
          slot,
          refused
            ? { of: from, key, refused: true }
            : { ...before, of: from, key, ...(proof ? { proof } : {}) },
        );
        ctx.owners.set(slot, this.id);
        ctx.party.mySlots.add(slot);
        slots.push(slot);
        if (ctx.ledger.keys.has(slot)) this.publish(ctx, slot, from, key, OWN);
        else if (before?.key !== key)
          this.pendingKeys.push({ deal: ctx.id, slot, from, key });
        if (refused) this.recordRefused(ctx, slot, from, key);
      }
      await this.checkHanded(ctx, slots);
      this.emit("persist");
      this.openMine(ctx);
    });
  }

  /**
   * 넘겨받은 증명을 확인한다. 틀리면 버려 내가 카드를 낼 때 옮겨 싣지 않는다. 준 사람을 짚지는 않는다: 내가 가진 섞은 덱이 그
   * 사람의 것과 다르면 맞게 만든 증명도 내게는 틀리다. 카드가 열리지 않을 때 `report`가 누구인지 찾는다. 증명은 열쇠보다 늦게
   * 오기도 해, 올 때마다 본다. 아직 섞기가 끝나지 않은 자리는 자리가 생긴 뒤에 본다
   */
  private async checkHanded(
    ctx: DealCtx,
    slots: readonly number[],
  ): Promise<void> {
    for (const slot of slots) {
      const handed = ctx.handed.get(slot);
      const round = this.roundOf(ctx, slot);
      if (!handed?.proof || handed.proven || round === null) continue;
      const { of, key, proof } = handed;
      const rec: ProofRecord = {
        device: of,
        sender: of,
        round,
        keys: [[slot, key]],
        proof,
        told: false,
      };
      this.record(ctx, rec);
      const right = await this.checkRecord(ctx, rec);
      if (right === false) ctx.handed.set(slot, { of, key, refused: true });
      if (right !== true) continue;
      ctx.handed.set(slot, { of, key, proof, proven: true });
      // 앞서 틀렸던 증명이 남아 있으면 맞는 것으로 바꾼다.
      ctx.proofs.set(`${slot}:${of}`, rec);
    }
  }

  /** 넘겨받은 열쇠에 읽지 못한 증명이 왔다: 틀린 증명을 받은 것과 같게, 카드가 열리지 않으면 준 사람을 짚을 수 있게 적는다 */
  private recordRefused(
    ctx: DealCtx,
    slot: number,
    of: number,
    key: bigint,
  ): void {
    const round = this.roundOf(ctx, slot);
    if (round === null) return;
    this.record(ctx, {
      device: of,
      sender: of,
      round,
      keys: [[slot, key]],
      proof: { a: "", b: "", z: "" },
      told: false,
      checked: Promise.resolve(false),
    });
  }

  /** 장부에 있는 이 열쇠(`${slot}:${기기}`)를 누구에게 들었나. 숫자가 클수록 믿는다 */
  private heardFrom(ctx: DealCtx, id: string): number {
    if (ctx.told.has(id)) return TOLD;
    return ctx.standIns.has(id) ? STAND_IN : OWN;
  }

  /** 열쇠를 장부에 올리고 누구에게 들었는지 적는다. 같은 값이면 더 믿을 만한 쪽으로만 바꾼다 */
  private publish(
    ctx: DealCtx,
    slot: number,
    of: number,
    key: bigint,
    source: number,
  ): void {
    const id = `${slot}:${of}`;
    if (
      ctx.ledger.keys.get(slot)?.get(of) === key &&
      this.heardFrom(ctx, id) >= source
    )
      return;
    ctx.told.delete(id);
    ctx.standIns.delete(id);
    if (source === TOLD) ctx.told.add(id);
    if (source === STAND_IN) ctx.standIns.add(id);
    ctx.ledger.publish(slot, of, key);
  }

  /** 모두에게 낸 열쇠를 장부에 올리고, 방장이 전해 준 것이 아니면 받아 썼다고 알린다 */
  private use(
    ctx: DealCtx,
    slot: number,
    of: number,
    key: bigint,
    source: number,
  ): void {
    this.publish(ctx, slot, of, key, source);
    const from = source === STAND_IN ? this.passedTo(ctx.id, slot)?.to : of;
    if (source === TOLD || from === undefined) return;
    this.emit("used", from, {
      t: "fp",
      k: "keys",
      deal: ctx.id,
      from,
      ...(of === from ? {} : { of }),
      reason: "play",
      // 군의 크기만큼 더한 값도 카드를 연다.
      keys: [[slot, (key % this.g.q).toString(16)]],
    });
  }

  /** 넘겨받은 자리(하트). 낼 때 넘겨준 사람 열쇠도 함께 공개한다 */
  handedSlots(deal: number): ReadonlySet<number> {
    return new Set(this.deals.get(deal)?.handed.keys() ?? []);
  }

  /** 이 판에서 넘기려고 고른 자리와 건넨 자리(하트). 새로고침하기 전 것도 남아 있다 */
  passNotes(deal: number): PassNotes {
    const ctx = this.deals.get(deal);
    return {
      picked: ctx ? ctx.picked : [],
      given: ctx?.given ?? null,
      givenTo: ctx?.givenTo ?? null,
      restored: this.restored.has(deal),
      kept: ctx?.passKept ?? null,
      opened: (ctx?.mine.size ?? 0) > 0,
    };
  }

  /** 넘기려고 고른 자리를 적는다. 방장에게 보내기 전에 부른다. 맨 끝이 마지막에 고른 것이다 */
  notePicked(deal: number, slots: readonly number[]): void {
    const ctx = this.deals.get(deal);
    if (!ctx?.picked) return;
    const others = ctx.picked.filter((one) => !samePass(one, slots));
    ctx.picked = [...others, [...slots]];
    this.emit("persist");
  }

  /** 건넬 자리와 받는 기기를 적는다. 보내기 전에 부른다 */
  noteGiven(deal: number, slots: readonly number[], to: number): void {
    const ctx = this.deals.get(deal);
    if (!ctx || ctx.given) return;
    ctx.given = [...slots];
    ctx.givenTo = to;
    this.emit("persist");
  }

  /** 내 자리 열쇠를 공개한다(낼 때·증명·딜미스·판 끝) */
  reveal(deal: number, slots: readonly number[], reason: RevealReason): void {
    const ctx = this.deals.get(deal);
    if (!ctx) return;
    void this.queue(async () => {
      const mine: [number, bigint][] = [];
      const keys: [number, string][] = [];
      for (const slot of slots) {
        if (slot >= ctx.ledger.deck.length) continue;
        const key = ctx.party.revealKey(slot, reason);
        mine.push([slot, key]);
        if (reason === "audit" && ctx.published.has(slot)) continue;
        keys.push([slot, key.toString(16)]);
      }
      // 증명을 다 만든 뒤 내 장부에 올리기와 보내기를 한꺼번에 한다. 장부에 먼저 올리면 방장이 카드가 열린 것을 보고
      // 더미를 열라는 요청을 열쇠보다 먼저 보내, 남들이 정직한 방장을 미리 보기로 짚는다.
      const proofs =
        keys.length > 0
          ? await this.prove(
              ctx,
              keys.map(([s]) => s),
            )
          : [];
      for (const [slot, key] of mine) ctx.ledger.publish(slot, this.id, key);
      for (const [slot] of keys) ctx.published.add(slot);
      const known = ctx.revealed.size;
      const midway = reason === "audit" ? [] : keys;
      for (const [slot] of midway) ctx.revealed.add(slot);
      if (ctx.revealed.size > known) this.emit("persist");
      if (keys.length > 0)
        this.send({
          t: "fp",
          k: "keys",
          deal,
          from: this.id,
          reason,
          keys,
          proofs,
        });
      // 넘겨받은 카드를 낼 때는 넘겨준 사람 열쇠도 공개해야 모두가 연다. 넘겨준 사람의 증명을 그대로 붙인다.
      if (reason === "play" || reason === "proof") {
        for (const slot of slots) {
          const h = ctx.handed.get(slot);
          if (!h) continue;
          const round = this.roundOf(ctx, slot);
          const print =
            h.proof && round !== null
              ? await this.relockPrint(ctx, h.of, round)
              : null;
          this.send({
            t: "fp",
            k: "keys",
            deal,
            from: this.id,
            of: h.of,
            reason,
            keys: [[slot, h.key.toString(16)]],
            ...(h.proof && round !== null
              ? { proofs: [{ round, proof: h.proof }] }
              : {}),
            ...(print !== null ? { in: print } : {}),
          });
        }
      }
      this.checkOpen(
        ctx,
        keys.map(([s]) => s),
      );
      this.emit(
        "keys",
        deal,
        this.id,
        keys.map(([s]) => s),
      );
    });
  }

  /**
   * 새로고침한 참가자: 전에 모두에게 공개한 내 열쇠를 다시 보낸다. 그때 나와 이어져 있지 않던 참가자는 받지 못했을 수 있다.
   * 내 탭에 남긴 자리만 본다. 방장(0)의 것은 돌아온 참가자에게 방장이 다시 보낸다
   */
  private revealAgain(ctx: DealCtx, from: number, to: number): void {
    if (this.id === 0) return;
    const saved = this.restored.get(ctx.id)?.revealed ?? [];
    const slots = saved.filter((slot) => slot >= from && slot < to);
    if (slots.length > 0) this.reveal(ctx.id, slots, "play");
  }

  /** 판 끝(마지막 턴): 내 열쇠를 모두 공개한다 */
  revealAll(deal: number): void {
    const ctx = this.deals.get(deal);
    if (!ctx) return;
    void this.queue(() => {
      if (!this.chainsDone(ctx)) {
        ctx.auditPending = true;
        return;
      }
      // 다시 섞어 떠난 자리도 연다(처음 나눈 패를 알아야 판을 다시 계산한다).
      this.reveal(
        deal,
        ctx.ledger.deck.map((_, s) => s),
        "audit",
      );
      // 다시 나눈 판이면 바꾸기(convert)를 정직하게 했다는 증명도 낸다.
      void this.queue(async () => {
        const proof = await this.proveConvert(ctx);
        if (proof)
          this.send({ t: "fp", k: "cproof", deal, from: this.id, proof });
      });
    });
  }

  /** 시작한 섞기 사슬(다시 나누기 포함)이 모두 끝났다 */
  private chainsDone(ctx: DealCtx): boolean {
    for (let round = 0; round <= ctx.round; round++)
      if (!ctx.done.has(`${round}`)) return false;
    return true;
  }

  /** 다시 섞어 떠난 자리를 뺀, 지금 쓰는 자리들 */
  liveSlots(deal: number): number[] {
    const ctx = this.deals.get(deal);
    if (!ctx) return [];
    const gone = new Set(ctx.round > 0 && ctx.pool ? ctx.pool : []);
    return ctx.ledger.deck.map((_, s) => s).filter((s) => !gone.has(s));
  }

  /** 모두의 열쇠가 모인 자리를 연다 */
  open(deal: number, slot: number): Card | null {
    const ctx = this.deals.get(deal);
    return ctx ? ctx.ledger.open(slot, ctx.devices) : null;
  }

  /** 열쇠가 모두 공개되면 이 판의 모든 자리(떠난 자리 포함) → 카드. 아직이면 null */
  openAll(deal: number): Map<number, Card> | null {
    const ctx = this.deals.get(deal);
    if (!ctx || !this.chainsDone(ctx)) return null;
    const cards = new Map<number, Card>();
    for (let slot = 0; slot < ctx.ledger.deck.length; slot++) {
      const card = ctx.ledger.open(slot, ctx.devices);
      if (card === null) return null;
      cards.set(slot, card);
    }
    return cards;
  }

  /** 이 기기가 시작한 판 가운데 가장 뒤의 것. 아직 없으면 0 */
  get lastStarted(): number {
    return Math.max(0, ...this.deals.keys());
  }

  /** 섞기가 끝나지 않았으면 지금 섞을 차례인 기기. 없는 판이거나 다 섞었으면 null */
  shufflingAt(deal: number): number | null {
    const ctx = this.deals.get(deal);
    if (!ctx) return null;
    for (let round = 0; round <= ctx.round; round++)
      for (const stage of this.stagesOf(round))
        for (const [index, device] of ctx.devices.entries())
          if (!ctx.chains.has(`${round}:${stage}:${index}`)) return device;
    return null;
  }

  /** 이 판의 열쇠를 아직 다 내지 않은 기기. 섞기가 끝나지 않았으면 지금 섞을 차례인 기기만 */
  missingFrom(deal: number): number[] {
    const ctx = this.deals.get(deal);
    if (!ctx) return [];
    const shuffling = this.shufflingAt(deal);
    if (shuffling !== null) return [shuffling];
    return ctx.devices.filter((d) =>
      ctx.ledger.deck.some((_, slot) => !ctx.ledger.has(slot, d)),
    );
  }

  /** 섞은 덱, 모두의 열쇠, 다른 기기의 섞기 증명까지 빠짐없이 가진 판. `bits`는 모두의 nonce가 있어야 정해진다 */
  wholeDeals(): number[] {
    const proven = (ctx: DealCtx) =>
      [...ctx.shuffles.values()].every(
        (state) =>
          state.bits !== null &&
          ctx.devices.every(
            (d) =>
              d === this.id || (state.commits.has(d) && state.answers.has(d)),
          ),
      );
    return [...this.deals.values()]
      .filter((ctx) => this.missingFrom(ctx.id).length === 0 && proven(ctx))
      .map((ctx) => ctx.id);
  }

  /** 이 자리의 열쇠를 아직 내지 않은 기기 */
  missingKeys(deal: number, slot: number): number[] {
    const ctx = this.deals.get(deal);
    return ctx?.devices.filter((d) => !ctx.ledger.has(slot, d)) ?? [];
  }

  /** 다 섞은 판의 열쇠를 아직 다 내지 않은 다른 기기. 섞기가 끝나지 않은 판은 `shufflingAt`이 말한다 */
  othersOwing(deal: number): number[] {
    if (this.shufflingAt(deal) !== null) return [];
    return this.missingFrom(deal).filter((device) => device !== this.id);
  }

  /** 나눠 준 카드 가운데 제 것이 아닌 카드의 열쇠를 아직 다 내지 않은 다른 기기 */
  owingDealt(deal: number): number[] {
    const ctx = this.deals.get(deal);
    if (!ctx) return [];
    const dealt = [...ctx.owners];
    return ctx.devices.filter(
      (d) =>
        d !== this.id &&
        dealt.some(([slot, owner]) => owner !== d && !ctx.ledger.has(slot, d)),
    );
  }

  /**
   * 다른 기기의 열쇠를 모두 받았다. 직접 받은 것만 센다(방장이 전해 준 말로는 참이 되지 않는다). 넘겨받은 사람이 대신 낸 것도
   * 직접 받은 것이다
   */
  othersOpened(deal: number): boolean {
    const ctx = this.deals.get(deal);
    return (
      ctx?.told.size === 0 &&
      this.chainsDone(ctx) &&
      this.missingFrom(deal).every((device) => device === this.id)
    );
  }

  /** 받은 사람이 연(제 열쇠를 낸) 자리인데 아직 열쇠를 내지 않은 다른 기기 */
  lackingShown(deal: number): number[] {
    const ctx = this.deals.get(deal);
    if (!ctx) return [];
    // 남이 대신 낸 값을 맡아 둔 자리에서는 카드 주인을 기다리는 것이 아니다.
    const has = (slot: number, d: number) =>
      ctx.ledger.has(slot, d) || ctx.held.get(slot)?.of === d;
    const shown = this.liveSlots(deal).filter((slot) =>
      has(slot, ctx.owners.get(slot) ?? -1),
    );
    return ctx.devices.filter((d) => shown.some((slot) => !has(slot, d)));
  }

  /**
   * 다른 기기의 메시지. `from`은 부르는 쪽이 연결 아이디로 확인한 기기 번호. `relayed`면 다시 연결하며 방장이 전해 준
   * 지난 메시지라 `from`은 방장의 말이다. `stored`면 새로고침한 방장이 저장해 둔 것을 다시 넣는 것이다
   */
  receive(
    message: FairWire,
    from: number,
    relayed = false,
    stored = false,
  ): void {
    // 방장이 제 것을 다시 보낸 것은 방장이 직접 낸 것과 같다.
    this.take(message, from, relayed && from !== 0, !relayed && !stored);
  }

  private take(
    message: FairWire,
    from: number,
    told: boolean,
    direct: boolean,
    link = this.hostLink(),
  ): void {
    const ctx = this.deals.get(message.deal);
    if (message.k === "handover") {
      // 넘기는 열쇠는 주는 사람이 직접 보낸다. 방장은 적어 두지도 다시 전하지도 않는다.
      if (told) return;
      // 새로고침한 받는 사람이 그 판을 되살리기 전에 왔다. 준 사람은 내 연결이 바뀌면 다시 보내지 않으니 맡아 둔다.
      if (!ctx) this.holdEarly(message, from, told, direct, link);
      else this.receiveHandover(message, from, link);
      return;
    }
    if (message.k === "keys") {
      if (message.from !== from) return;
      void this.queue(() => this.onKeys(message, from, told, direct, link));
      return;
    }
    if (message.k !== "chain" && message.from !== from) return;
    const { round, stage } =
      message.k === "cproof" ? CONVERT_PROOF_STAGE : message;
    if (!ctx || round > ctx.round) {
      // 시작 명령이나 다시 나누기 명령보다 먼저 온 사슬 결과와 증명은 잠시 맡아 둔다. 그 단계를 하지 않는 판이면 쓰지 않는다.
      if (round === 0 || round === 1)
        this.holdEarly(message, from, told, direct, link);
      return;
    }
    // 하지 않는 단계나 이 판에 없는 사람의 것을 적어 두면, 나중에 증명을 끝내지 않은 기기를 잘못 가린다.
    if (round !== 0 && round !== 1) return;
    if (!this.stagesOf(round).includes(stage)) return;
    if (message.k !== "chain" && !ctx.devices.includes(from)) return;
    // 내 차례를 새로 계산해 열쇠를 내기 전에, 함께 온 것 가운데 내가 모르는 내 덱이 있는지부터 본다.
    if (message.k === "chain" && from === this.id)
      this.checkOwnStep(ctx, `${round}:${stage}:${message.index}`);
    if (message.k === "cproof") {
      this.onConvertProof(ctx, message.proof, from, told);
      return;
    }
    void this.queue(() =>
      message.k === "chain"
        ? this.onChain(ctx, message, from, told, link)
        : this.onShuffleProof(ctx, message, from, told),
    );
  }

  private early: EarlyWire[] = [];

  /** 먼저 온 것을 맡아 둔다. 섞은 덱은 받는 가장 큰 장수까지만 맡는다 */
  private holdEarly(
    message: EarlyWire["message"],
    from: number,
    told: boolean,
    direct: boolean,
    link: string | null,
  ): void {
    if (message.k === "chain" && !fitsDeck(message.deck)) return;
    const chars = direct ? JSON.stringify(message).length : null;
    if (chars !== null) {
      const { deal } = message;
      const kept = roomForOne(
        this.early,
        { deal, from, chars },
        EARLY_PER_DEAL,
      );
      if (!kept) return;
      this.early = kept;
    }
    this.early.push({ message, from, told, chars, link });
  }

  /**
   * 이 판이 시작되거나 다시 나누기를 시작하면 맡아 둔 것을 다시 넣는다. 직접 받은 것 가운데 앞 판의 것은 치운다. 새로고침한
   * 뒤 다시 받은 것은 앞 판의 것도 남긴다. 되살릴 때는 뒤 판이 먼저 시작할 수 있다. 화투는 판마다 첫 섞기를 모두 시작한 뒤에
   * 다시 섞은 판을 시작한다
   */
  private replayEarly(deal: number): void {
    const early = this.early.filter((e) => e.message.deal === deal);
    this.early = this.early.filter(
      (e) =>
        e.message.deal > deal || (e.chars === null && e.message.deal < deal),
    );
    for (const { message, from, told, chars, link } of early)
      this.take(message, from, told, chars !== null, link);
  }

  /**
   * 틀린 것이 나왔을 때 이 기기를 짚어도 되면 그 기기. 그 판단에 쓴 덱(`chains`)이나 증명·열쇠(`toldOther`) 가운데
   * 방장의 말로만 아는 것이 있으면, 그 사람이 틀렸는지 방장이 다르게 전했는지 가릴 수 없어 null
   */
  private blamable(
    ctx: DealCtx,
    device: number,
    chains: readonly string[],
    toldOther = false,
  ): number | null {
    if (ctx.split || chains.some((key) => this.lacksPrint(ctx, key)))
      return null;
    if (device === 0) return device;
    return toldOther || chains.some((key) => ctx.toldChains.has(key))
      ? null
      : device;
  }

  /**
   * 덱의 지문을 견주는 판인가. 둘이 하는 판에는 덱을 서로 다르게 보낼 제3자가 없다. 상대의 증명이 틀렸으면 상대의
   * 잘못이라 지문이 어떻든 짚는다
   */
  private usesPrints(ctx: DealCtx): boolean {
    return ctx.devices.length > 2;
  }

  /** 그 차례 바로 앞 차례(`chains`의 열쇠). 맨 처음이면 null */
  private beforeOf(
    ctx: DealCtx,
    round: number,
    stage: Stage,
    index: number,
  ): string | null {
    if (index > 0) return `${round}:${stage}:${index - 1}`;
    const last = ctx.devices.length - 1;
    const stages = this.stagesOf(round);
    const before = stages[stages.indexOf(stage) - 1];
    if (before) return `${round}:${before}:${last}`;
    return round === 0 ? null : `0:relock:${last}`;
  }

  /** 그 기기가 그 단계에서 받은 덱과 넘긴 덱(`chains`의 열쇠). 맨 처음 받는 덱은 모두가 알아 넣지 않는다 */
  private chainsOf(
    ctx: DealCtx,
    round: number,
    stage: Stage,
    device: number,
  ): string[] {
    const index = ctx.devices.indexOf(device);
    const before = this.beforeOf(ctx, round, stage, index);
    const own = `${round}:${stage}:${index}`;
    return before === null ? [own] : [before, own];
  }

  /**
   * 내가 가진 그 차례 결과의 지문(덱, 다시 잠근 값의 V, 섞기 증명 nonce의 약속). `round`는 이어 하는 단계의 번호로, 다시
   * 나누기면 다시 섞을 자리도 함께 넣는다. 증명이 기대는 것이 모두 들어 있어야 정직한 사람의 증명을 틀렸다고 하지 않는다
   */
  private async chainPrint(
    ctx: DealCtx,
    key: string,
    round: number,
  ): Promise<string> {
    const [at, stage, index] = key.split(":") as [string, Stage, string];
    const v = this.commitmentOf(ctx, Number(at), stage, Number(index));
    const nc = isShuffleStage(stage)
      ? this.shuffleState(ctx, Number(at), stage).nc.get(
          ctx.devices[Number(index)] as number,
        )
      : undefined;
    const digest = await hash([
      "chain",
      key,
      round > 0 ? (ctx.pool ?? []).join(",") : "",
      v ?? "",
      nc ?? "",
      ...(ctx.chains.get(key) ?? []),
    ]);
    return digest.toString(16);
  }

  /** 그 차례에 함께 낸 V. 섞는 단계는 V를 내지 않는다(같은 번호의 다시 잠그기 V를 읽지 않게 가른다) */
  private commitmentOf(
    ctx: DealCtx,
    round: number,
    stage: Stage,
    index: number,
  ): bigint | undefined {
    return isShuffleStage(stage)
      ? undefined
      : ctx.commitments.get(commitmentKey(round, stage, index));
  }

  /** 도전값을 정할 때 쓴 모두의 `nc`의 지문 */
  private async noncesPrint(
    ctx: DealCtx,
    state: ShuffleState,
  ): Promise<string> {
    const ncs = ctx.devices.map((d) => state.nc.get(d) ?? "");
    return (await hash(["ncs", ...ncs])).toString(16);
  }

  /** 그 기기가 응답에 실은 `nc`의 지문이 내 것과 같은가 */
  private async compareNonces(
    ctx: DealCtx,
    state: ShuffleState,
    device: number,
  ): Promise<void> {
    const ncs = state.ncs.get(device);
    if (ncs !== undefined && ncs !== (await this.noncesPrint(ctx, state)))
      this.reportSplit(ctx);
  }

  /** 방금 적은 차례와 그 앞뒤가 이어지는가: 이어 한 사람이 받았다는 것과 내가 받은 것이 같은가 */
  private async compareInputs(ctx: DealCtx, added: string): Promise<void> {
    for (const [key, { before, round, print }] of [...ctx.inputs]) {
      if (key !== added && before !== added) continue;
      if (!ctx.chains.has(key) || !ctx.chains.has(before)) continue;
      const remade = ctx.remade.has(before);
      const device = ctx.devices[Number(key.split(":")[2])] as number;
      if ((await this.chainPrint(ctx, before, round)) === print) {
        // 이어받은 내 차례가 같은 것은, 이번에 새로 계산할 차례까지 따라왔다는 뜻이 아니다.
        const kept = this.restored.get(ctx.id)?.remade?.includes(before);
        if (remade && !kept) this.caughtUp.add(device);
      } else if (remade && !this.caughtUp.has(device)) this.stopUndone(ctx);
      else this.reportSplit(ctx);
    }
  }

  private reportSplit(ctx: DealCtx): void {
    if (ctx.split || !this.usesPrints(ctx)) return;
    ctx.split = true;
    // 이 판을 하다가 방장 연결이 바뀌었으면, 다른 사람이 이은 덱은 방장이 그 앞에 낸 것일 수 있다.
    if (hostChanged(ctx.link, this.hostLink())) this.stopUndone(ctx);
    else this.emit("problem", ctx.id, "섞은 덱이 사람마다 달라요.", null);
  }

  /**
   * 섞기 증명이 틀렸을 때 짚을 기기. 도전값은 모두의 nonce로 정하고 nonce는 섞은 덱과 함께 온 해시(`nc`)로 확인하므로,
   * 그 단계의 덱은 모두의 것을 본다
   */
  private shuffleBlame(
    ctx: DealCtx,
    { round, stage, answers, ncs }: ShuffleState,
    device: number,
  ): number | null {
    // 지문을 싣는 화면인데 응답에 지문이 없으면 도전값을 정한 값이 같은지 알 수 없다. 전해 받은 응답은 아래에서 본다.
    if (
      this.usesPrints(ctx) &&
      this.printing.has(device) &&
      answers.has(device) &&
      !ctx.toldProofs.has(proofId(round, stage, device, "answers")) &&
      !ncs.has(device)
    )
      return null;
    return this.blamable(
      ctx,
      device,
      [
        ...this.chainsOf(ctx, round, stage, device),
        ...ctx.devices.map((_, index) => `${round}:${stage}:${index}`),
      ],
      ["commit", "answers"].some((part) =>
        ctx.toldProofs.has(proofId(round, stage, device, part)),
      ),
    );
  }

  /** 증명을 적는다. 먼저 받은 것을 쓰고, 전해 들은 것과 똑같은 것을 본인이 보냈으면 더는 방장의 말이 아니다 */
  private keepProof<T>(
    ctx: DealCtx,
    proofs: Map<number, T>,
    id: string,
    proof: T,
    from: number,
    told: boolean,
  ): void {
    const known = proofs.get(from);
    if (known === undefined) {
      proofs.set(from, proof);
      if (told) ctx.toldProofs.add(id);
    } else if (
      !told &&
      ctx.toldProofs.has(id) &&
      JSON.stringify(known) === JSON.stringify(proof)
    )
      ctx.toldProofs.delete(id);
  }

  private onConvertProof(
    ctx: DealCtx,
    proof: KeyProof,
    from: number,
    told: boolean,
  ): void {
    const { round, stage } = CONVERT_PROOF_STAGE;
    const id = proofId(round, stage, from);
    // 문제가 생겼을 때만 확인하므로, 전해 받은 것이 있어도 본인이 직접 낸 것이 오면 그것을 쓴다. 본인의 것은 처음 것을 쓴다.
    if (ctx.cproofs.has(from) && (told || !ctx.toldProofs.has(id))) return;
    if (told) ctx.toldProofs.add(id);
    else ctx.toldProofs.delete(id);
    ctx.cproofs.set(from, proof);
    const read = told ? null : readKeyProof(proof);
    if (read)
      this.emit("used", from, {
        t: "fp",
        k: "cproof",
        deal: ctx.id,
        from,
        proof: read,
      });
  }

  private async onChain(
    ctx: DealCtx,
    received: ChainWire,
    from: number,
    relayed: boolean,
    link: string | null,
  ): Promise<void> {
    // 내가 마지막으로 보낸 덱을 방장이 돌려주었으면 탭에 남긴 것을 쓴다. 방장의 말이 아니라 내가 아는 덱이다.
    const { lastChain } = ctx;
    const mine =
      relayed &&
      from === this.id &&
      lastChain?.round === received.round &&
      lastChain.stage === received.stage;
    const message = mine ? lastChain : received;
    const told = relayed && !mine;
    if (ctx.devices[message.index] !== from) {
      this.emit(
        "problem",
        ctx.id,
        "섞기 차례가 아닌 사람이 섞은 덱을 보냈어요.",
        told ? null : from,
      );
      return;
    }
    // 정직한 기기는 가장 큰 덱보다 훨씬 긴 덱을 보내지 않는다. 방장이 전한 것이면 누가 바꿨는지 몰라 쓰지 않기만 한다.
    if (!fitsDeck(message.deck)) {
      if (!told) this.emit("problem", ctx.id, LONG_DECK, from);
      return;
    }
    const key = `${message.round}:${message.stage}:${message.index}`;
    if (ctx.chains.has(key)) {
      // 저장이 뒤처져 새로 계산했는데, 전에 보낸 내 덱이 돌아왔다.
      if (
        from === this.id &&
        this.mayBeBack &&
        !this.sameChain(ctx, received, from)
      )
        this.stopChanged(ctx);
      if (from === 0 && this.id !== 0) {
        const changed = hostChanged(ctx.heardOn.get(key), link);
        if (this.sameChain(ctx, message, from)) ctx.heardOn.set(key, link);
        else if (changed) this.stopUndone(ctx);
        return;
      }
      // 본인에게 이미 직접 받았으면 처음 것을 쓴다. 다른 사람이 다른 것을 받았으면 이어 섞은 덱의 지문이 다르다.
      if (told || !ctx.toldChains.has(key)) return;
      // 전해 들은 것과 똑같은 것을 본인이 보냈으면 더는 방장의 말이 아니다. 다르면 다른 사람도 저마다 다른 것을 받았을 수 있다.
      if (this.sameChain(ctx, message, from)) {
        // 견주는 동안 따로 돌던 증명 확인이 끝날 수 있어, 표시는 견준 뒤에 지운다.
        this.keepInput(ctx, message, from);
        await this.compareInputs(ctx, key);
        ctx.toldChains.delete(key);
      } else this.reportSplit(ctx);
      return;
    }
    // 새로고침한 적이 없으면 내가 섞은 덱은 모두 내가 안다.
    if (told && from === this.id && this.ownDecksKnown) return;
    const read = this.readChain(message);
    if (!read) {
      this.emit(
        "problem",
        ctx.id,
        "덱 값이 숫자가 아니에요.",
        told ? null : from,
      );
      return;
    }
    // 방장에게는 닿았어도 다른 참가자는 받지 못했을 수 있다. 여기서 받아 적으면 내 차례가 지나 `advance`가 다시 보내지 않는다.
    if (mine) this.send(message);
    if (told) ctx.toldChains.add(key);
    if (from === 0) ctx.heardOn.set(key, link);
    const { deck, v } = read;
    ctx.chains.set(key, deck);
    if (v !== undefined && !isShuffleStage(message.stage))
      ctx.commitments.set(
        commitmentKey(message.round, message.stage, message.index),
        v,
      );
    if (!told) {
      const { round, stage, nc, in: print } = message;
      this.emit("used", from, {
        t: "fp",
        k: "chain",
        deal: ctx.id,
        round,
        stage,
        index: ctx.devices.indexOf(from),
        deck: deck.map((card) => card.toString(16)),
        ...(v !== undefined ? { v: v.toString(16) } : {}),
        ...(nc !== undefined ? { nc } : {}),
        ...(print !== undefined ? { in: print } : {}),
      });
    }
    if (isShuffleStage(message.stage)) {
      const state = this.shuffleState(ctx, message.round, message.stage);
      if (typeof message.nc === "string" && !state.nc.has(from)) {
        state.nc.set(from, message.nc);
        // 약속을 언제까지 기다릴지는 섞은 덱을 받은 때부터 잰다.
        if (from !== this.id) this.watch(ctx, state, "commit", from);
      }
      // 새로고침 전에 보낸 내 섞기가 돌아왔으면 증명을 다시 만든다(받은 것이 모두 같으면 증명도 같다).
      if (from === this.id) this.scheduleShuffleProof(ctx, state);
      if (state.due) this.startShuffleProof(ctx, state);
    }
    for (const step of ctx.steps.keys()) await this.checkStep(ctx, step);
    // 방장이 전해 준 지문은 방장의 말이라 견주지 않는다. 그 사람의 증명이 틀려도 짚지 않으니 견줄 일도 없다.
    if (!told) this.keepInput(ctx, message, from);
    // 이 사람이 받은 덱이 내 것과 다른지는 직접 받은 덱이면 섞기 증명 확인을 시작하기 전에 안다: `stepShuffle`도 같은 작업
    // 줄에서 돌고, 받은 덱과 넘긴 덱을 모두 적은 뒤에야 확인한다. 도전값을 정한 `nc`는 응답에 실린 지문으로 거기서 본다.
    await this.compareInputs(ctx, key);
    this.retryShuffleProofs(ctx, key);
    await this.advance(ctx);
  }

  /**
   * 섞은 덱의 카드와 V를 수로 읽는다. 16진수가 아니거나 이 군의 원소보다 크면 null. 함께 온 해시는 글로 견주므로, 원소보다
   * 길지 않은지만 본다
   */
  private readChain({ deck, v, nc, in: print }: ChainWire) {
    const { bits } = this.g;
    const hashes = [nc, print].filter((h) => h !== undefined);
    if (!hashes.every((h) => isGroupHex(h) && h.length <= bits / 4))
      return null;
    const values: bigint[] = [];
    for (const hex of v === undefined ? deck : [...deck, v]) {
      if (typeof hex !== "string" || !/^[0-9a-f]+$/i.test(hex)) return null;
      const value = BigInt(`0x${hex}`);
      if (value >> BigInt(bits)) return null;
      values.push(value);
    }
    return { deck: values.slice(0, deck.length), v: values[deck.length] };
  }

  /** 섞은 덱과 함께 온 지문을 적는다 */
  private keepInput(ctx: DealCtx, message: ChainWire, from: number): void {
    const { round, stage, index, in: print } = message;
    const before = this.beforeOf(ctx, round, stage, index);
    if (before === null || typeof print !== "string") return;
    ctx.inputs.set(`${round}:${stage}:${index}`, { before, round, print });
    if (from !== this.id) this.printing.add(from);
  }

  /** 지문을 싣는 화면이 직접 보낸 섞은 덱인데 지문이 없다. 무엇을 받아 이어 했는지 몰라 그 사람을 짚지 않는다 */
  private lacksPrint(ctx: DealCtx, key: string): boolean {
    const [round, stage, index] = key.split(":") as [string, Stage, string];
    return (
      this.usesPrints(ctx) &&
      this.printing.has(ctx.devices[Number(index)] as number) &&
      ctx.chains.has(key) &&
      !ctx.toldChains.has(key) &&
      !ctx.inputs.has(key) &&
      this.beforeOf(ctx, Number(round), stage, Number(index)) !== null
    );
  }

  /** 내가 섞은 덱이 앞사람 덱보다 먼저 돌아와 만들지 못한 내 섞기 증명을, 앞사람 덱이 왔을 때 만든다 */
  private retryShuffleProofs(ctx: DealCtx, added: string): void {
    const index = ctx.devices.indexOf(this.id);
    for (const state of ctx.shuffles.values()) {
      const { round, stage, proving } = state;
      if (proving || !ctx.chains.has(`${round}:${stage}:${index}`)) continue;
      if (this.beforeOf(ctx, round, stage, index) === added)
        this.scheduleShuffleProof(ctx, state);
    }
  }

  /** 이미 가진 그 차례의 결과와 똑같은가(덱, 다시 잠근 값의 V, 섞기 증명 nonce의 약속) */
  private sameChain(ctx: DealCtx, message: ChainWire, from: number): boolean {
    const { round, stage, index, deck, v, nc } = message;
    const known = ctx.chains.get(`${round}:${stage}:${index}`);
    const hex = (value: bigint | undefined) => value?.toString(16);
    return (
      known?.length === deck.length &&
      known.every((card, i) => hex(card) === deck[i]) &&
      hex(this.commitmentOf(ctx, round, stage, index)) === v &&
      (!isShuffleStage(stage) ||
        this.shuffleState(ctx, round, stage).nc.get(from) === nc)
    );
  }

  private stagesOf(round: number): Stage[] {
    return round === 0
      ? ["shuffle", "relock"]
      : ["convert", "poolShuffle", "poolRelock"];
  }

  /**
   * 내가 계산했던 차례의 덱이 그때 것 그대로인가. 새로고침한 뒤 받은 덱이 남긴 지문과 다르면 이름 없이 멈춘다. 저장이 뒤처져
   * 지문이 없으면 그 차례의 열쇠도 잃었으니 마찬가지다
   */
  private async checkStep(ctx: DealCtx, key: string): Promise<boolean> {
    if (ctx.undone) return false;
    if (!this.restored.has(ctx.id)) return true;
    if (await this.sameStep(ctx, key)) return true;
    this.stopChanged(ctx);
    return false;
  }

  /** 새로고침하고 돌아온 판에서 내가 하지 않은 차례의 내 덱이 돌아왔으면 멈춘다. 저장이 뒤처졌으면 그 덱의 열쇠도 없다 */
  private checkOwnStep(ctx: DealCtx, key: string): void {
    if (this.mayBeBack && !ctx.steps.has(key)) this.stopBegun(ctx);
  }

  /**
   * 다른 기기들의 섞기 증명 약속을 nonce를 내기 전에 탭에 남긴다. 새로고침하기 전에 들은 것과 다르거나 다르게 들었을 수 있으면
   * 이름 없이 멈추고 false
   */
  private async keepPledged(
    ctx: DealCtx,
    state: ShuffleState,
  ): Promise<boolean> {
    const key = `${state.round}:${state.stage}`;
    const print = await deckPrint(
      [],
      ctx.devices
        .filter((d) => d !== this.id)
        .map((d) => JSON.stringify([state.nc.get(d), state.commits.get(d)])),
    );
    const before = ctx.pledged?.get(key);
    if (before === print) return true;
    if (!ctx.pledged || before !== undefined || this.mayHaveForgotten(ctx.id)) {
      this.stopChanged(ctx);
      return false;
    }
    ctx.pledged.set(key, print);
    this.emit("persist");
    await null;
    return true;
  }

  /** 새로고침하기 전의 내 덱과 이어지지 않는다. 받은 것이 서로 맞지 않으니 이 판에서는 누구도 짚지 않는다 */
  private stopChanged(ctx: DealCtx): void {
    if (ctx.undone) return;
    ctx.undone = true;
    this.sayUndone(ctx.id);
  }

  /** 새로고침하기 전과 다르게 판을 시작했다. 바로 멈추고, 알리기는 부른 쪽이 판을 되살린 뒤에 한다 */
  private stopBegun(ctx: DealCtx): void {
    if (ctx.undone) return;
    ctx.undone = true;
    void this.queue(() => this.sayUndone(ctx.id));
  }

  /** 그 차례에 받은 덱과 넘긴 것이, 지금 아는 만큼은 남긴 지문과 같다 */
  private async sameStep(ctx: DealCtx, key: string): Promise<boolean> {
    const step = ctx.steps.get(key);
    if (!step) return false;
    const [r, stage, index] = key.split(":") as [string, Stage, string];
    const round = Number(r);
    const stages = this.stagesOf(round);
    const si = stages.indexOf(stage);
    const input = this.inputOf(ctx, round, stages, si, Number(index));
    const output = ctx.chains.get(key);
    return (
      (!input || (await deckPrint(input)) === step.in) &&
      (!output ||
        (await this.sentPrint(ctx, round, stage, output)) === step.out)
    );
  }

  /** 내가 넘긴 덱과 함께 낸 V, nonce 해시의 지문 */
  private sentPrint(
    ctx: DealCtx,
    round: number,
    stage: Stage,
    output: readonly bigint[],
  ): Promise<string> {
    const index = ctx.devices.indexOf(this.id);
    const v = this.commitmentOf(ctx, round, stage, index);
    const nc = isShuffleStage(stage)
      ? this.shuffleState(ctx, round, stage).nc.get(this.id)
      : undefined;
    return deckPrint(output, [v ?? "-", nc ?? "-"]);
  }

  /** 내 차례인 사슬이 있으면 계산해 보낸다. 사슬이 끝나면 새 자리를 장부에 올린다 */
  private async advance(ctx: DealCtx): Promise<void> {
    if (ctx.undone) return;
    for (let round = 0; round <= ctx.round; round++) {
      const stages = this.stagesOf(round);
      const n = ctx.devices.length;
      for (const [si, stage] of stages.entries()) {
        for (let index = 0; index < n; index++) {
          const key = `${round}:${stage}:${index}`;
          if (ctx.chains.has(key)) continue;
          const input = this.inputOf(ctx, round, stages, si, index);
          if (input === null) return;
          if (ctx.devices[index] !== this.id) return;
          // 새로고침 전에 이미 계산해 보낸 차례면 다시 하지 않는다(다시 섞으면 남들이 쓴 덱과 달라진다). 계산만 하고
          // 보내지 못했으면 아무도 못 봤으니 다시 한다.
          if (ctx.sent.has(key)) {
            // 마지막으로 보낸 것은 나가기 전에 탭이 닫혔을 수 있다. 남긴 것을 글자까지 그대로 다시 보낸다. 이미 받은
            // 기기는 둘째 것을 버린다. 그 앞의 것은 남들이 이어 섞었으니 닿았고, 방장이 다시 보내 준다.
            const last = ctx.lastChain;
            if (
              last?.round !== round ||
              last.stage !== stage ||
              last.index !== index
            )
              return;
            this.send(last);
            return this.onChain(ctx, last, this.id, false, null);
          }
          const started = Date.now();
          const output = await this.compute(ctx, stage, input);
          this.emit("timing", ctx.id, "compute", Date.now() - started, stage);
          ctx.chains.set(key, output);
          const passes = RELOCK_PASSES[stage];
          const v = passes
            ? ctx.party.relockCommitment(passes)
            : stage === "convert"
              ? this.convertCommitment(ctx)
              : null;
          if (v !== null)
            ctx.commitments.set(commitmentKey(round, stage, index), v);
          const state = isShuffleStage(stage)
            ? this.shuffleState(ctx, round, stage)
            : null;
          let nc: string | null = null;
          if (state) {
            nc = await nonceCommit(
              await shuffleNonce(
                ctx.party.passKey(stage) as bigint,
                this.label(ctx, state, this.id),
              ),
            );
            state.nc.set(this.id, nc);
            state.mixedHere = true;
          }
          const before = this.beforeOf(ctx, round, stage, index);
          const print =
            before === null ? null : await this.chainPrint(ctx, before, round);
          const message: ChainWire = {
            t: "fp",
            k: "chain",
            deal: ctx.id,
            round,
            stage,
            index,
            deck: output.map((c) => c.toString(16)),
            ...(v !== null ? { v: v.toString(16) } : {}),
            ...(nc !== null ? { nc } : {}),
            ...(print !== null ? { in: print } : {}),
          };
          ctx.steps.set(key, {
            in: await deckPrint(input),
            out: await this.sentPrint(ctx, round, stage, output),
          });
          ctx.sent.add(key);
          if (this.returned) ctx.remade.add(key);
          for (const other of this.deals.values()) other.lastChain = null;
          ctx.lastChain = message;
          // 열쇠와 지문을 한 번에 남긴 뒤에 보낸다. 방장은 미뤄 둔 저장(`queueMicrotask`)이 이 기다림 앞에 돈다.
          this.emit("persist");
          await null;
          this.send(message);
          // 내가 돌아오기 전의 덱을 이어 한 것이 먼저 와 있을 수 있다.
          if (this.returned) await this.compareInputs(ctx, key);
          if (state) this.scheduleShuffleProof(ctx, state);
        }
      }
      const doneKey = `${round}`;
      if (!ctx.done.has(doneKey)) {
        const last = stages.at(-1) as Stage;
        const final = ctx.chains.get(`${round}:${last}:${n - 1}`);
        if (!final) return;
        ctx.done.add(doneKey);
        const base = ctx.ledger.extend(final);
        this.emit("slots", ctx.id, base, final.length);
        await this.publishGrants(ctx);
        this.revealAgain(ctx, base, base + final.length);
        if (ctx.auditPending && this.chainsDone(ctx)) {
          ctx.auditPending = false;
          this.revealAll(ctx.id);
        }
      }
    }
  }

  /** 사슬 한 칸의 입력. 아직 앞사람 결과가 없으면 null */
  private inputOf(
    ctx: DealCtx,
    round: number,
    stages: Stage[],
    si: number,
    index: number,
  ): bigint[] | null {
    if (index > 0)
      return ctx.chains.get(`${round}:${stages[si]}:${index - 1}`) ?? null;
    if (si > 0)
      return (
        ctx.chains.get(
          `${round}:${stages[si - 1]}:${ctx.devices.length - 1}`,
        ) ?? null
      );
    if (round === 0) return encodedDeck(this.g, ctx.initial);
    if (!ctx.pool || !ctx.done.has("0")) return null;
    return ctx.pool.map((slot) => ctx.ledger.deck[slot] as bigint);
  }

  private compute(
    ctx: DealCtx,
    stage: Stage,
    input: bigint[],
  ): Promise<bigint[]> {
    const { party } = ctx;
    switch (stage) {
      case "shuffle":
        return party.lockAndShuffle(input, "shuffle");
      case "relock":
        return party.relock(
          input,
          input.map((_, i) => i),
          ["shuffle"],
        );
      case "convert":
        return party.convert(input, ctx.pool ?? [], "pool");
      case "poolShuffle":
        return party.lockAndShuffle(input, "poolShuffle");
      case "poolRelock": {
        const base = ctx.ledger.deck.length;
        return party.relock(
          input,
          input.map((_, i) => base + i),
          ["pool", "poolShuffle"],
        );
      }
    }
  }

  /** 남에게 준 자리 중 장부에 있는데 아직 내 열쇠를 안 낸 것을 공개하고, 내 자리를 열어 본다 */
  private async publishGrants(ctx: DealCtx): Promise<void> {
    const mine: [number, bigint][] = [];
    for (const [slot, device] of ctx.owners) {
      if (slot >= ctx.ledger.deck.length) continue;
      if (device === this.id || ctx.published.has(slot)) continue;
      // 나눠 줄 때 내가 받은 자리다. 하트에서 남에게 넘겨도 내 열쇠는 받는 사람에게만 준다(`handover`).
      if (ctx.dealtToMe.has(slot)) continue;
      // 내가 연 카드의 값은 카드를 내거나 판이 끝날 때 낸다.
      if (ctx.mine.has(slot)) continue;
      // 하트에서 넘겨받은 자리는 이제 내 자리다. 새로고침 뒤 처음 나눈 주인으로 다시 처리해도 내 열쇠는 이미 냈다.
      if (ctx.party.mySlots.has(slot)) continue;
      mine.push([slot, ctx.party.revealKey(slot, "deal")]);
    }
    if (mine.length > 0) {
      const proofs = await this.prove(
        ctx,
        mine.map(([s]) => s),
      );
      // 장부에 올리기와 보내기는 한꺼번에(`reveal` 설명)
      for (const [slot, key] of mine) {
        ctx.ledger.publish(slot, this.id, key);
        ctx.published.add(slot);
      }
      this.send({
        t: "fp",
        k: "keys",
        deal: ctx.id,
        from: this.id,
        reason: "deal",
        keys: mine.map(([slot, key]) => [slot, key.toString(16)]),
        proofs,
      });
    }
    this.openMine(ctx);
    // 내 것이 마지막이면 이때 카드가 열린다.
    if (mine.length > 0)
      this.emit(
        "keys",
        ctx.id,
        this.id,
        mine.map(([slot]) => slot),
      );
    this.checkOpen(
      ctx,
      mine.map(([slot]) => slot).filter((slot) => ctx.held.has(slot)),
    );
  }

  /** `told`면 방장이 전해 준 것이라, 틀려도 `from`이 정말 그렇게 냈는지 모른다 */
  private onKeys(
    message: Extract<FairWire, { k: "keys" }>,
    from: number,
    told: boolean,
    direct: boolean,
    link: string | null,
  ): void {
    const ctx = this.deals.get(message.deal);
    if (!ctx) {
      this.holdKeys(message, from, told, direct, link);
      return;
    }
    if (!ctx.devices.includes(from)) return;
    const of = typeof message.of === "number" ? message.of : from;
    // 남의 열쇠는 그 카드를 넘겨받을 수 있는 사람만 대신 낼 수 있다.
    if (of !== from && !this.canPass(ctx.id, message.keys, of, from)) return;
    // 아직 장부에 없는 자리(사슬이 덜 끝남)는 증명과 함께 맡아 두었다가 자리가 생기면 다시 넣는다. 열쇠만 남기면 카드가
    // 열리지 않을 때 누가 틀렸는지 가릴 수 없다.
    const later = message.keys.filter(([slot]) => !ctx.ledger.keys.has(slot));
    if (later.length > 0)
      this.holdKeys({ ...message, keys: later }, from, told, direct, link);
    const slots: number[] = [];
    const held: number[] = [];
    /** 본인이 직접 낸 것이다 */
    const own = !told && of === from;
    const source = told ? TOLD : own ? OWN : STAND_IN;
    const records = this.recordsOf(ctx, message, from, told);
    for (const [slot, hex] of message.keys) {
      if (!ctx.ledger.keys.has(slot)) continue;
      let key: bigint;
      try {
        key = BigInt(`0x${hex}`);
      } catch {
        this.emit(
          "problem",
          ctx.id,
          "카드를 여는 값이 숫자가 아니에요.",
          told ? null : from,
        );
        continue;
      }
      const known = ctx.ledger.keys.get(slot)?.get(of);
      if (known !== undefined && known !== key) {
        // 이미 받은 열쇠가 있으면 방장이 전해 준 다른 열쇠는 쓰지 않는다. 방장이 바꿨는지 그 사람이 다르게 냈는지 모른다.
        // 대신 낸 값으로 카드가 열리지 않는데 이것으로는 열리면 쓴다.
        if (told) {
          if (
            this.heardFrom(ctx, `${slot}:${of}`) === STAND_IN &&
            ctx.ledger.open(slot, ctx.devices) === null &&
            ctx.ledger.opensWith(slot, ctx.devices, of, key)
          ) {
            this.publish(ctx, slot, of, key, source);
            slots.push(slot);
          }
          continue;
        }
        // 본인에게 직접 받은 두 값이 다르다.
        if (own && this.heardFrom(ctx, `${slot}:${of}`) === OWN) {
          const heardOn = ctx.heardOn.get(`${slot}:${of}`);
          if (of === 0 && hostChanged(heardOn, link)) this.stopUndone(ctx);
          else this.reportDifferent(ctx, slot, from);
        } else
          void this.queue(() =>
            this.settleKeys(
              ctx,
              slot,
              of,
              key,
              source,
              records.find((r) => r.keys.some(([s]) => s === slot)),
              link,
            ),
          );
        continue;
      }
      if (known === undefined && of !== from) {
        this.hold(ctx, slot, {
          of,
          key,
          source,
          rec: records.find((r) => r.keys.some(([s]) => s === slot)),
        });
        held.push(slot);
        continue;
      }
      this.use(ctx, slot, of, key, source);
      if (own && of === 0) ctx.heardOn.set(`${slot}:${of}`, link);
      slots.push(slot);
    }
    for (const rec of records) this.record(ctx, rec);
    for (const slot of slots) this.compareHeld(ctx, slot);
    this.openMine(ctx);
    // 맡아 두기만 했어도 알린다. 기다리는 사람이 바뀐다(`lackingShown`).
    const heard = [...slots, ...held];
    if (heard.length > 0) this.emit("keys", ctx.id, from, heard);
    this.checkOpen(ctx, heard);
  }

  /**
   * 대신 낸 여는 값을 맡아 둔다. 서로 다르면 더 믿을 만한 쪽을 앞에 두고 다른 쪽도 남긴다. 같은 값이 또 오면 앞의 것을 두고
   * 기다린 시간을 이어 센다
   */
  private hold(ctx: DealCtx, slot: number, value: HeldKey): void {
    const before = ctx.held.get(slot);
    if (before?.key === value.key) {
      const closer = value.source > before.source;
      if (closer) before.source = value.source;
      if (value.rec && (closer || !before.rec)) {
        before.rec = value.rec;
        delete before.tried;
      }
      return;
    }
    if (before && value.source < before.source) {
      before.other = value;
      return;
    }
    if (before) {
      // 같은 데서 다른 값이 또 와도 다른 데서 들은 값은 남긴다.
      const other = before.source === value.source ? before.other : undefined;
      delete before.other;
      value.other = other ?? before;
    }
    ctx.held.set(slot, value);
  }

  /** 맡아 둔 값 가운데 이 카드를 여는 것. 없으면 undefined */
  private openingOf(
    ctx: DealCtx,
    slot: number,
    held: HeldKey,
  ): HeldKey | undefined {
    return [held, held.other].find(
      (h) => h && ctx.ledger.opensWith(slot, ctx.devices, h.of, h.key),
    );
  }

  /** 맡아 둔 값이 있는데 카드 주인의 값이 왔다. 서로 다르면 증명이 맞는 쪽을 쓴다 */
  private compareHeld(ctx: DealCtx, slot: number): void {
    const held = ctx.held.get(slot);
    const known = held && ctx.ledger.keys.get(slot)?.get(held.of);
    if (!held || known === undefined) return;
    if (known === held.key) this.useHeld(ctx, slot, held);
    else if (held.source !== TOLD)
      void this.queue(() =>
        this.settleKeys(ctx, slot, held.of, held.key, held.source, held.rec),
      );
  }

  /** 맡아 둔 값을 장부에 올린다. 본인이 직접 낸 다른 값을 바꾸는데 증명이 맞으면 본인을 알린다 */
  private useHeld(ctx: DealCtx, slot: number, held: HeldKey): void {
    const { of, key, source, rec } = held;
    const known = ctx.ledger.keys.get(slot)?.get(of);
    const differs =
      known !== undefined &&
      known !== key &&
      this.heardFrom(ctx, `${slot}:${of}`) === OWN;
    ctx.held.delete(slot);
    this.use(ctx, slot, of, key, source);
    if (!rec) return;
    this.record(ctx, rec);
    if (differs)
      void this.queue(async () => {
        if (
          (await this.checkRecord(ctx, rec)) === true &&
          this.blamableFor(ctx, of, rec) !== null
        )
          this.reportStandIn(ctx, slot, of);
      });
  }

  /**
   * 맡아 둔 값으로 카드가 열리면 쓴다. 증명이 늦거나 없는 정직한 화면의 값도 이렇게 열린다. 열리지 않을 때 누가 틀렸는지 증명으로
   * 가릴 수 있으면 바로 알리고, 없으면 다른 값이 올 때까지 `KEY_WAIT_MS`만큼 기다린 뒤 알린다
   */
  private tryHeld(ctx: DealCtx, slot: number, held: HeldKey): void {
    const opening = this.openingOf(ctx, slot, held);
    if (opening) {
      this.useHeld(ctx, slot, opening);
      this.openMine(ctx);
      this.emit("keys", ctx.id, held.of, [slot]);
      return;
    }
    if (held.tried) return;
    held.tried = true;
    /** 이 값을 장부에 올리면 열리지 않는 카드로 보고 누가 틀렸는지 찾아 알린다 */
    const settle = (value: HeldKey | undefined) => {
      if (!value || ctx.held.get(slot) !== value) return;
      if (ctx.ledger.has(slot, value.of)) return;
      this.useHeld(ctx, slot, value);
      this.emit("keys", ctx.id, value.of, [slot]);
      this.checkOpen(ctx, [slot]);
    };
    void this.queue(async () => {
      const { rec } = held;
      const right = rec ? await this.checkRecord(ctx, rec) : null;
      const telling =
        right === true || (right === false && rec?.print !== undefined);
      if (telling || (await this.blame(ctx, slot)) !== null) settle(held);
      else this.clock.after(KEY_WAIT_MS, () => settle(ctx.held.get(slot)));
    });
  }

  /**
   * 넘겨받은 사람이 대신 낸 맞는 값과 본인이 낸 값이 다르다. 본인이 방장이면 그 사람에게 언제 줬는지 나는 모르니, 이 판을 하다가
   * 방장 연결이 바뀌었으면 짚지 않고 멈춘다
   */
  private reportStandIn(ctx: DealCtx, slot: number, culprit: number): void {
    if (culprit === 0 && hostChanged(ctx.link, this.hostLink()))
      this.stopUndone(ctx);
    else this.reportDifferent(ctx, slot, culprit);
  }

  private reportDifferent(ctx: DealCtx, slot: number, culprit: number): void {
    this.emit(
      "problem",
      ctx.id,
      `자리 ${slot}의 카드를 여는 값을 앞서 낸 것과 다르게 냈어요.`,
      culprit,
    );
  }

  /**
   * 한 사람의 여는 값을 서로 다른 데서 다르게 들었다. 먼저 온 쪽이나 본인이 낸 쪽이 아니라 증명이 맞는 쪽을 쓰고, 본인이 직접 낸
   * 값이 그것과 다르면 본인을 알린다. 증명으로 가릴 수 없으면 더 믿을 만한 쪽을 쓰되, 이미 카드가 열린 값은 바꾸지 않고 아무도 짚지
   * 않는다. 정직한 화면도 증명 없이 낼 때가 있다(새로고침해 섞은 덱을 아직 돌려받지 못했거나, 넘겨받은 증명이 늦을 때)
   */
  private async settleKeys(
    ctx: DealCtx,
    slot: number,
    of: number,
    key: bigint,
    source: number,
    rec: ProofRecord | undefined,
    link: string | null = null,
  ): Promise<void> {
    const keys = ctx.ledger.keys.get(slot);
    const known = keys?.get(of);
    if (known === undefined || known === key) return;
    const knownSource = this.heardFrom(ctx, `${slot}:${of}`);
    const knownRec = this.recordFor(ctx, slot, of);
    if (knownRec && (await this.checkRecord(ctx, knownRec)) === true) {
      if (source === OWN && this.blamableFor(ctx, of, knownRec) !== null)
        this.reportStandIn(ctx, slot, of);
      return;
    }
    const proven =
      rec !== undefined && (await this.checkRecord(ctx, rec)) === true;
    if (!proven) {
      const opened =
        ctx.devices.every((d) => keys?.has(d)) &&
        ctx.ledger.open(slot, ctx.devices) !== null;
      if (opened || source <= knownSource) return;
      if (source !== OWN && !ctx.ledger.opensWith(slot, ctx.devices, of, key)) {
        this.hold(ctx, slot, { of, key, source, rec });
        return;
      }
    }
    this.use(ctx, slot, of, key, source);
    if (source === OWN && of === 0) ctx.heardOn.set(`${slot}:${of}`, link);
    if (rec) this.record(ctx, rec);
    if (
      proven &&
      knownSource === OWN &&
      this.blamableFor(ctx, of, rec) !== null
    )
      this.reportStandIn(ctx, slot, of);
    this.openMine(ctx);
    this.emit("keys", ctx.id, of, [slot]);
    this.checkOpen(ctx, [slot]);
  }

  private earlyKeys: EarlyKeys[] = [];

  /**
   * 자리나 판이 생기기 전에 온 여는 값을 맡아 둔다. 덱에 있을 수 있는 자리만 맡는다. 똑같은 메시지는 직접 받은 것인지까지
   * 같을 때만 한 번 맡는다. 방장에게 들은 뒤 본인에게 직접 받은 것은 따로 남아야 직접 받은 것으로 친다
   */
  private holdKeys(
    message: EarlyKeys["message"],
    from: number,
    told: boolean,
    direct: boolean,
    link: string | null,
  ): void {
    if (!Array.isArray(message.keys)) return;
    const keys = message.keys.filter(
      (pair) =>
        Array.isArray(pair) &&
        Number.isInteger(pair[0]) &&
        pair[0] >= 0 &&
        pair[0] < MAX_DECK,
    );
    if (keys.length === 0) return;
    const held = { ...message, keys };
    const text = JSON.stringify(held);
    const chars = direct ? text.length : null;
    const again = this.earlyKeys.some(
      (e) => e.chars === chars && e.text === text,
    );
    if (again) return;
    if (chars !== null) {
      const { deal } = held;
      const kept = roomForOne(
        this.earlyKeys,
        { deal, from, chars },
        EARLY_KEYS_PER_DEAL,
      );
      if (!kept) return;
      this.earlyKeys = kept;
    }
    this.earlyKeys.push({ message: held, text, from, told, chars, link });
  }

  private pendingKeys: {
    deal: number;
    slot: number;
    from: number;
    key: bigint;
  }[] = [];

  /** 장부가 늘었거나 판이 시작되면 맡아 둔 열쇠를 다시 넣는다 */
  private replayPending(ctx: DealCtx): void {
    const waiting = this.pendingKeys.filter(
      (p) => p.deal === ctx.id && ctx.ledger.keys.has(p.slot),
    );
    this.pendingKeys = this.pendingKeys.filter((p) => !waiting.includes(p));
    for (const p of waiting) {
      this.publish(ctx, p.slot, p.from, p.key, OWN);
      this.emit("keys", ctx.id, p.from, [p.slot]);
    }
    if (waiting.length > 0)
      void this.queue(async () => {
        await this.checkHanded(
          ctx,
          waiting.map((p) => p.slot),
        );
        this.openMine(ctx);
      });
    this.checkOpen(
      ctx,
      waiting.map((p) => p.slot),
    );
    const early = this.earlyKeys.filter(
      ({ message }) =>
        message.deal === ctx.id &&
        message.keys.some(([slot]) => ctx.ledger.keys.has(slot)),
    );
    this.earlyKeys = this.earlyKeys.filter((e) => !early.includes(e));
    for (const { message, from, told, chars, link } of early)
      this.onKeys(message, from, told, chars !== null, link);
  }

  /** 내 자리 중 다른 기기 열쇠가 모두 모인 것을 연다 */
  private openMine(ctx: DealCtx): void {
    this.replayPendingOnce(ctx);
    let opened = false;
    for (const [slot, device] of ctx.owners) {
      if (device !== this.id || ctx.mine.has(slot)) continue;
      const cipher = ctx.ledger.deck[slot];
      if (cipher === undefined) continue;
      const known = ctx.ledger.keys.get(slot);
      const others = ctx.devices.filter((d) => d !== this.id);
      if (!known || others.some((d) => !known.has(d))) continue;
      const card = ctx.party.receive(
        slot,
        cipher,
        others.map((d) => known.get(d) as bigint),
      );
      if (card === null) {
        // 넘겨받은 열쇠의 증명은 뒤따라 온다. 오면 다시 열어 보고 그때 탓한다.
        const handed = ctx.handed.get(slot);
        if (handed && !handed.proof && !handed.refused) continue;
        this.report(
          ctx,
          slot,
          `내 자리 ${subj(String(slot))} 카드로 열리지 않아요.`,
        );
        continue;
      }
      ctx.mine.set(slot, card);
      opened = true;
    }
    if (opened) {
      this.emit("cards", ctx.id, ctx.mine);
      this.startDeferredProofs(ctx);
    }
  }

  private replaying = false;
  private replayPendingOnce(ctx: DealCtx): void {
    if (this.replaying) return;
    this.replaying = true;
    try {
      this.replayPending(ctx);
    } finally {
      this.replaying = false;
    }
  }

  /** 자리가 속한 사슬(0: 처음 나누기, 1: 다시 나누기). 아직 장부에 없으면 null */
  private roundOf(ctx: DealCtx, slot: number): number | null {
    if (slot < 0 || slot >= ctx.ledger.deck.length) return null;
    return slot < ctx.initial.length ? 0 : 1;
  }

  /**
   * 그 기기가 그 사슬에서 다시 잠근 자리들의 증명 문장. 잠그기 전·뒤 값은 공개된 사슬 결과에서 꺼낸다.
   * 사슬이나 V가 없으면 null(확인할 수 없다)
   */
  private statement(
    ctx: DealCtx,
    device: number,
    round: number,
    keys: readonly [number, bigint][],
  ): KeyStatement | null {
    const relocked = this.relockOf(ctx, device, round);
    if (!relocked) return null;
    const { v, input, output } = relocked;
    const base = round === 0 ? 0 : ctx.initial.length;
    const items: KeyStatement["items"][number][] = [];
    for (const [slot, key] of keys) {
      const i = input[slot - base];
      const o = output[slot - base];
      if (i === undefined || o === undefined) return null;
      items.push({ slot, input: i, output: o, key });
    }
    return { device, v, items };
  }

  /** 내가 가진, 그 기기가 다시 잠글 때 받은 덱과 넘긴 덱, V. 하나라도 없으면 null */
  private relockOf(
    ctx: DealCtx,
    device: number,
    round: number,
  ): { v: bigint; input: bigint[]; output: bigint[] } | null {
    const index = ctx.devices.indexOf(device);
    const stage = round === 0 ? "relock" : "poolRelock";
    const before = this.beforeOf(ctx, round, stage, index);
    const v = ctx.commitments.get(commitmentKey(round, stage, index));
    const input = before === null ? undefined : ctx.chains.get(before);
    const output = ctx.chains.get(`${round}:${stage}:${index}`);
    return v !== undefined && input && output ? { v, input, output } : null;
  }

  /** 그 기기의 여는 값 증명을 확인할 때 내가 쓰는 덱과 V의 지문. 덱을 아직 모르면 null */
  private async relockPrint(
    ctx: DealCtx,
    device: number,
    round: number,
  ): Promise<string | null> {
    const relocked = this.relockOf(ctx, device, round);
    if (!relocked) return null;
    const { v, input, output } = relocked;
    const digest = await hash([
      "relock",
      round,
      device,
      v,
      input.length,
      ...input,
      ...output,
    ]);
    return digest.toString(16);
  }

  /** 내 열쇠들의 증명. 사슬마다 하나 */
  private async prove(
    ctx: DealCtx,
    slots: readonly number[],
  ): Promise<{ round: number; proof: KeyProof }[]> {
    const out: { round: number; proof: KeyProof }[] = [];
    for (const round of [0, 1]) {
      const keys: [number, bigint][] = slots
        .filter((s) => this.roundOf(ctx, s) === round)
        .map((s) => [s, ctx.party.revealKey(s, "audit")]);
      if (keys.length === 0) continue;
      const st = this.statement(ctx, this.id, round, keys);
      const passes =
        round === 0 ? RELOCK_PASSES.relock : RELOCK_PASSES.poolRelock;
      if (!st || !passes) continue;
      const stage = round === 0 ? "relock" : "poolRelock";
      const u = ctx.party.unlockOf(passes);
      if (await this.mayProve(ctx, round, stage))
        out.push({ round, proof: await proveKeys(this.g, st, u) });
    }
    return out;
  }

  /** 이 차례의 열쇠 증명을 내도 되나: 내가 그 차례에 계산한 덱 그대로일 때만 낸다 */
  private mayProve(
    ctx: DealCtx,
    round: number,
    stage: Stage,
  ): Promise<boolean> {
    const key = `${round}:${stage}:${ctx.devices.indexOf(this.id)}`;
    return this.checkStep(ctx, key);
  }

  /** 장부에 있는 열쇠의 증명만 남겨 둔다(바로 확인하지는 않는다) */
  private record(ctx: DealCtx, rec: ProofRecord): void {
    const { device, told } = rec;
    for (const [slot, key] of rec.keys) {
      if (ctx.ledger.keys.get(slot)?.get(device) !== key) continue;
      // 넘겨받은 열쇠를 대신 공개한 것보다 그 열쇠 주인이 직접 낸 증명을 먼저 본다.
      const before = this.recordFor(ctx, slot, device);
      if (before && before.sender === before.device && (told || !before.told))
        continue;
      ctx.proofs.set(`${slot}:${device}`, rec);
    }
  }

  /** 지금 장부에 있는 이 기기 열쇠의 증명. 장부의 열쇠가 바뀌었으면 앞 열쇠의 증명은 쓰지 않는다 */
  private recordFor(
    ctx: DealCtx,
    slot: number,
    device: number,
  ): ProofRecord | undefined {
    const known = ctx.ledger.keys.get(slot)?.get(device);
    const rec = ctx.proofs.get(`${slot}:${device}`);
    return rec?.keys.some(([s, key]) => s === slot && key === known)
      ? rec
      : undefined;
  }

  /** 증명이 맞는가. 다시 잠근 덱을 아직 몰라 확인할 수 없으면 null이고, 덱이 온 뒤에 다시 본다 */
  private async checkRecord(
    ctx: DealCtx,
    rec: ProofRecord,
  ): Promise<boolean | null> {
    const st = this.statement(ctx, rec.device, rec.round, rec.keys);
    if (!st) return null;
    rec.checked ??= verifyKeys(this.g, st, rec.proof);
    return rec.checked;
  }

  /** 이 증명을 확인한 결과로 `culprit`을 짚어도 되면 그 기기. 확인에는 열쇠 주인이 다시 잠글 때 받은 덱과 넘긴 덱을 쓴다 */
  private blamableFor(
    ctx: DealCtx,
    culprit: number,
    { round, device }: ProofRecord,
  ): number | null {
    return this.blamable(
      ctx,
      culprit,
      this.chainsOf(ctx, round, round === 0 ? "relock" : "poolRelock", device),
    );
  }

  /** 받은 열쇠 메시지에 실린 증명 */
  private recordsOf(
    ctx: DealCtx,
    message: Extract<FairWire, { k: "keys" }>,
    from: number,
    told: boolean,
  ): ProofRecord[] {
    if (!Array.isArray(message.proofs)) return [];
    const out: ProofRecord[] = [];
    const device = typeof message.of === "number" ? message.of : from;
    for (const { round, proof } of message.proofs) {
      if (round !== 0 && round !== 1) continue;
      const keys: [number, bigint][] = [];
      for (const [slot, hex] of message.keys) {
        if (this.roundOf(ctx, slot) !== round) continue;
        try {
          keys.push([slot, BigInt(`0x${hex}`)]);
        } catch {}
      }
      if (keys.length > 0)
        out.push({
          device,
          sender: from,
          round,
          keys,
          proof,
          told,
          ...(typeof message.in === "string" ? { print: message.in } : {}),
        });
    }
    return out;
  }

  /** 모두의 열쇠가 모인 자리가 카드로 열리지 않으면 누가 틀렸는지 찾아 알린다 */
  private checkOpen(ctx: DealCtx, slots: readonly number[]): void {
    for (const slot of new Set(slots)) {
      const known = ctx.ledger.keys.get(slot);
      if (!known) continue;
      const held = ctx.held.get(slot);
      if (held && ctx.devices.every((d) => d === held.of || known.has(d))) {
        if (!known.has(held.of)) {
          this.tryHeld(ctx, slot, held);
          continue;
        }
        // 카드 주인의 값이라고 들은 것으로 열리지 않으면 맡아 둔 값으로 열어 본다.
        if (
          ctx.ledger.open(slot, ctx.devices) === null &&
          this.openingOf(ctx, slot, held)
        ) {
          this.tryHeld(ctx, slot, held);
          continue;
        }
      }
      if (ctx.devices.some((d) => !known.has(d))) continue;
      if (ctx.ledger.open(slot, ctx.devices) === null)
        this.report(
          ctx,
          slot,
          `자리 ${subj(String(slot))} 카드로 열리지 않아요.`,
        );
    }
  }

  /**
   * 카드가 열리지 않는다: 남이 공개한 그 자리 열쇠의 증명을 확인한다. 틀린 증명이 있으면 그 기기를,
   * 모두 맞으면(섞기 단계를 조작했거나 증명이 없다) 누군지 모른다고 알린다
   */
  private report(ctx: DealCtx, slot: number, what: string): void {
    if (ctx.blamed.has(slot)) return;
    ctx.blamed.add(slot);
    void this.queue(async () => {
      const culprit = await this.blame(ctx, slot);
      if (culprit !== null) {
        this.emit(
          "problem",
          ctx.id,
          `${what}: 카드를 여는 값이 카드를 잠글 때 쓴 값과 달라요.`,
          culprit,
        );
        return;
      }
      // 열쇠 증명이 모두 맞으면 섞는 단계를 본다. 섞기 증명이 끝나기를 기다릴 수 있어 판은 바로 멈추고
      // 작업 줄 밖에서 찾아 확정 알림을 보낸다.
      this.emit(
        "problem",
        ctx.id,
        `${what}: 누가 했는지 섞기 증명으로 확인하는 중`,
        null,
        true,
      );
      this.chainCulprit(ctx, (chain) =>
        this.emit(
          "problem",
          ctx.id,
          chain
            ? `${what}: ${chain.reason}`
            : `${what}: 누가 했는지 가리지 못했어요.`,
          chain?.device ?? null,
        ),
      );
    });
  }

  /** 그 자리 열쇠 증명이 틀린 기기. 남이 대신 공개한 열쇠가 틀렸으면 대신 공개한 기기를 탓한다 */
  private async blame(ctx: DealCtx, slot: number): Promise<number | null> {
    for (const device of ctx.devices) {
      if (device === this.id) continue;
      const rec = this.recordFor(ctx, slot, device);
      // 방장이 전해 준 열쇠가 틀렸으면 방장이 바꿨는지 그 사람이 틀리게 냈는지 가릴 수 없다.
      if (!rec || rec.told) continue;
      if ((await this.checkRecord(ctx, rec)) !== false) continue;
      if (rec.sender !== device) {
        // 대신 낸 사람은 증명을 제가 가진 덱으로 확인하고 옮겨 실었다. 그 덱이 내 것과 같을 때만 그 사람의 잘못이다. 지문이
        // 없으면 같은지 알 수 없어 짚지 않는다.
        if (rec.print === undefined) continue;
        if (rec.print !== (await this.relockPrint(ctx, device, rec.round))) {
          this.reportSplit(ctx);
          return null;
        }
      }
      const culprit = this.blamableFor(ctx, rec.sender, rec);
      if (culprit !== null) return culprit;
    }
    return null;
  }

  /* ---------- 섞기 증명(shuffle-proof.ts) ---------- */

  private shuffleState(
    ctx: DealCtx,
    round: number,
    stage: "shuffle" | "poolShuffle",
  ): ShuffleState {
    const key = `${round}:${stage}`;
    let state = ctx.shuffles.get(key);
    if (!state) {
      state = {
        round,
        stage,
        nc: new Map(),
        commits: new Map(),
        nonces: new Map(),
        answers: new Map(),
        ncs: new Map(),
        bits: null,
        checked: new Map(),
        work: null,
        due: false,
        proving: false,
        mixedHere: false,
        pledged: false,
        sentNonce: false,
        sentAnswer: false,
        timedOut: false,
      };
      ctx.shuffles.set(key, state);
    }
    return state;
  }

  private label(
    ctx: DealCtx,
    state: ShuffleState,
    device: number,
  ): ShuffleLabel {
    return { device, deal: ctx.id, round: state.round, stage: state.stage };
  }

  /** 그 기기가 그 단계에서 받은 덱과 넘긴 덱 */
  private shuffleIO(
    ctx: DealCtx,
    state: ShuffleState,
    device: number,
  ): { input: bigint[]; output: bigint[] } | null {
    const index = ctx.devices.indexOf(device);
    const stages = this.stagesOf(state.round);
    const si = stages.indexOf(state.stage);
    if (index < 0 || si < 0) return null;
    const input = this.inputOf(ctx, state.round, stages, si, index);
    const output = ctx.chains.get(`${state.round}:${state.stage}:${index}`);
    return input && output ? { input, output } : null;
  }

  /**
   * 내 섞기 증명을 언제 만들지 정한다. 증명은 크고 무거워(휴대폰에서 1초 넘게 계산하고 약속이 약 150KB)
   * 바로 보내면 나눠 주기에 필요한 메시지가 그 뒤에 줄을 선다. 이미 공개한 섞기 결과에 대한 증명이라
   * 늦게 내도 속일 여지가 없으니, 내 카드가 열린 뒤(사람들이 고민하는 동안) 만든다.
   * 부정으로 내 카드가 안 열려도 내 증명은 나가야 하므로(모두의 증명이 모여야 누가 했는지 찾고, 둘뿐이면 내지 않은 내가
   * 범인으로 몰린다) 정한 시간 뒤에는 그냥 만든다.
   */
  private scheduleShuffleProof(ctx: DealCtx, state: ShuffleState): void {
    if (ctx.mine.size > 0) {
      this.startShuffleProof(ctx, state);
      return;
    }
    ctx.deferredProofs.add(state);
    this.clock.after(PROOF_DEFER_MS, () => this.startDeferredProofs(ctx));
  }

  private startDeferredProofs(ctx: DealCtx): void {
    for (const state of ctx.deferredProofs) this.startShuffleProof(ctx, state);
    ctx.deferredProofs.clear();
  }

  /** 내 섞기의 약속을 만들어 보낸다(판 진행 줄 밖에서 계산한다) */
  private startShuffleProof(ctx: DealCtx, state: ShuffleState): void {
    if (state.proving) return;
    const e = ctx.party.passKey(state.stage);
    const io = this.shuffleIO(ctx, state, this.id);
    if (e === null || !io) return;
    const { round, stage } = state;
    // 섞은 덱을 받으면 그 사람의 `nc`도 정해진다. 싣지 않고 보냈으면 빈 글로 둔다.
    state.due = !ctx.devices.every((_, i) =>
      ctx.chains.has(`${round}:${stage}:${i}`),
    );
    if (state.due) return;
    const nonceCommits = ctx.devices.map((d) => state.nc.get(d) ?? "");
    state.proving = true;
    const proving = (async () => {
      const key = `${round}:${stage}:${ctx.devices.indexOf(this.id)}`;
      if (!(await this.checkStep(ctx, key))) return;
      const started = Date.now();
      const work = await commitShuffle(
        this.g,
        this.label(ctx, state, this.id),
        io.input,
        e,
        await proofBind({ devices: ctx.devices, nonceCommits, ...io }),
      );
      this.emit("timing", ctx.id, "proof", Date.now() - started, state.stage);
      state.work = work;
      state.commits.set(this.id, work.commit);
      this.send({
        t: "fp",
        k: "sproof",
        deal: ctx.id,
        from: this.id,
        round: state.round,
        stage: state.stage,
        commit: work.commit,
      });
      await this.queue(() => this.stepShuffle(ctx, state));
    })().catch(() => {
      // 증명을 만들 수 없으면 보내지 않는다. 남들은 정한 시간까지만 기다린다.
    });
    this.track(proving);
  }

  private async onShuffleProof(
    ctx: DealCtx,
    message: Extract<FairWire, { k: "sproof" }>,
    from: number,
    told: boolean,
  ): Promise<void> {
    if (message.stage !== "shuffle" && message.stage !== "poolShuffle") return;
    const { round, stage, commit, nonce, answers } = message;
    const state = this.shuffleState(ctx, round, stage);
    const keep = <T>(part: string, proofs: Map<number, T>, proof: T) =>
      this.keepProof(
        ctx,
        proofs,
        proofId(round, stage, from, part),
        proof,
        from,
        told,
      );
    if (commit) keep("commit", state.commits, commit);
    if (typeof nonce === "string") keep("nonce", state.nonces, nonce);
    if (Array.isArray(answers)) {
      // 지문은 본인에게 직접 받은 것만 쓴다. 방장에게 전해 받은 같은 응답을 확인하는 중일 수 있어, 전해 받았다는 표시는
      // 지문을 견준 뒤에 지운다(`keep`).
      if (typeof message.ncs === "string" && !told && !state.ncs.has(from)) {
        state.ncs.set(from, message.ncs);
        this.printing.add(from);
        if (state.bits !== null) await this.compareNonces(ctx, state, from);
      }
      keep("answers", state.answers, answers);
    }
    await this.stepShuffle(ctx, state);
  }

  /**
   * 섞기 증명을 한 걸음씩: 모두의 약속이 모이면 내 nonce 공개 → 모두의 nonce가 모이면 도전값 →
   * 내 응답 → 남의 응답 확인. 틀린 응답이면 그 기기를 바로 알린다
   */
  private async stepShuffle(ctx: DealCtx, state: ShuffleState): Promise<void> {
    if (ctx.undone) return;
    const e = ctx.party.passKey(state.stage);
    const all = (map: Map<number, unknown>) =>
      ctx.devices.every((d) => map.has(d));
    if (
      !state.pledged &&
      all(state.nc) &&
      ctx.devices.every((d) => d === this.id || state.commits.has(d))
    ) {
      if (!(await this.keepPledged(ctx, state))) return;
      state.pledged = true;
    }
    // 모두가 약속한 뒤에야 nonce를 공개한다(도전값을 보고 약속을 고르지 못하게).
    if (
      !state.sentNonce &&
      state.work &&
      e !== null &&
      all(state.commits) &&
      all(state.nc)
    ) {
      state.sentNonce = true;
      const nonce = await shuffleNonce(e, this.label(ctx, state, this.id));
      state.nonces.set(this.id, nonce);
      this.send({
        t: "fp",
        k: "sproof",
        deal: ctx.id,
        from: this.id,
        round: state.round,
        stage: state.stage,
        nonce,
      });
      this.watch(ctx, state, "nonce");
    }
    if (state.bits === null && all(state.nonces) && all(state.nc)) {
      const nonces: string[] = [];
      for (const d of ctx.devices) {
        const nonce = state.nonces.get(d) as string;
        if ((await nonceCommit(nonce)) !== state.nc.get(d)) {
          this.emit(
            "problem",
            ctx.id,
            "섞을 때 건 값과 다른 nonce를 공개했어요(섞기 증명).",
            this.blamable(
              ctx,
              d,
              [`${state.round}:${state.stage}:${ctx.devices.indexOf(d)}`],
              ctx.toldProofs.has(proofId(state.round, state.stage, d, "nonce")),
            ),
          );
          return;
        }
        nonces.push(nonce);
      }
      state.bits = await challengeBits(
        { deal: ctx.id, round: state.round, stage: state.stage },
        nonces,
        [],
      );
      this.clock.after(this.proofTimeoutMs, () => {
        // 응답이 늦은 것만으로는 탓하지 않는다(다른 앱으로 넘어가 탭이 느려진 정직한 사람일 수 있다).
        state.timedOut = true;
        this.wakeProofWaiters();
      });
    }
    const bits = state.bits;
    if (bits === null) return;
    if (!state.sentAnswer && state.work && e !== null) {
      const io = this.shuffleIO(ctx, state, this.id);
      if (io) {
        state.sentAnswer = true;
        const work = state.work;
        const ncs = await this.noncesPrint(ctx, state);
        const answering = (async () => {
          const started = Date.now();
          const answers = await answerShuffle(
            this.g,
            this.label(ctx, state, this.id),
            io.input,
            io.output,
            e,
            work,
            bits,
          );
          this.emit(
            "timing",
            ctx.id,
            "answer",
            Date.now() - started,
            state.stage,
          );
          state.answers.set(this.id, answers);
          this.send({
            t: "fp",
            k: "sproof",
            deal: ctx.id,
            from: this.id,
            round: state.round,
            stage: state.stage,
            answers,
            ncs,
          });
        })().catch((error: unknown) => {
          // 섞은 것이 아닌 덱으로는 응답을 만들 수 없다. 이 탭에서 섞었는데도 그러면 빈 응답을 내, 남들이 틀린 증명으로 알게
          // 한다. 정직하게 섞은 기기에는 생기지 않는다. 새로고침한 뒤 돌려받은 덱은 내가 섞은 것과 다를 수 있고, 그 밖의
          // 오류는 섞기 탓이 아니니 그때는 내지 않는다.
          if (error instanceof ShuffleMismatch && state.mixedHere)
            this.send({
              t: "fp",
              k: "sproof",
              deal: ctx.id,
              from: this.id,
              round: state.round,
              stage: state.stage,
              answers: [],
              ncs,
            });
        });
        this.track(answering);
      }
    }
    for (const d of ctx.devices) {
      if (d === this.id) continue;
      // 도전값을 정한 `nc`가 서로 다르면 정직한 응답도 내게는 틀린다. 단계의 맨 끝 차례가 낸 `nc`는 다음 단계의 덱이 와야
      // 견줄 수 있어, 응답에 실린 지문으로 확인보다 먼저 본다. 전해 받은 응답을 확인한 뒤 본인의 지문이 올 수도 있다.
      await this.compareNonces(ctx, state, d);
      if (state.checked.has(d)) continue;
      const commit = state.commits.get(d);
      const answers = state.answers.get(d);
      const io = this.shuffleIO(ctx, state, d);
      if (!commit || !answers || !io) continue;
      // 확인은 한 번에 하나씩(계산이 겹쳐 화면이 멈추지 않게).
      const check = this.checking.then(() =>
        verifyShuffle(
          this.g,
          this.label(ctx, state, d),
          io.input,
          io.output,
          commit,
          bits,
          answers,
        ).catch(() => false),
      );
      this.checking = check.then(() => undefined);
      this.track(check);
      state.checked.set(d, check);
      void check.then((ok) => {
        // 섞은 덱이 사람마다 다르다고 이미 알렸으면 더 보탤 것이 없다.
        if (!ok && !ctx.split)
          this.emit(
            "problem",
            ctx.id,
            "섞기 증명이 맞지 않아요(섞을 때 카드를 바꿨어요).",
            this.shuffleBlame(ctx, state, d),
          );
      });
    }
  }

  private checking: Promise<void> = Promise.resolve();

  /** 지금 진행 중인 판인가(가장 나중에 시작한 판) */
  private isCurrent(ctx: DealCtx): boolean {
    return Math.max(...this.deals.keys()) === ctx.id;
  }

  /**
   * 섞기 증명 단계마다 시간 제한: 약속(섞은 뒤) → nonce(모두의 약속이 모인 뒤) → 응답(도전값이 정해진 뒤).
   * 정한 시간이 지나면 기다리기를 끝낸 것으로 적는다. 바로 탓하지는 않는다(느린 정직한 기기일 수 있다).
   * 틀린 증명만 바로 짚는다
   */
  private watch(
    ctx: DealCtx,
    state: ShuffleState,
    step: "commit" | "nonce",
    /** 약속 단계: 그 기기가 섞은 덱을 받은 때부터 잰다 */
    device?: number,
  ): void {
    this.clock.after(this.proofTimeoutMs, () => {
      if (state.bits !== null || !this.isCurrent(ctx)) return;
      const map = step === "commit" ? state.commits : state.nonces;
      // nonce 단계는 모두의 약속이 모였을 때만 잰다(약속이 빠진 것은 약속 단계에서 잰다).
      if (step === "nonce" && !ctx.devices.every((d) => state.commits.has(d)))
        return;
      const missing = ctx.devices.filter(
        (d) =>
          d !== this.id &&
          !map.has(d) &&
          (device === undefined || d === device),
      );
      // 늦은 것만으로는 탓하지 않는다. 조작이 드러났을 때 더 기다리지 않게 적어 둔다(whenProofsDone).
      if (missing.length > 0) {
        state.timedOut = true;
        this.wakeProofWaiters();
      }
    });
  }

  /** 다시 나누기 바꾸기(convert)의 V = g^(1/p) */
  private convertCommitment(ctx: DealCtx): bigint | null {
    const p = ctx.party.passKey("pool");
    return p === null
      ? null
      : this.g.pow(this.g.generator, modInverse(p, this.g.q));
  }

  /**
   * 바꾸기 문장: 그 기기는 떠나는 자리 i를 I_i → O_i = I_i^(p/k_i)로 바꿨다(k_i는 그 기기의 처음 자리 열쇠).
   * O_i^k_i = I_i^p 이므로 열쇠 증명 꼴(입력 O, 출력 I, 열쇠 k, 지수 1/p)로 쓴다
   */
  private convertStatement(
    ctx: DealCtx,
    device: number,
    keyOf: (slot: number) => bigint | undefined,
  ): KeyStatement | null {
    const index = ctx.devices.indexOf(device);
    const pool = ctx.pool;
    const v = ctx.commitments.get(commitmentKey(1, "convert", index));
    if (!pool || index < 0 || v === undefined) return null;
    const input =
      index > 0
        ? ctx.chains.get(`1:convert:${index - 1}`)
        : pool.map((slot) => ctx.ledger.deck[slot] as bigint);
    const output = ctx.chains.get(`1:convert:${index}`);
    if (!input || !output) return null;
    const items: KeyStatement["items"][number][] = [];
    for (const [i, slot] of pool.entries()) {
      const key = keyOf(slot);
      const before = input[i];
      const after = output[i];
      if (key === undefined || before === undefined || after === undefined)
        return null;
      items.push({ slot, input: after, output: before, key });
    }
    // 다른 증명과 섞이지 않게 기기 번호를 크게 바꿔 해시에 넣는다.
    return { device: 900_000 + ctx.id * 10 + device, v, items };
  }

  private async proveConvert(ctx: DealCtx): Promise<KeyProof | null> {
    const p = ctx.party.passKey("pool");
    if (p === null || !ctx.pool) return null;
    const st = this.convertStatement(ctx, this.id, (slot) =>
      ctx.party.revealKey(slot, "audit"),
    );
    if (!st) return null;
    const u = modInverse(p, this.g.q);
    return (await this.mayProve(ctx, 1, "convert"))
      ? proveKeys(this.g, st, u)
      : null;
  }

  /**
   * 섞기 증명 주고받기가 끝나기를 기다리는 일(`whenProofsDone`). 조건이 바뀌는 곳(작업 줄 일 하나가 끝날 때,
   * 증명 기다리기 시간이 지날 때)에서 다시 본다
   */
  private readonly proofWaiters = new Set<() => void>();
  private wakeProofWaiters(): void {
    for (const check of [...this.proofWaiters]) check();
  }

  /**
   * 그 판의 섞기 증명 주고받기가 모두 끝나면(응답을 기다리는 시간이 지난 것까지) `run`을 부른다. 오래 걸려도
   * `proofTimeoutMs`의 두 배가 지나면 부른다. 시간은 `clock`으로 재고(시험은 ManualClock), 실제 시간으로
   * 되묻지 않는다. 증명 상태(`bits`·`checked`)는 작업 줄 안에서, `timedOut`은 시계 일에서만 바뀌므로 그때마다
   * 본다. 조건이 맞은 그 자리에서 `run`을 불러, 그 안에서 `track`한 일을 `idle()`이 놓치지 않게 한다
   */
  private whenProofsDone(ctx: DealCtx, run: () => void): void {
    const done = () =>
      [...ctx.shuffles.values()].every(
        (state) =>
          state.timedOut ||
          (state.bits !== null &&
            ctx.devices.every((d) => d === this.id || state.checked.has(d))),
      );
    if (done()) {
      run();
      return;
    }
    let cancel = () => {};
    const finish = () => {
      this.proofWaiters.delete(check);
      cancel();
      run();
    };
    const check = () => {
      if (done()) finish();
    };
    this.proofWaiters.add(check);
    cancel = this.clock.after(this.proofTimeoutMs * 2, finish);
  }

  /**
   * 섞는 단계의 범인을 찾아 `use`에 넘긴다. 섞기 증명을 주고받는 중이면 끝날 때까지(응답 기다리는 시간까지)
   * 기다린다. 찾는 계산과 `use`까지 `track`해 `idle()`이 함께 기다린다
   */
  private chainCulprit(
    ctx: DealCtx,
    use: (culprit: { device: number; reason: string } | null) => void,
  ): void {
    this.whenProofsDone(ctx, () =>
      this.track(this.findChainCulprit(ctx).then(use)),
    );
  }

  /**
   * 섞는 단계의 범인: 섞기·바꾸기 증명이 틀린 기기. 기기가 둘뿐이면 증명을 끝내지 않은 상대도. 증명 주고받기가 끝난 뒤에
   * 부른다
   */
  private async findChainCulprit(
    ctx: DealCtx,
  ): Promise<{ device: number; reason: string } | null> {
    for (const state of ctx.shuffles.values())
      for (const [d, check] of state.checked)
        if (!(await check) && this.shuffleBlame(ctx, state, d) !== null)
          return {
            device: d,
            reason: "섞기 증명이 맞지 않아요(섞을 때 카드를 바꿨어요).",
          };
    if (ctx.pool)
      for (const d of ctx.devices) {
        const proof = ctx.cproofs.get(d);
        if (d === this.id || !proof) continue;
        const st = this.convertStatement(ctx, d, (slot) =>
          ctx.ledger.keys.get(slot)?.get(d),
        );
        if (!st) continue;
        // 확인하는 사이 본인의 것이 오면 표시가 지워지니, 지금 확인할 증명과 열쇠를 전해 받았는지 먼저 본다.
        const told =
          ctx.toldProofs.has(proofId(1, "convert", d)) ||
          ctx.pool.some((slot) => ctx.told.has(`${slot}:${d}`));
        const chains = this.chainsOf(ctx, 1, "convert", d);
        const culprit = this.blamable(ctx, d, chains, told);
        if (culprit !== null && !(await verifyKeys(this.g, st, proof)))
          return {
            device: d,
            reason: "다시 섞을 카드를 바꿀 때 값을 바꿨어요(바꾸기 증명 실패).",
          };
      }
    // 아래는 「조작이 있었고 나머지는 모두 증명했다」에서 거꾸로 찾는다. 방장의 말로만 아는 것이 하나라도 있으면 조작이
    // 그것에서 나왔을 수 있어, 증명이 늦은 사람을 짚지 않는다.
    if (
      ctx.split ||
      ctx.told.size + ctx.toldChains.size + ctx.toldProofs.size > 0
    )
      return null;
    // 셋 이상이면 내게 오지 않은 증명은 그 기기가 다른 기기의 것을 받지 못했거나 둘 사이가 끊긴 탓일 수 있어 짚지 않는다.
    // 둘뿐이면 조작한 것이 내가 아니니 상대다.
    if (ctx.devices.length !== 2) return null;
    const missing = new Map<number, string>();
    for (const state of ctx.shuffles.values()) {
      // 도전값 전: 약속이 다 모였으면 nonce를 공개하지 않은 기기, 아니면 약속을 내지 않은 기기
      const allCommitted = ctx.devices.every((d) => state.commits.has(d));
      const [proved, reason] =
        state.bits !== null
          ? [state.answers, "섞기 증명 도전에 응답하지 않았어요."]
          : allCommitted
            ? [
                state.nonces,
                "섞기 증명 nonce를 공개하지 않았어요(도전값을 보고 멈췄어요).",
              ]
            : [state.commits, "섞기 증명 약속을 내지 않았어요."];
      // 아직 섞지 않은 사람은 낼 증명이 없다.
      const { round, stage } = state;
      for (const [index, d] of ctx.devices.entries())
        if (
          d !== this.id &&
          ctx.chains.has(`${round}:${stage}:${index}`) &&
          !proved.has(d) &&
          !missing.has(d)
        )
          missing.set(d, reason);
    }
    const [first] = missing;
    return first ? { device: first[0], reason: first[1] } : null;
  }

  /**
   * 판 끝에 같은 카드가 두 번 나오는 등 섞기 조작이 드러났을 때: 증명으로 누군지 찾는다. 찾은 결과를 넘기는 일은
   * `idle()`이 기다리는 일 안에서 일어나, 이 약속에 바로 붙인 `then`도 `idle()`이 끝나기 전에 불린다
   */
  shuffleCulprit(
    deal: number,
  ): Promise<{ device: number; reason: string } | null> {
    const ctx = this.deals.get(deal);
    if (!ctx || ctx.undone) return Promise.resolve(null);
    return new Promise((resolve) => this.chainCulprit(ctx, resolve));
  }
}

function isShuffleStage(stage: Stage): stage is "shuffle" | "poolShuffle" {
  return stage === "shuffle" || stage === "poolShuffle";
}

/** 기기 하나가 그 단계에서 낸 증명 하나(`DealCtx.toldProofs`) */
function proofId(
  round: number,
  stage: Stage,
  device: number,
  part = "proof",
): string {
  return `${round}:${stage}:${device}:${part}`;
}

/** 덱과 함께 적을 글의 지문 */
async function deckPrint(
  deck: readonly bigint[],
  notes: readonly (string | bigint)[] = [],
): Promise<string> {
  return (await hash(["step", deck.length, ...deck, ...notes])).toString(16);
}

/** 전에 들은 대로 판을 시작했나. 다시 섞는 자리는 그때 따로 본다(`reshuffle`) */
const sameHeard = (before: DealBegun | null, now: DealBegun): boolean =>
  before?.devices.join() === now.devices.join() &&
  before.cards.join() === now.cards.join();

const PASS_STAGES = new Map([
  ["shuffle", "0:shuffle"],
  ["pool", "1:convert"],
  ["poolShuffle", "1:poolShuffle"],
]);

/** 남긴 열쇠 가운데 덱을 보낸 차례의 것만. 보내지 않은 차례는 새 열쇠로 다시 계산한다 */
function sentKeysOnly(
  saved: PartySnapshot,
  index: number,
  deckSize: number,
): PartySnapshot {
  const sent = new Set(saved.sent);
  return {
    ...saved,
    passes: saved.passes.filter(([name]) =>
      sent.has(`${PASS_STAGES.get(name)}:${index}`),
    ),
    slotKeys: saved.slotKeys.filter(([slot]) =>
      sent.has(`${slot < deckSize ? "0:relock" : "1:poolRelock"}:${index}`),
    ),
  };
}

/** 단계별 V 자리. 다시 잠그기는 예전처럼 `${round}:${index}` */
function commitmentKey(round: number, stage: Stage, index: number): string {
  return stage === "convert"
    ? `${round}:convert:${index}`
    : `${round}:${index}`;
}
