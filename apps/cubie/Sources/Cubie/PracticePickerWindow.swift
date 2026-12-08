import AppKit
import CubieCore
import CubieNativeC

/// 「연습할 상황 고르기」 창(docs/47 16-61, 판단과 배치는 `CubieCore/PracticePicker`). 메뉴 「공식 연습 ▸ 연습할 상황 고르기…」나
/// F3으로 연다. 왼쪽에 해법 → 단계, 오른쪽에 그 단계 상황 카드(그림 + 상황 이름). 카드를 누르거나 화살표로 옮겨 Enter(Space)를
/// 치면 그 상황 연습을 시작하고 닫는다. Esc는 보통 창처럼 닫는다(`KeyRoute`·`EscClose`). 사이트 미니의 같은 겹창은
/// `apps/web/src/cube/mini/PracticePicker.tsx`
@MainActor
final class PracticePickerWindow: NativeSheetWindow {
  static let size = SheetSize.picker
  let page: PickerPageView

  /// `pick`: (단계 id, 상황 id — 섞어서면 빈 글). `random`·`onRandom`: 아래 띠의 「시작 위치를 무작위로」(docs/47 16-84)
  init(
    n: Int, stages: [PracticeStageItem], practice: String?, practiceCase: String, settings: CubeSettings,
    random: Bool = false, onRandom: @escaping (Bool) -> Void = { _ in }, pick: @escaping (String, String) -> Void
  ) {
    page = PickerPageView(
      n: n, stages: stages, practice: practice, practiceCase: practiceCase, settings: settings, pick: pick)
    page.randomBar.on = random
    page.randomBar.onChange = onRandom
    super.init(title: PracticePicker.title, size: Self.size, content: page)
    window.initialFirstResponder = page.grid
  }

  /// 이미 열린 창을 다시 열 때(다른 크기·지금 연습이 바뀌었을 수 있다)
  func update(n: Int, stages: [PracticeStageItem], practice: String?, practiceCase: String, settings: CubeSettings) {
    page.update(n: n, stages: stages, practice: practice, practiceCase: practiceCase, settings: settings)
    window.makeFirstResponder(page.grid)
  }
}

/// 고르기 창 아래 띠: 「시작 위치를 무작위로」 스위치와 한 줄 설명(사이트 미니 고르기 겹창의 아래 띠와 같다)
@MainActor
final class RandomPlaceBar: NSView {
  let toggle = NSSwitch()
  private let title = NSTextField(labelWithString: PracticePicker.randomTitle)
  private let note = NSTextField(labelWithString: PracticePicker.randomNote)
  private let line = NSBox()
  var onChange: ((Bool) -> Void)?
  var on: Bool {
    get { toggle.state == .on }
    set { toggle.state = newValue ? .on : .off }
  }

  override init(frame: NSRect) {
    super.init(frame: frame)
    toggle.controlSize = .small
    toggle.target = self
    toggle.action = #selector(changed)
    toggle.setAccessibilityLabel(PracticePicker.randomTitle)
    title.font = NUI.font(12, .medium)
    title.textColor = .white
    note.font = NUI.font(11)
    note.textColor = NUI.white(0.5)
    line.boxType = .custom
    line.borderWidth = 0
    line.fillColor = NUI.white(0.1)
    for v in [line, toggle, title, note] as [NSView] { addSubview(v) }
  }

  required init?(coder: NSCoder) { fatalError("코드로만 만든다") }

  override var isFlipped: Bool { true }

  @objc private func changed() { onChange?(on) }

  override func layout() {
    super.layout()
    let pad: CGFloat = 10
    line.frame = NSRect(x: 0, y: 0, width: bounds.width, height: 1)
    toggle.sizeToFit()
    toggle.frame.origin = NSPoint(x: pad, y: 7)
    let x = toggle.frame.maxX + 8
    title.frame = NSRect(x: x, y: 6, width: bounds.width - x - pad, height: 17)
    note.frame = NSRect(x: x, y: 24, width: bounds.width - x - pad, height: 16)
  }
}

