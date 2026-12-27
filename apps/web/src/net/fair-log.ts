import type { FairItem } from "./host-store";
import type { FairMessage } from "./protocol";

/** 한 사람이 한 판에 적을 수 있는 메시지 수와 글자 수. 기기가 받아 쓴 것과 물음의 답은 이 양과 상관없이 적는다 */
export const LOG_PER_DEAL = 512;
export const LOG_CHARS_PER_DEAL = 300_000;
/** 그 가운데 증명이 딸린 열쇠의 글자 수. 탭에도 저장하는데, 탭의 저장소는 모든 판이 함께 쓴다 */
export const STORE_CHARS_PER_DEAL = 100_000;
/** 답 하나의 글자 수 */
export const ANSWER_CHARS = 1_000;
/** 아직 시작하지 않은 판의 것을 한 사람마다 맡아 두는 판 수 */
export const LOG_WAITING_DEALS = 8;
/** 섞기 증명 약속은 커서 한 사람 것은 뒤의 두 판까지만 둔다 */
const COMMIT_DEALS = 2;

type Used = Extract<FairMessage, { k: "chain" | "keys" | "cproof" }>;
type Keys = Extract<FairMessage, { k: "keys" }>;
type Proof = Extract<FairMessage, { k: "sproof" }>;
/** `stored`는 `chars` 가운데 탭에 저장한 글자 수 */
type Size = { count: number; chars: number; stored: number };

/**
 * 방장이 참가자에게 받는 대로 적는 메시지. 열쇠는 딸려 온 증명까지 남기려고 적는다. 넘긴 카드 열쇠(`handover`)는 받는 사람만
 * 봐야 해서 적지 않는다
 */
const KINDS: ReadonlySet<string> = new Set(["keys", "sproof", "answer"]);

/**
 * 판의 카드를 다시 여는 데 필요한 메시지: 섞은 덱, 카드 열쇠, 다시 나눌 때의 바꾸기 증명. 방장의 기기가 받아 쓴 것은 언제나 적고
 * 저장한다(`keepUsed`)
 */
export const REOPENS: ReadonlySet<string> = new Set([
  "chain",
  "keys",
  "cproof",
]);

const STAGES: ReadonlySet<unknown> = new Set(["shuffle", "poolShuffle"]);

/** 멘탈 포커 메시지가 속한 판(원카드 다시 섞기 알림도 `deal`을 싣는다) */
export function fairDealOf(message: FairMessage): number {
  const m = message as { deal?: number; query?: { deal?: number } };
  return m.deal ?? m.query?.deal ?? 0;
}

const isCommit = (message: FairMessage): message is Proof =>
  message.k === "sproof" && !!message.commit;

const sizeOf = (message: FairMessage) => JSON.stringify(message).length;

/**
 * 방장이 적어 두는 멘탈 포커 메시지. 다시 들어온 참가자에게 다시 보내고 탭에도 저장하므로, 참가자가 보낸 것은 방장이 시작한
 * 판에서 쓰는 것만 사람마다 정한 양까지 적는다. 적지 않은 것도 방장의 기기는 받는다
 */
export class FairLog {
  /** 적은 차례대로 */
  private readonly log: FairItem[] = [];
  private readonly seen = new Set<string>();
  /** 자리와 판마다 적은 양 */
  private readonly sizes = new Map<string, Size>();
  /** 자리·판·카드마다 적은 열쇠. 값은 함께 온 증명이 쓴 덱의 지문이고, 증명이 없었으면 null이다 */
  private readonly keys = new Map<string, string | null>();
  /** 방장이 낸 물음과 그 판 */
  private readonly asked = new Map<string, number>();
  private readonly answered = new Set<string>();
  /** 방장이 아직 시작하지 않은 판의 것. 새로고침한 방장은 다시 나눈 판을 조금 뒤에 시작한다 */
  private waiting: (FairItem & { deal: number })[] = [];
  /** 진행 중인 판의 섞기 증명 약속(중간 덱 16벌, 수백 KB). 저장하지 않고 다시 들어온 기기에게만 보낸다 */
  private readonly proofs = new Map<string, FairItem & { message: Proof }>();

  constructor(
    /** 방장이 시작한 판인가 */
    private readonly started: (deal: number) => boolean,
    /** 새로 적은 것 가운데 탭에 저장할 것 */
    private readonly store: (deal: number, item: FairItem) => void,
  ) {}

  /** 다시 들어온 참가자에게 보낼 것 */
  get items(): readonly FairItem[] {
    return [...this.log, ...this.held(false)];
  }

  /** 그 가운데 크기가 커서 따로 보내는 섞기 증명 약속 */
  get commits(): readonly FairItem[] {
    return [...this.proofs.values(), ...this.held(true)];
  }

  private held(commit: boolean): FairItem[] {
    return this.waiting
      .filter(({ message }) => isCommit(message) === commit)
      .map(({ from, message }) => ({ from, message }));
  }

  /** 방장 자신이 보낸 것과, 새로고침하기 전에 저장해 둔 것. 가리지 않고 적는다 */
  keep(from: number, message: FairMessage): void {
    if (isCommit(message)) {
      this.keepCommit(from, message);
      return;
    }
    if (message.k === "query") this.asked.set(message.id, fairDealOf(message));
    if (message.k === "keys") this.freshKeys(from, message);
    const deal = fairDealOf(message);
    if (this.write(from, deal, message) && message.k !== "chain")
      this.count(from, deal, message);
  }

