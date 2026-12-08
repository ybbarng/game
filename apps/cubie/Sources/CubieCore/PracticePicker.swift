import Foundation

/// 「연습할 상황 고르기」 창(docs/47 16-61)의 판단과 배치(화면 없이 시험한다). 창은 앱 `PracticePickerWindow`가 그린다.
/// - 왼쪽: 해법(묶음) → 단계 목록. 오른쪽: 그 단계 상황 카드 격자(맨 앞 「모든 상황 섞어서」).
/// - 카드를 누르거나 화살표로 옮겨 Enter를 치면 그 상황 연습을 시작하고 창을 닫는다. Esc는 닫기(보통 창의 Esc 닫기).
/// - 상황 그림은 연습을 시작할 때 큐브 모습(코어 `cubie_drill_picture`: 쥐기·가리기, 같은 색). 위 층만 보는 단계는 윗면
///   평면도(윗면 + 옆면 윗줄), 나머지는 앱 큐브와 같은 각도의 작은 입체 그림. 전개도는 그리지 않는다.
/// - 사이트 Cubie 미니의 같은 겹창은 `apps/web/src/cube/mini/PracticePicker.tsx`
public enum PracticePicker {
  public static let title = "연습할 상황 고르기"
  public static let menuTitle = "연습할 상황 고르기…"
  public static let mixedTitle = "모든 상황 섞어서"
  /// 아래 띠의 「시작 위치를 무작위로」 스위치 이름과 한 줄 설명(사이트 미니 `RANDOM_PLACE_TITLE`·`RANDOM_PLACE_NOTE`와
  /// 같다, docs/47 16-84). 값은 기록 책 `cube.mini.v1`의 `drillRandom`
  public static let randomTitle = "익힌 뒤: 시작 위치를 무작위로"
  public static let randomNote = "섞을 때마다 상황이 놓인 자리가 바뀌어요."
  /// 아래 띠 높이
  public static let randomBarHeight: CGFloat = 46

  /// 카드 하나. `caseID`가 빈 글이면 「모든 상황 섞어서」
  public struct Card: Equatable, Sendable {
    public let caseID: String
    public let title: String
  }

  /// 단계의 카드들: 「모든 상황 섞어서」 다음에 상황들(자료 차례)
  public static func cards(_ stage: PracticeStageItem) -> [Card] {
    [Card(caseID: "", title: mixedTitle)] + stage.cases.map { Card(caseID: $0.id, title: $0.title) }
  }

  /// 해법 묶음마다 단계들(나온 차례, 같은 묶음 이름이 떨어져 있으면 따로)
  public static func groups(_ stages: [PracticeStageItem]) -> [(group: String, stages: [PracticeStageItem])] {
    var out: [(group: String, stages: [PracticeStageItem])] = []
    for s in stages {
      if let last = out.last, last.group == s.group {
        out[out.count - 1].stages.append(s)
      } else {
        out.append((s.group, [s]))
      }
    }
    return out
  }

  /// 연 때 고른 단계와 카드: 지금 하는 연습이 이 크기의 단계면 그 단계·그 카드(섞어서면 0), 아니면 첫 단계의 첫 카드
  public static func initial(stages: [PracticeStageItem], practice: String?, practiceCase: String) -> (stage: String, card: Int) {
    guard let p = practice, let s = stages.first(where: { $0.id == p }) else { return (stages.first?.id ?? "", 0) }
    return (s.id, picked(s, practice: practice, practiceCase: practiceCase) ?? 0)
  }

  /// 지금 하는 연습의 카드 차례(이 단계가 아니면 nil)
  public static func picked(_ stage: PracticeStageItem, practice: String?, practiceCase: String) -> Int? {
    guard practice == stage.id else { return nil }
    if practiceCase.isEmpty { return 0 }
    return stage.cases.firstIndex { $0.id == practiceCase }.map { $0 + 1 }
  }

  public enum Arrow: Sendable { case left, right, up, down }