/// 창 내용: 왼쪽 단계 목록, 오른쪽 카드 격자(둘 다 따로 굴러간다)
@MainActor
final class PickerPageView: NSView {
  private(set) var stages: [PracticeStageItem]
  private var practice: String?
  private var practiceCase: String
  private var settings: CubeSettings
  private(set) var n: Int
  private let pick: (String, String) -> Void
  let list = StageListView()
  let grid = CardGridView()
  let randomBar = RandomPlaceBar()
  private let listScroll = NSScrollView()
  private let gridScroll = NSScrollView()
  private let divider = NSBox()

  init(
    n: Int, stages: [PracticeStageItem], practice: String?, practiceCase: String, settings: CubeSettings,
    pick: @escaping (String, String) -> Void
  ) {
    self.n = n
    self.stages = stages
    self.practice = practice
    self.practiceCase = practiceCase
    self.settings = settings
    self.pick = pick
    super.init(frame: NSRect(origin: .zero, size: SheetSize.picker.initial))
    wantsLayer = true
    layer?.backgroundColor = NUI.color(NUI.Hex.neutral900).cgColor
    for (s, doc) in [(listScroll, list as NSView), (gridScroll, grid)] {
      s.drawsBackground = false
      s.hasVerticalScroller = true
      s.autohidesScrollers = true
      s.documentView = doc
      addSubview(s)
    }
    divider.boxType = .custom
    divider.borderWidth = 0
    divider.fillColor = NUI.white(0.1)
    addSubview(divider)
    addSubview(randomBar)
    list.onPick = { [weak self] id in self?.showStage(id, card: nil) }
    grid.onPick = { [weak self] i in self?.pickCard(i) }
    update(n: n, stages: stages, practice: practice, practiceCase: practiceCase, settings: settings)
  }

  required init?(coder: NSCoder) { fatalError("코드로만 만든다") }

  override var isFlipped: Bool { true }

  func update(n: Int, stages: [PracticeStageItem], practice: String?, practiceCase: String, settings: CubeSettings) {
    self.n = n
    self.stages = stages
    self.practice = practice
    self.practiceCase = practiceCase
    self.settings = settings
    list.groups = PracticePicker.groups(stages)
    let first = PracticePicker.initial(stages: stages, practice: practice, practiceCase: practiceCase)
    showStage(first.stage, card: first.card)
  }

  /// 단계를 보인다(`card`가 nil이면 지금 고른 카드, 없으면 첫 카드에 키 입력)
  func showStage(_ id: String, card: Int?) {
    guard let stage = stages.first(where: { $0.id == id }) else { return }
    list.selected = id
    let picked = PracticePicker.picked(stage, practice: practice, practiceCase: practiceCase)
    grid.show(
      stage: stage, n: n, settings: settings, picked: picked, focus: card ?? picked ?? 0)
    needsLayout = true
    layoutSubtreeIfNeeded()
    grid.scrollToFocus()
    list.scrollToSelected()
  }

  private func pickCard(_ i: Int) {
    guard let stage = grid.stage else { return }
    let cards = PracticePicker.cards(stage)
    guard i >= 0, i < cards.count else { return }
    pick(stage.id, cards[i].caseID)
  }

  override func layout() {
    super.layout()
    let w = PracticePicker.listWidth
    let barH = PracticePicker.randomBarHeight
    let h = bounds.height - barH
    listScroll.frame = NSRect(x: 0, y: 0, width: w, height: h)
    divider.frame = NSRect(x: w, y: 0, width: 1, height: h)
    gridScroll.frame = NSRect(x: w + 1, y: 0, width: bounds.width - w - 1, height: h)
    randomBar.frame = NSRect(x: 0, y: h, width: bounds.width, height: barH)
    list.frame.size.width = listScroll.contentSize.width
    list.frame.size = NSSize(width: listScroll.contentSize.width, height: max(list.contentHeight, listScroll.contentSize.height))
    grid.layoutFor(width: gridScroll.contentSize.width, minHeight: gridScroll.contentSize.height)
    // 창 크기가 바뀌면(처음 자리 잡기 포함) 고른 단계·카드가 보이게 다시 굴린다
    if bounds.size != scrolledFor {
      scrolledFor = bounds.size
      grid.scrollToFocus()
      list.scrollToSelected()
    }
  }

  private var scrolledFor = NSSize.zero
}

