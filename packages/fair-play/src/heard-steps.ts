/**
 * 방장이 알린 걸음마다의 사건. 방장은 다시 이어지면 지난 걸음과 지금 화면부터 보내고, 그 뒤의 걸음을 이어 보낸다. 이미
 * 처리한 걸음과 글자까지 같으면 또 처리하지 않는다. 한 번이라도 다르면 그 게임에서는 더 건너뛰지 않는다
 */
export class HeardSteps {
  private readonly texts: string[] = [];
  /** 처리한 걸음 수(첫 화면 포함) */
  private handled = 0;
  /** 방장이 지금까지 알린 걸음 수 */
  private told = 0;
  private differs = false;
  private keptSteps: number | null = null;
  private standingSteps = Number.POSITIVE_INFINITY;

  /** 다시 이어진 방장이 보낸 지난 걸음 가운데 아직 처리하지 않은 것 */
  past<Item extends { events: unknown }>(items: readonly Item[]): Item[] {
    const texts = items.map(({ events }) => JSON.stringify(events));
    // 첫 걸음은 첫 화면에 다른 꼴로 실려 온다
    const changed = texts.findIndex(
      (text, i) => i > 0 && (this.texts[i] ?? text) !== text,
    );
    if (changed >= 0) this.differFrom(changed);
    this.standingSteps = changed < 0 ? items.length : changed;
    const kept = Math.min(this.standingSteps, this.told);
    if (kept < this.told)
      this.keptSteps = Math.min(kept, this.keptSteps ?? kept);
    for (const [i, text] of texts.entries()) this.texts[i] ??= text;
    const fresh = items.slice(this.handled);
    this.told = items.length;
    // 달라진 뒤로는 이어 오는 걸음을 모두 처리한다
    this.handled = this.differs
      ? this.told
      : Math.max(this.handled, items.length);
    return fresh;
  }

  /** 화면과 함께 온 다음 걸음. 이미 처리한 것과 같으면 true */
  repeats(events: unknown): boolean {
    const text = JSON.stringify(events);
    const known = this.texts[this.told];
    if (known !== undefined && known !== text) this.differFrom(this.told);
    this.texts[this.told] = text;
    this.told++;
    if (known !== undefined && !this.differs) return true;
    this.handled = this.told;
    return false;
  }

  /** `step`번 걸음부터 전과 다르다. 그 뒤로 알던 것은 이제 없는 걸음이다 */
  private differFrom(step: number): void {
    this.differs = true;
    this.texts.length = step;
    this.handled = Math.min(this.handled, step);
  }

  /** 방장이 마지막으로 알린 걸음의 번호(첫 화면이 0) */
  get at(): number {
    return this.told - 1;
  }

  /** 지금 받는 화면의 걸음 번호. 다시 이어지며 받은 지금 화면(`resync`)은 이미 알린 걸음의 것이다 */
  shownAt(resync: boolean): number {
    return resync ? this.at : this.at + 1;
  }

  /** 걸음의 글자는 같아도 `step`번 화면부터 전과 다르다. 방장이 그 앞으로 돌아갔던 것과 같다 */
  returnedTo(step: number): void {
    this.keptSteps = Math.min(step, this.keptSteps ?? step);
    this.standingSteps = Math.min(step, this.standingSteps);
  }

  /** 다시 들은 걸음이 모두 전에 들은 것과 같았나 */
  get same(): boolean {
    return !this.differs;
  }

  /** 방장이 앞으로 돌아간 적이 있으면, 가장 멀리 돌아갔을 때 그대로 남은 걸음 수. 돌아간 적이 없으면 null */
  get kept(): number | null {
    return this.keptSteps;
  }

  /** 마지막으로 다시 이어졌을 때 방장의 지난 걸음 가운데 전에 들은 것과 어긋나지 않는 수. 새로고침한 기기는 모두 센다 */
  get standing(): number {
    return this.standingSteps;
  }
}