  /// 화살표로 카드 옮기기(끝에서 멈춘다)
  public static func move(_ i: Int, _ arrow: Arrow, columns: Int, count: Int) -> Int {
    let cols = max(1, columns)
    let to: Int =
      switch arrow {
      case .left: i - 1
      case .right: i + 1
      case .up: i - cols
      case .down: i + cols
      }
    return to < 0 || to >= count ? i : to
  }

  // MARK: 배치

  /// 왼쪽 단계 목록 폭
  public static let listWidth = 176.0

  /// 오른쪽 카드 격자(뒤집힌 좌표, 위가 0)
  public struct Grid: Equatable, Sendable {
    public static let pad = 12.0
    public static let gap = 10.0
    /// 카드 가장 작은 폭(그림 한 변 + 안 여백)
    public static let minCard = 104.0
    /// 이름 칸 가장 작은 높이(두 줄). 이름이 길면 창이 잰 높이로 늘린다(자르지 않는다)
    public static let nameHeight = 32.0
    public static let inset = 8.0

    public let columns: Int
    public let card: Double
    /// 이 격자의 이름 칸 높이(그 단계에서 가장 긴 이름이 드는 높이)
    public let nameRoom: Double

    public init(width: Double, nameRoom: Double = Grid.nameHeight) {
      let room = max(Self.minCard, width - Self.pad * 2)
      columns = max(1, Int((room + Self.gap) / (Self.minCard + Self.gap)))
      card = (room - Self.gap * Double(columns - 1)) / Double(columns)
      self.nameRoom = max(Self.nameHeight, nameRoom)
    }

    public var picture: Double { card - Self.inset * 2 }
    /// 이름 글이 들어갈 폭
    public var nameWidth: Double { card - 8 }
    public var cardHeight: Double { Self.inset + picture + 4 + nameRoom + Self.inset }

    /// 카드 i의 자리(x, y, 폭, 높이)
    public func frame(_ i: Int) -> (x: Double, y: Double, width: Double, height: Double) {
      let r = i / columns
      let c = i % columns
      return (Self.pad + Double(c) * (card + Self.gap), Self.pad + Double(r) * (cardHeight + Self.gap), card, cardHeight)
    }

    /// 카드 n장을 담는 높이
    public func height(_ n: Int) -> Double {
      let rows = (n + columns - 1) / columns
      return Self.pad * 2 + Double(rows) * cardHeight + Double(max(0, rows - 1)) * Self.gap
    }

    /// 그 자리의 카드(틈이면 nil)
    public func index(x: Double, y: Double, count: Int) -> Int? {
      for i in 0..<count {
        let f = frame(i)
        if x >= f.x, x < f.x + f.width, y >= f.y, y < f.y + f.height { return i }
      }
      return nil
    }
  }

  // MARK: 상황 그림

  /// 스티커 자리 하나(코어 `cubie_game_sticker_slot`: 조각 중심 두 배 좌표, 면 방향)
  public struct Slot: Equatable, Sendable {
    public let pos2: [Int]
    public let normal: [Int]
    public init(pos2: [Int], normal: [Int]) {
      self.pos2 = pos2
      self.normal = normal
    }
  }

  /// 그릴 사각형 하나: 점 넷(그림 칸 0~1, 위가 0)과 칠할 것(색 번호 0~5, 가린 칸 6, 몸통 `body`)
  public struct Quad: Equatable, Sendable {
    public let points: [[Double]]
    public let color: UInt8
  }

  public static let body: UInt8 = 255
  /// 상황 그림의 가린 칸 색: 설정의 가린 칸 색과 상관없이 회색(몸통 검정과 갈려 큐브 모양이 읽힌다, 사이트 카드와 같은 값)
  public static let hiddenColor: UInt32 = 0x6b6b6b