/// 왼쪽: 해법 이름 줄과 단계 줄(누르면 그 단계 카드)
@MainActor
final class StageListView: NSView {
  var groups: [(group: String, stages: [PracticeStageItem])] = [] { didSet { needsDisplay = true } }
  var selected = "" { didSet { needsDisplay = true } }
  var onPick: ((String) -> Void)?
  static let headHeight: CGFloat = 26
  static let rowHeight: CGFloat = 24
  static let pad: CGFloat = 8

  override var isFlipped: Bool { true }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func setFrameSize(_ newSize: NSSize) {
    super.setFrameSize(newSize)
    needsDisplay = true
  }

  /// 글 안쪽 여백(이름 줄·단계 줄)
  private static func inset(head: Bool) -> CGFloat { head ? 6 : 10 }

  private func text(_ s: String, head: Bool, selected: Bool) -> NSAttributedString {
    NSAttributedString(
      string: TextWrap.keepNumberUnits(s),
      attributes: [
        .font: NUI.font(head ? 11 : 13, head ? .semibold : .regular),
        .foregroundColor: head ? NUI.white(0.5) : (selected ? NSColor.white : NUI.white(0.8)),
        .paragraphStyle: Self.wrapping,
      ])
  }

  /// 글이 들어갈 폭(긴 해법 이름·단계 이름은 낱말 단위로 줄을 바꿔 다 보인다)
  private func textWidth(head: Bool) -> CGFloat {
    max(40, bounds.width - Self.pad * 2 - Self.inset(head: head) - 4)
  }

  /// 줄마다 (y, 높이, 단계 id — 이름 줄이면 nil, 글). 줄 높이는 글 줄 수만큼 늘어난다
  private var rows: [(y: CGFloat, h: CGFloat, id: String?, text: String)] {
    var y = Self.pad
    var out: [(y: CGFloat, h: CGFloat, id: String?, text: String)] = []
    func add(_ s: String, id: String?) {
      let head = id == nil
      let th = ceil(
        text(s, head: head, selected: false).boundingRect(
          with: NSSize(width: textWidth(head: head), height: 1000), options: [.usesLineFragmentOrigin]
        ).height)
      let h = max(head ? Self.headHeight : Self.rowHeight, th + (head ? 10 : 8))
      out.append((y, h, id, s))
      y += h
    }
    for g in groups {
      add(g.group, id: nil)
      for s in g.stages { add(s.title, id: s.id) }
    }
    return out
  }

  var contentHeight: CGFloat { (rows.last.map { $0.y + $0.h } ?? 0) + Self.pad }

  /// 고른 단계 줄이 보이게 굴린다(그 해법 이름 줄도 함께)
  func scrollToSelected() {
    guard let i = rows.firstIndex(where: { $0.id == selected }) else { return }
    let head = rows[..<i].last { $0.id == nil }
    let top = head?.y ?? rows[i].y
    scrollToVisible(NSRect(x: 0, y: top, width: 1, height: rows[i].y + rows[i].h - top + Self.pad))
  }

  override func draw(_ dirtyRect: NSRect) {
    for r in rows {
      let box = NSRect(x: Self.pad, y: r.y, width: bounds.width - Self.pad * 2, height: r.h)
      if let id = r.id, id == selected {
        NUI.white(0.15).setFill()
        NSBezierPath(roundedRect: box, xRadius: 5, yRadius: 5).fill()
      }
      let head = r.id == nil
      let t = text(r.text, head: head, selected: r.id == selected)
      let w = textWidth(head: head)
      let th = ceil(t.boundingRect(with: NSSize(width: w, height: 1000), options: [.usesLineFragmentOrigin]).height)
      t.draw(
        with: NSRect(
          x: box.minX + Self.inset(head: head), y: box.maxY - th - (head ? 4 : (r.h - th) / 2), width: w, height: th),
        options: [.usesLineFragmentOrigin])
    }
  }

  private static let wrapping: NSParagraphStyle = {
    let p = NSMutableParagraphStyle()
    p.lineBreakMode = .byWordWrapping
    p.lineBreakStrategy = .hangulWordPriority
    return p
  }()

  override func mouseDown(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    guard let r = rows.first(where: { $0.id != nil && p.y >= $0.y && p.y < $0.y + $0.h }), let id = r.id else { return }
    onPick?(id)
  }
}

