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

  /** 다시 이어진 방장이 보낸 지난 걸음 가운데 아직 처리하지 않은 것 */
  past<Item extends { events: unknown }>(items: readonly Item[]): Item[] {
    for (const [i, { events }] of items.entries()) {
      const text = JSON.stringify(events);
      const known = this.texts[i];
      if (known === undefined) this.texts[i] = text;
      // 첫 걸음은 첫 화면에 다른 꼴로 실려 온다
      else if (i > 0 && known !== text) this.differs = true;
    }
    const fresh = items.slice(this.handled);
    this.handled = Math.max(this.handled, items.length);
    this.told = items.length;
    return fresh;
  }

  /** 화면과 함께 온 다음 걸음. 이미 처리한 것과 같으면 true */
  repeats(events: unknown): boolean {
    const text = JSON.stringify(events);
    const known = this.texts[this.told];
    if (known === undefined) this.texts[this.told] = text;
    else if (known !== text) this.differs = true;
    this.told++;
    if (known !== undefined && !this.differs) return true;
    this.handled++;
    return false;
  }

  /** 방장이 마지막으로 알린 걸음의 번호(첫 화면이 0) */
  get at(): number {
    return this.told - 1;
  }

  /** 다시 들은 걸음이 모두 전에 들은 것과 같았나 */
  get same(): boolean {
    return !this.differs;
  }
}