  /// 윗면 평면도: 윗면 칸(위가 뒤) + 둘레 옆면 윗줄(얇은 띠). 사이트 `TopPicture`와 같은 비율(칸 10, 띠 3, 틈 1.5)
  public static func topQuads(n: Int, slots: [Slot], colors: [UInt8]) -> [Quad] {
    let cell = 10.0
    let strip = 3.0
    let gap = 1.5
    let o = strip + gap
    let size = Double(n) * cell
    let total = 2 * o + size
    let top = n - 1
    let idx = { (v: Int) in Double(v + n - 1) / 2 }
    var out: [Quad] = []
    func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ c: UInt8) {
      let k = 0.04 * cell
      let (x0, y0, x1, y1) = ((x + k) / total, (y + k) / total, (x + w - k) / total, (y + h - k) / total)
      out.append(Quad(points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color: c))
    }
    for (i, s) in slots.enumerated() where i < colors.count {
      let c = colors[i]
      let (x, y, z) = (s.pos2[0], s.pos2[1], s.pos2[2])
      switch s.normal {
      case [0, 1, 0]: rect(o + idx(x) * cell, o + idx(z) * cell, cell, cell, c)
      case [0, 0, 1] where y == top: rect(o + idx(x) * cell, o + size + gap, cell, strip, c)
      case [0, 0, -1] where y == top: rect(o + idx(x) * cell, 0, cell, strip, c)
      case [1, 0, 0] where y == top: rect(o + size + gap, o + idx(z) * cell, strip, cell, c)
      case [-1, 0, 0] where y == top: rect(0, o + idx(z) * cell, strip, cell, c)
      default: break
      }
    }
    return out
  }

  /// 입체 그림: 앱 큐브와 같은 각도(yaw 32°·pitch 26°, 같은 원근)에서 본 위·앞·오른쪽 면. 면마다 몸통 사각형을 먼저,
  /// 그 위에 스티커(조각 간격의 90%). 그림 칸에 꽉 차게 맞춘다
  public static func cubeQuads(n: Int, slots: [Slot], colors: [UInt8]) -> [Quad] {
    let cam = CubeGeometry.Camera(target: [0, 0, 0], dist: CubeGeometry.cubeDist(n: n, aspect: 1))
    let toward = CubeGeometry.viewDir()
    let h = Double(n) / 2
    let proj = { (p: [Double]) -> [Double] in
      let q = CubeGeometry.project(cam, height: 1, p) ?? (0, 0)
      return [q.x, -q.y]
    }
    var raw: [(points: [[Double]], color: UInt8)] = []
    let faces: [[Int]] = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, -1, 0], [0, 0, -1], [-1, 0, 0]]
    let visible = faces.filter { CubeGeometry.dot($0.map(Double.init), toward) > 0.05 }
    func tangents(_ nrm: [Int]) -> ([Double], [Double]) {
      if nrm[1] != 0 { return ([1, 0, 0], [0, 0, 1]) }
      if nrm[2] != 0 { return ([1, 0, 0], [0, 1, 0]) }
      return ([0, 0, 1], [0, 1, 0])
    }
    func square(_ c: [Double], _ a: [Double], _ b: [Double], _ r: Double) -> [[Double]] {
      [(-1.0, -1.0), (1, -1), (1, 1), (-1, 1)].map { (sa, sb) in
        proj([c[0] + (a[0] * sa + b[0] * sb) * r, c[1] + (a[1] * sa + b[1] * sb) * r, c[2] + (a[2] * sa + b[2] * sb) * r])
      }
    }
    for f in visible {
      let (a, b) = tangents(f)
      raw.append((square(f.map { Double($0) * h }, a, b, h), body))
    }
    for (i, s) in slots.enumerated() where i < colors.count && visible.contains(s.normal) {
      let (a, b) = tangents(s.normal)
      let c = (0..<3).map { Double(s.pos2[$0]) / 2 + Double(s.normal[$0]) * 0.5 }
      raw.append((square(c, a, b, 0.45), colors[i]))
    }
    let xs = raw.flatMap { $0.points.map { $0[0] } }
    let ys = raw.flatMap { $0.points.map { $0[1] } }
    guard let minX = xs.min(), let maxX = xs.max(), let minY = ys.min(), let maxY = ys.max() else { return [] }
    let span = max(maxX - minX, maxY - minY)
    let (ox, oy) = ((span - (maxX - minX)) / 2, (span - (maxY - minY)) / 2)
    return raw.map { r in
      Quad(points: r.points.map { [($0[0] - minX + ox) / span, ($0[1] - minY + oy) / span] }, color: r.color)
    }
  }
}