/// 오른쪽: 상황 카드 격자. 키 입력을 받는다(화살표로 옮기기, Enter·Space로 고르기)
@MainActor
final class CardGridView: NSView {
  private(set) var stage: PracticeStageItem?
  private var cards: [PracticePicker.Card] = []
  /// 카드마다 그림(사각형들). 섞어서 카드는 앞 상황 넷을 모은다
  private var pictures: [[PracticePicker.Quad]] = []
  private var top = false
  private var settings = CubeSettings()
  private(set) var picked: Int?
  private(set) var focus = 0
  private(set) var layoutGrid = PracticePicker.Grid(width: 500)
  var onPick: ((Int) -> Void)?

  override var isFlipped: Bool { true }
  override var acceptsFirstResponder: Bool { true }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

  func show(stage: PracticeStageItem, n: Int, settings: CubeSettings, picked: Int?, focus: Int) {
    self.stage = stage
    self.settings = settings
    self.picked = picked
    cards = PracticePicker.cards(stage)
    self.focus = min(max(0, focus), cards.count - 1)
    top = stage.id.withCString { cubie_drill_picture_top($0) }
    let slots = Self.slots(n)
    pictures = stage.cases.map { c in
      let colors = Self.colors(stage: stage.id, caseID: c.id, count: slots.count)
      return top
        ? PracticePicker.topQuads(n: n, slots: slots, colors: colors)
        : PracticePicker.cubeQuads(n: n, slots: slots, colors: colors)
    }
    needsDisplay = true
  }

  /// 코어 상황 그림 칸 색(모르면 빈 목록)
  static func colors(stage: String, caseID: String, count: Int) -> [UInt8] {
    var out = [UInt8](repeating: 0, count: count)
    let k = stage.withCString { s in caseID.withCString { c in cubie_drill_picture(s, c, &out, UInt32(count)) } }
    return Array(out.prefix(Int(k)))
  }

  private static var slotCache: [Int: [PracticePicker.Slot]] = [:]
  /// 크기 n의 스티커 자리(코어 위상, 한 번만 읽는다)
  static func slots(_ n: Int) -> [PracticePicker.Slot] {
    if let s = slotCache[n] { return s }
    let g = cubie_game_new(UInt32(n))
    defer { cubie_game_free(g) }
    let out = (0..<Int(cubie_game_sticker_count(g))).map { i -> PracticePicker.Slot in
      var p = [Int32](repeating: 0, count: 3)
      var nrm = [Int32](repeating: 0, count: 3)
      _ = cubie_game_sticker_slot(g, UInt32(i), &p, &nrm)
      return .init(pos2: p.map(Int.init), normal: nrm.map(Int.init))
    }
    slotCache[n] = out
    return out
  }

  private func nameText(_ s: String) -> NSAttributedString {
    NSAttributedString(
      string: TextWrap.keepNumberUnits(s),
      attributes: [.font: NUI.font(12), .foregroundColor: NSColor.white, .paragraphStyle: Self.nameStyle])
  }

  func layoutFor(width: CGFloat, minHeight: CGFloat) {
    // 이름 칸은 이 단계에서 가장 긴 이름이 다 드는 높이(경우 표 제목처럼 긴 이름도 자르지 않는다)
    let probe = PracticePicker.Grid(width: Double(width))
    let need = cards.map {
      Double(
        ceil(
          nameText($0.title).boundingRect(
            with: NSSize(width: probe.nameWidth, height: 1000), options: [.usesLineFragmentOrigin]
          ).height))
    }.max() ?? 0
    layoutGrid = PracticePicker.Grid(width: Double(width), nameRoom: need)
    frame.size = NSSize(width: width, height: max(minHeight, CGFloat(layoutGrid.height(cards.count))))
    needsDisplay = true
  }

  private func rect(_ i: Int) -> NSRect {
    let f = layoutGrid.frame(i)
    return NSRect(x: f.x, y: f.y, width: f.width, height: f.height)
  }

  func scrollToFocus() {
    guard !cards.isEmpty else { return }
    scrollToVisible(rect(focus).insetBy(dx: 0, dy: -PracticePicker.Grid.pad))
  }

