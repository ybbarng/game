import CoreGraphics

/// 켜고 끄는 설정 한 줄의 배치. 사이트 공용 `ToggleSwitch`와 같은 차례로 이름 글이 왼쪽, 스위치가 그 오른쪽 `gap` 뒤에 온다
/// (docs/standing-rules.md 3절). 줄이 좁으면 스위치가 줄 안에 남도록 이름 칸을 줄인다
public enum SwitchRowLayout {
  /// 이름과 스위치 사이(사이트 `gap-2`)
  public static let gap: CGFloat = 8

  /// 이름 칸과 스위치 칸. 둘 다 줄 높이 가운데에 놓는다
  public static func frames(titleWidth: CGFloat, titleHeight: CGFloat, switchSize: CGSize, row: CGSize) -> (
    title: CGRect, toggle: CGRect
  ) {
    let tw = max(0, min(titleWidth, row.width - switchSize.width - gap))
    let title = CGRect(x: 0, y: ((row.height - titleHeight) / 2).rounded(), width: tw, height: titleHeight)
    let toggle = CGRect(
      x: tw + gap, y: ((row.height - switchSize.height) / 2).rounded(), width: switchSize.width,
      height: switchSize.height)
    return (title, toggle)
  }
}
