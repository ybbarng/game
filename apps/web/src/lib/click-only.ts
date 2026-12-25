/** 앞선 누름에 딸려 온 click으로 보는 시간 */
const FOLLOWS_MS = 500;

/**
 * 화면 읽기 도구는 단추를 누를 때 포인터나 키 없이 click만 보내기도 한다. 누르기 시작하는 순간이나 끌기로 움직이는
 * 단추(카드·윷·원카드 더미·화면 키보드)는 `onClick`이 없어 그런 누름을 받지 못했다. 그 click만 골라낸다:
 * - 마우스·손가락의 click은 누른 횟수(`detail`)가 1부터다
 * - 이미 처리한 누름 바로 뒤의 click은 거기 딸려 온 것이다. Space를 떼거나 Enter를 누르면 브라우저가 click을 내고,
 *   화면 읽기 도구가 포인터까지 흉내 내면 pointer 이벤트 뒤에 click이 온다
 */
export class ClickOnly {
  private handledAt = Number.NEGATIVE_INFINITY;

  /** 단추가 이 누름을 스스로 처리했다(또는 일부러 두지 않았다) */
  handled(e: { timeStamp: number }): void {
    this.handledAt = e.timeStamp;
  }

  /** Enter·Space면 `handled` */
  handledKey(e: { key: string; timeStamp: number }): void {
    if (e.key === "Enter" || e.key === " ") this.handled(e);
  }

  is(e: { detail: number; timeStamp: number }): boolean {
    return e.detail === 0 && e.timeStamp - this.handledAt > FOLLOWS_MS;
  }
}