  override func draw(_ dirtyRect: NSRect) {
    let isKey = window?.firstResponder === self
    for i in cards.indices {
      let r = rect(i)
      guard r.intersects(dirtyRect) else { continue }
      let shape = NSBezierPath(roundedRect: r, xRadius: 8, yRadius: 8)
      (i == picked ? NUI.color(NUI.Hex.sky500, 0.25) : NUI.white(0.05)).setFill()
      shape.fill()
      if i == picked {
        NUI.color(NUI.Hex.sky400).setStroke()
        shape.lineWidth = 1
        shape.stroke()
      }
      if i == focus, isKey {
        let ring = NSBezierPath(roundedRect: r.insetBy(dx: 1, dy: 1), xRadius: 7, yRadius: 7)
        NUI.color(NUI.Hex.amber300).setStroke()
        ring.lineWidth = 2
        ring.stroke()
      }
      let inset = PracticePicker.Grid.inset
      let side = layoutGrid.picture
      let pic = NSRect(x: r.minX + inset, y: r.minY + inset, width: side, height: side)
      if i == 0 {
        // 섞어서: 앞 상황 넷을 2×2로
        let half = (side - 4) / 2
        for (k, quads) in pictures.prefix(4).enumerated() {
          let cell = NSRect(
            x: pic.minX + CGFloat(k % 2) * (half + 4), y: pic.minY + CGFloat(k / 2) * (half + 4), width: half, height: half)
          drawPicture(quads, in: cell)
        }
      } else if i - 1 < pictures.count {
        drawPicture(pictures[i - 1], in: pic)
      }
      nameText(cards[i].title).draw(
        with: NSRect(
          x: r.minX + 4, y: pic.maxY + 4, width: CGFloat(layoutGrid.nameWidth), height: CGFloat(layoutGrid.nameRoom)),
        options: [.usesLineFragmentOrigin])
    }
  }

  private static let nameStyle: NSParagraphStyle = {
    let p = NSMutableParagraphStyle()
    p.alignment = .center
    p.lineBreakMode = .byWordWrapping
    p.lineBreakStrategy = .hangulWordPriority
    p.maximumLineHeight = 15
    return p
  }()

  /// 상황 그림 칠하기: 몸통은 어두운 플라스틱, 가린 칸은 평면도·입체 모두 회색(`PracticePicker.hiddenColor`, 설정과 상관없이)
  private func drawPicture(_ quads: [PracticePicker.Quad], in box: NSRect) {
    for q in quads {
      let path = NSBezierPath()
      for (k, p) in q.points.enumerated() {
        let pt = NSPoint(x: box.minX + CGFloat(p[0]) * box.width, y: box.minY + CGFloat(p[1]) * box.height)
        if k == 0 { path.move(to: pt) } else { path.line(to: pt) }
      }
      path.close()
      let hex: UInt32 =
        switch q.color {
        case PracticePicker.body: 0x111113
        case 0..<6: settings.colors[Int(q.color)]
        default: PracticePicker.hiddenColor
        }
      NUI.color(hex).setFill()
      path.fill()
      if top {
        NSColor.black.setStroke()
        path.lineWidth = 0.5
        path.stroke()
      }
    }
  }

  override func mouseDown(with event: NSEvent) {
    let p = convert(event.locationInWindow, from: nil)
    guard let i = layoutGrid.index(x: Double(p.x), y: Double(p.y), count: cards.count) else { return }
    focus = i
    needsDisplay = true
    onPick?(i)
  }

  override func keyDown(with event: NSEvent) {
    let arrows: [UInt16: PracticePicker.Arrow] = [123: .left, 124: .right, 126: .up, 125: .down]
    if let a = arrows[event.keyCode] {
      focus = PracticePicker.move(focus, a, columns: layoutGrid.columns, count: cards.count)
      needsDisplay = true
      scrollToFocus()
      return
    }
    // Enter·숫자판 Enter·Space
    if [36, 76, 49].contains(event.keyCode), !event.isARepeat {
      onPick?(focus)
      return
    }
    super.keyDown(with: event)
  }

  override func becomeFirstResponder() -> Bool {
    needsDisplay = true
    return true
  }

  override func resignFirstResponder() -> Bool {
    needsDisplay = true
    return true
  }
}