  /**
   * 방장의 기기가 받아 쓴 덱·열쇠·바꾸기 증명. 덱은 차례마다, 열쇠는 자리마다, 증명은 기기마다 하나라 다른 메시지의 양과 상관없이
   * 적고 저장한다
   */
  keepUsed(from: number, message: Used): void {
    // 받은 그대로 증명과 함께 적은 열쇠는 또 적지 않는다.
    if (message.k === "keys" && !this.freshKeys(from, message)) return;
    this.write(from, message.deal, message);
  }

  /** 참가자가 보낸 것 */
  receive(from: number, message: FairMessage): void {
    if (!KINDS.has(message.k)) return;
    if ((message as { from?: unknown }).from !== from) return;
    const deal =
      message.k === "answer" ? this.asked.get(message.id) : fairDealOf(message);
    if (deal === undefined || !Number.isInteger(deal)) return;
    if (this.started(deal)) this.record(from, deal, message);
    else this.wait(from, deal, message);
  }

  /** 방장이 이 판을 시작했다. 맡아 둔 것을 온 차례대로 적는다 */
  begin(deal: number): void {
    const now = this.waiting.filter((e) => e.deal === deal);
    this.waiting = this.waiting.filter((e) => e.deal !== deal);
    for (const { from, message } of now) this.record(from, deal, message);
  }

  clear(): void {
    this.log.length = 0;
    this.waiting = [];
    this.seen.clear();
    this.sizes.clear();
    this.keys.clear();
    this.asked.clear();
    this.answered.clear();
    this.proofs.clear();
  }

  private record(from: number, deal: number, message: FairMessage): void {
    if (isCommit(message)) {
      const { round, stage } = message;
      if ((round === 0 || round === 1) && STAGES.has(stage))
        if (sizeOf(message) <= LOG_CHARS_PER_DEAL)
          this.keepCommit(from, message);
      return;
    }
    if (message.k === "answer") {
      // 방장이 낸 물음마다 한 사람에게 하나뿐이다.
      const key = `${from}:${message.id}`;
      if (this.answered.has(key) || sizeOf(message) > ANSWER_CHARS) return;
      this.answered.add(key);
      this.write(from, deal, message, false);
      return;
    }
    const size = this.sizeAt(from, deal);
    const length = sizeOf(message);
    if (size.count >= LOG_PER_DEAL || size.chars + length > LOG_CHARS_PER_DEAL)
      return;
    const stores = message.k === "keys";
    if (stores) {
      if (size.stored + length > STORE_CHARS_PER_DEAL) return;
      if (!this.freshKeys(from, message)) return;
    }
    if (this.write(from, deal, message, stores))
      this.count(from, deal, message, stores);
  }

  private count(
    from: number,
    deal: number,
    message: FairMessage,
    stored = true,
  ): void {
    const size = this.sizeAt(from, deal);
    const length = sizeOf(message);
    size.count += 1;
    size.chars += length;
    if (stored) size.stored += length;
  }

  private wait(from: number, deal: number, message: FairMessage): void {
    const mine = this.waiting.filter((e) => e.from === from);
    const same = mine.filter((e) => e.deal === deal);
    const chars = same.reduce((sum, e) => sum + sizeOf(e.message), 0);
    if (
      new Set(mine.map((e) => e.deal)).add(deal).size <= LOG_WAITING_DEALS &&
      same.length < LOG_PER_DEAL &&
      chars + sizeOf(message) <= LOG_CHARS_PER_DEAL
    )
      this.waiting.push({ from, message, deal });
  }

  private write(
    from: number,
    deal: number,
    message: FairMessage,
    stores = true,
  ): boolean {
    const key = JSON.stringify([from, message]);
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    const item = { from, message };
    this.log.push(item);
    if (stores) this.store(deal, item);
    return true;
  }

  private sizeAt(from: number, deal: number): Size {
    const key = `${from}:${deal}`;
    const size = this.sizes.get(key) ?? { count: 0, chars: 0, stored: 0 };
    this.sizes.set(key, size);
    return size;
  }

  /**
   * 새로 적을 열쇠가 있나. 새로고침한 참가자는 같은 열쇠에 증명만 새로 만들어 다시 보낸다. 증명 하나가 메시지의 열쇠 모두를
   * 덮으므로 하나라도 새것이면 통째로 적는다. 모양이 다르면 받는 기기가 알리게 적는다
   */
  private freshKeys(from: number, message: Keys): boolean {
    const { deal, of, keys, proofs } = message;
    if (!Array.isArray(keys)) return true;
    const print = proofs ? (message.in ?? "") : null;
    let fresh = false;
    for (const entry of keys) {
      const at = JSON.stringify([from, deal, of ?? from, entry]);
      const known = this.keys.get(at);
      if (known !== undefined && (print === null || print === known)) continue;
      fresh = true;
      this.keys.set(at, print);
    }
    return fresh;
  }

  private keepCommit(from: number, message: Proof): void {
    const { deal, round, stage } = message;
    // 다시 들어온 기기가 nonce를 공개하려면 남의 약속이 있어야 한다. 새 판의 약속이 오면 앞 판 것은 지운다.
    for (const [key, kept] of this.proofs)
      if (kept.message.deal < deal) this.proofs.delete(key);
    this.proofs.set(`${from}:${deal}:${round}:${stage}`, { from, message });
    const mine = [...this.proofs].filter(([, kept]) => kept.from === from);
    const deals = new Set(mine.map(([, kept]) => kept.message.deal));
    if (deals.size <= COMMIT_DEALS) return;
    const oldest = Math.min(...deals);
    for (const [key, kept] of mine)
      if (kept.message.deal === oldest) this.proofs.delete(key);
  }
}
