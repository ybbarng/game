import { PRINT_CHARS, textPrint } from "./text-print";

/** `part`의 항목이 `whole`에 차례대로 모두 있나(사이에 다른 것이 있어도 된다) */
function inOrder(part: readonly string[], whole: readonly string[]): boolean {
  let found = 0;
  for (const text of whole) if (text === part[found]) found++;
  return found === part.length;
}

/**
 * 방장이 알린 걸음마다의 사건. 방장은 다시 이어지면 지난 걸음과 지금 화면부터 보내고, 그 뒤의 걸음을 이어 보낸다. 이미
 * 처리한 걸음과 글자까지 같으면 또 처리하지 않는다. 한 번이라도 다르면 이 기기는 멈추고(`UndoneWatch`) 더 처리하지 않는다
 */
export class HeardSteps {
  private readonly texts: string[] = [];
  /** 걸음마다의 지문. 새로고침하기 전에 들은 것은 이것만 안다 */
  private readonly prints: string[] = [];
  /** 처리한 걸음 수(첫 화면 포함) */
  private handled = 0;
  /** 방장이 지금까지 알린 걸음 수 */
  private told = 0;
  private differs = false;
  private keptSteps: number | null = null;
  private standingSteps = Number.POSITIVE_INFINITY;
  private heardSteps = 0;
  private lostSteps = false;
  /** 지금 방장 연결에서 끊김 없이 들은 걸음. 첫 걸음은 첫 화면에 다른 꼴로 실려 와 뺀다 */
  private unbroken: string[] = [];
  private hostRewrote = false;
  /** 새로고침하기 전에 들은 걸음과 지금 방장이 보낸 지난 걸음을 견줘 짚어도 되나. 처음 받을 때 한 번 견준다 */
  private checksPrints = false;
  private oneLink = true;

  constructor(
    /** 견줄 글자. 정직한 방에서도 다시 이어지면 달라지는 칸은 뺀다 */
    private readonly textOf: (events: unknown) => string = JSON.stringify,
  ) {}

  /**
   * 새로고침하기 전에 들은 걸음의 지문(`printed`)을 되살린다. 걸음은 처음부터 다시 처리한다. `sameHost`면 그 걸음을 모두
   * 지금 방장 연결에서 들었다
   */
  restore(printed: string, sameHost: boolean): void {
    for (let at = 0; at < printed.length; at += PRINT_CHARS)
      this.prints.push(printed.slice(at, at + PRINT_CHARS));
    this.checksPrints = sameHost;
    this.oneLink = sameHost || printed === "";
  }

  /** 들은 걸음이 모두 끊긴 적 없는 방장 연결 하나에서 왔나. 내가 새로고침한 것은 끊긴 것으로 세지 않는다 */
  get fromOneLink(): boolean {
    return this.oneLink;
  }

  /** 탭에 남길 것: 들은 걸음마다의 지문을 이은 글 */
  get printed(): string {
    for (const [i, text] of this.texts.entries())
      this.prints[i] ??= textPrint(text);
    return this.prints.join("");
  }

  /** `at`번 걸음을 전에 다르게 들었나 */
  private changedAt(at: number, text: string): boolean {
    const known = this.texts[at];
    if (known !== undefined) return known !== text;
    // 첫 걸음은 첫 화면에 다른 꼴로 실려 온다
    const print = at > 0 ? this.prints[at] : undefined;
    return print !== undefined && print !== textPrint(text);
  }

  /** 방장과 다시 이어졌다. 그 앞에서 들은 것으로는 방장을 짚지 않는다 */
  relinked(): void {
    this.unbroken = [];
    this.checksPrints = false;
    this.oneLink = false;
  }

  /** 다시 이어진 방장이 보낸 지난 걸음 가운데 아직 처리하지 않은 것 */
  past<Item extends { events: unknown }>(items: readonly Item[]): Item[] {
    const texts = items.map(({ events }) => this.textOf(events));
    const told = texts.slice(1);
    this.hostRewrote ||=
      !inOrder(this.unbroken, told) ||
      (this.checksPrints &&
        !inOrder(this.prints.slice(1), told.map(textPrint)));
    this.checksPrints = false;
    this.unbroken = told;
    // 첫 걸음은 첫 화면에 다른 꼴로 실려 온다
    const changed = texts.findIndex(
      (text, i) => i > 0 && this.changedAt(i, text),
    );
    this.differs ||= changed >= 0;
    this.standingSteps = changed < 0 ? items.length : changed;
    this.heardSteps = this.told;
    this.lostSteps =
      this.standingSteps < Math.max(this.told, this.prints.length);
    const kept = Math.min(this.standingSteps, this.told);
    if (kept < this.told)
      this.keptSteps = Math.min(kept, this.keptSteps ?? kept);
    for (const [i, text] of texts.entries()) this.texts[i] ??= text;
    const fresh = this.differs ? [] : items.slice(this.handled);
    this.told = items.length;
    this.handled = Math.max(this.handled, items.length);
    return fresh;
  }

  /** 화면과 함께 온 다음 걸음. 이미 처리했거나 전과 달라 처리하지 않을 것이면 true */
  repeats(events: unknown): boolean {
    const text = this.textOf(events);
    const known = this.texts[this.told];
    this.differs ||= this.changedAt(this.told, text);
    if (this.told > 0) this.unbroken.push(text);
    this.texts[this.told] ??= text;
    this.told++;
    this.handled = Math.max(this.handled, this.told);
    return known !== undefined || this.differs;
  }

  /** 방장이 마지막으로 알린 걸음의 번호(첫 화면이 0) */
  get at(): number {
    return this.told - 1;
  }

  /** 지금 받는 화면의 걸음 번호. 다시 이어지며 받은 지금 화면(`resync`)은 이미 알린 걸음의 것이다 */
  shownAt(resync: boolean): number {
    return resync ? this.at : this.at + 1;
  }

  /** 다시 들은 걸음이 모두 전에 들은 것과 같았나 */
  get same(): boolean {
    return !this.differs;
  }

  /**
   * 방장이 한 연결에서 한 말끼리 어긋났나: 끊김 없이 들은 걸음이, 그 방장이 다시 보낸 지난 걸음에 차례대로 들어 있지 않다.
   * 내가 놓친 걸음이 있으면 다시 보낸 쪽에 걸음이 더 있을 뿐이라 여기에 들지 않는다
   */
  get rewritten(): boolean {
    return this.hostRewrote;
  }

  /** 방장이 앞으로 돌아간 적이 있으면, 가장 멀리 돌아갔을 때 그대로 남은 걸음 수. 돌아간 적이 없으면 null */
  get kept(): number | null {
    return this.keptSteps;
  }

  /** 마지막으로 다시 이어졌을 때 방장의 지난 걸음 가운데 전에 들은 것과 어긋나지 않는 수. 전에 들은 것이 없으면 모두 센다 */
  get standing(): number {
    return this.standingSteps;
  }

  /** 그때 방장에게 없거나 다른 걸음이 있었나. 새로고침하기 전에 들은 것도 친다 */
  get lost(): boolean {
    return this.lostSteps;
  }

  /**
   * 그 가운데 이 기기가 다시 이어지기 전에 이미 들은 수. 그 뒤의 걸음은 방장이 새 연결에서 다르게 뒀을 수 있어, 앞서 한 약속을
   * 지켰는지 이것으로 가른다. 새로고침한 기기는 0
   */
  get confirmed(): number {
    return Math.min(this.standingSteps, this.heardSteps);
  }
}
