import CoreGraphics
import Testing

@testable import CubieCore

/// 켜고 끄는 설정 한 줄: 사이트 `ToggleSwitch`처럼 이름 왼쪽, 스위치 오른쪽(docs/standing-rules.md 3절)
struct SwitchRowLayoutTests {
  @Test func 스위치는_이름_바로_오른쪽에_8만큼_띄워_놓는다() {
    let f = SwitchRowLayout.frames(
      titleWidth: 120, titleHeight: 20, switchSize: CGSize(width: 32, height: 18), row: CGSize(width: 600, height: 24))
    #expect(f.title == CGRect(x: 0, y: 2, width: 120, height: 20))
    #expect(f.toggle == CGRect(x: 128, y: 3, width: 32, height: 18))
  }

  @Test func 줄이_좁으면_이름_칸을_줄여_스위치가_줄_안에_남는다() {
    let f = SwitchRowLayout.frames(
      titleWidth: 500, titleHeight: 20, switchSize: CGSize(width: 32, height: 18), row: CGSize(width: 300, height: 20))
    #expect(f.title.width == 260)
    #expect(f.toggle.maxX == 300)
  }
}
