import AppKit
import CubieCore

/// 공식 목록 창(docs/47 16-52): 반복 연습 중 F2나 메뉴 「공식 연습 ▸ 공식 목록」으로 켜고 끈다. 그 상황의 널리 쓰는
/// 공식들을 수 개수와 함께 한 줄씩 보이고, 줄을 누르면 그 공식을 따라 칠 공식으로 고른다(큐브 옆 말풍선에 친 데까지
/// 표시). 고른 줄을 다시 누르면 끈다.
/// - 키 입력을 받지 않는다(누르기만 받는 패널). 키는 계속 큐브 창이 받는다.
/// - 자리는 단축키 표와 같다(`WindowPlacement.keysFrame`, 창 위·모자라면 아래). 둘을 함께 띄우지 않는다(앱이 하나를 닫는다).
@MainActor
final class AlgsPanel {
  private let panel: NSPanel
  private let view: AlgsView
  var isShown: Bool { panel.isVisible }

  init(pick: @escaping (Int) -> Void) {
    let list = AlgList(title: "", rows: [])
    let size = NSSize(width: AlgList.width, height: list.height)
    panel = NSPanel(
      contentRect: NSRect(origin: .zero, size: size),
      styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: true)
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.hasShadow = true
    panel.level = .floating
    panel.hidesOnDeactivate = false
    panel.isReleasedWhenClosed = false
    panel.becomesKeyOnlyIfNeeded = true
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
    view = AlgsView(frame: NSRect(origin: .zero, size: size))
    view.pick = pick
    view.autoresizingMask = [.width, .height]
    panel.contentView = view
  }

  func show(_ list: AlgList, cube: NSRect, visible: NSRect) {
    view.list = list
    let size = NSSize(width: AlgList.width, height: list.height)
    panel.setFrame(WindowPlacement.keysFrame(cube: cube, panel: size, visible: visible), display: true)
    panel.orderFrontRegardless()
  }

  /// 목록이 바뀌었다(다른 상황·고른 공식). 보이는 동안만
  func update(_ list: AlgList, cube: NSRect, visible: NSRect) {
    guard panel.isVisible else { return }
    if list.height != view.list.height {
      show(list, cube: cube, visible: visible)
    } else {
      view.list = list
    }
  }

  func follow(cube: NSRect, visible: NSRect) {
    guard panel.isVisible else { return }
    panel.setFrame(WindowPlacement.keysFrame(cube: cube, panel: panel.frame.size, visible: visible), display: true)
  }

  func hide() { panel.orderOut(nil) }

  /// 스크린샷용: 이 목록을 그린 보기(창 없이)
  static func viewForShot(_ list: AlgList) -> NSView {
    let v = AlgsView(frame: NSRect(origin: .zero, size: NSSize(width: AlgList.width, height: list.height)))
    v.list = list
    return v
  }
}

/// 공식 목록을 그리고 누르기를 받는다(배치는 `AlgList`)
@MainActor
final class AlgsView: NSView {
  var list = AlgList(title: "", rows: []) { didSet { needsDisplay = true } }
  var pick: ((Int) -> Void)?
  private var scroll: CGFloat = 0

  override var isFlipped: Bool { true }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  override func draw(_ dirtyRect: NSRect) {
    let bg = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5), xRadius: 10, yRadius: 10)
    NSColor(calibratedRed: 0.04, green: 0.04, blue: 0.04, alpha: 1).setFill()
    bg.fill()
    NSColor(white: 1, alpha: 0.15).setStroke()
    bg.lineWidth = 1
    bg.stroke()
    let pad = AlgList.pad
    // 상황 이름이 길면(2×2 「윗면 · 노란색이 위를 보는 코너 블럭 하나, …」) 창 폭에서 한 줄로 자른다(끝에 …)
    let titleStyle = NSMutableParagraphStyle()
    titleStyle.lineBreakMode = .byTruncatingTail
    let title = NSAttributedString(
      string: list.title,
      attributes: [
        .font: NSFont.systemFont(ofSize: 12, weight: .semibold), .foregroundColor: NSColor.white,
        .paragraphStyle: titleStyle,
      ])
    let titleHeight = title.size().height
    title.draw(
      with: NSRect(
        x: pad, y: (AlgList.headerHeight - titleHeight) / 2, width: bounds.width - pad * 2, height: titleHeight),
      options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(rect: NSRect(x: 0, y: AlgList.headerHeight, width: bounds.width, height: bounds.height - AlgList.headerHeight))
      .setClip()
    let mono = NSFont.monospacedSystemFont(ofSize: 12, weight: .regular)
    let small = NSFont.systemFont(ofSize: 11)
    for (i, row) in list.rows.enumerated() {
      var r = list.rowRect(i)
      r.origin.y -= scroll
      r.size.width = bounds.width
      if row.selected {
        NSColor(calibratedRed: 0.98, green: 0.80, blue: 0.08, alpha: 0.18).setFill()
        NSBezierPath(roundedRect: r.insetBy(dx: 6, dy: 2), xRadius: 6, yRadius: 6).fill()
        NSColor(calibratedRed: 0.98, green: 0.80, blue: 0.08, alpha: 1).setFill()
        NSBezierPath(roundedRect: NSRect(x: 6, y: r.minY + 6, width: 3, height: r.height - 12), xRadius: 1.5, yRadius: 1.5)
          .fill()
      }
      let count = NSAttributedString(
        string: AlgList.movesText(row.moves),
        attributes: [.font: small, .foregroundColor: NSColor(white: 1, alpha: 0.55)])
      let cw = count.size().width
      count.draw(at: NSPoint(x: r.maxX - pad - cw, y: r.midY - count.size().height / 2))
      let alg = NSAttributedString(
        string: row.alg,
        attributes: [.font: mono, .foregroundColor: NSColor(white: 1, alpha: row.selected ? 1 : 0.88)])
      let room = r.width - pad * 2 - cw - 10
      alg.draw(
        with: NSRect(x: pad + 4, y: r.midY - alg.size().height / 2, width: room, height: alg.size().height),
        options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
    }
    NSGraphicsContext.restoreGraphicsState()
  }

  override func mouseDown(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    if let i = list.row(atY: p.y + scroll) { pick?(i) }
  }

  override func scrollWheel(with event: NSEvent) {
    let content = CGFloat(list.rows.count) * AlgList.rowHeight
    let shown = bounds.height - AlgList.headerHeight
    scroll = min(max(0, scroll - event.scrollingDeltaY), max(0, content - shown))
    needsDisplay = true
  }
}
