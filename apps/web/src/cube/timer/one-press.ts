/**
 * 겹쳐 닿은 손가락이나 함께 누른 키를 먼저 닿은 것 하나로 센다. 두 엄지로 화면을 누르거나 두 손으로 키보드를 치면 누름이
 * 몇 ms 사이에 둘 오는데, 둘 다 세면 블라인드는 외우기 끝을 누르자마자 멈추고, 멈추자마자 새 풀이가 시작된다.
 * 센 것이 떨어지면 다음 누름을 센다. 세지 않은 것은 계속 닿아 있어도 다음 누름을 막지 않는다
 */
export class OnePress<Id> {
  private counted: Id | null = null;

  /** 이 누름을 센다. 센 것이 아직 닿아 있으면 세지 않고 `false`를 준다 */
  take(id: Id): boolean {
    // 떼는 것을 받지 못한 채 같은 것이 다시 눌렸으면 새 누름이다
    if (this.counted !== null && this.counted !== id) return false;
    this.counted = id;
    return true;
  }

  /** 뗐다. 센 누름이었는지 돌려준다 */
  lift(id: Id): boolean {
    if (this.counted !== id) return false;
    this.counted = null;
    return true;
  }

  /** 닿아 있는 것이 없다고 안다(창이 뒤로 가면 떼는 것이 오지 않는다) */
  clear(): void {
    this.counted = null;
  }
}
