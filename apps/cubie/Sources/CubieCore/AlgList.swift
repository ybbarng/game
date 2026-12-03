import Foundation

/// 공식 목록 창(docs/47 16-52)의 자료와 배치(화면 없이 시험한다). 반복 연습 중인 상황의 공식들을 한 줄씩 보이고, 줄을
/// 누르면 그 공식을 따라 칠 공식으로 고른다(고른 줄을 다시 누르면 끈다). 그리기는 앱(`AlgsPanel`)이 한다.
public struct AlgList: Equatable, Sendable {
  public struct Row: Equatable, Sendable {
    public let alg: String
    /// 수 개수(큐브 돌리기 빼고)
    public let moves: Int
    public let selected: Bool

    public init(alg: String, moves: Int, selected: Bool) {
      self.alg = alg
      self.moves = moves
      self.selected = selected
    }
  }

  /// 창 머리(단계 · 상황 이름)
  public let title: String
  public let rows: [Row]

  public init(title: String, rows: [Row]) {
    self.title = title
    self.rows = rows
  }

  /// 코어 글(줄마다 「공식\t수 개수\t고름(1·0)」) → 줄들. 꼴이 틀린 줄은 버린다
  public static func rows(from text: String) -> [Row] {
    text.split(separator: "\n").compactMap { line in
      let f = line.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
      guard f.count == 3, !f[0].isEmpty, let k = Int(f[1]) else { return nil }
      return Row(alg: f[0], moves: k, selected: f[2] == "1")
    }
  }

  public var selectedIndex: Int? { rows.firstIndex(where: \.selected) }

  /// 「14수」
  public static func movesText(_ k: Int) -> String { "\(k)수" }

  // MARK: 배치(pt, 위에서부터)

  public static let width: CGFloat = 340
  public static let pad: CGFloat = 12
  public static let headerHeight: CGFloat = 34
  public static let rowHeight: CGFloat = 28
  /// 줄이 많아도 이만큼만 보인다(넘치면 창 안에서 넘긴다)
  public static let maxRows = 12

  public var height: CGFloat {
    Self.headerHeight + CGFloat(min(max(rows.count, 1), Self.maxRows)) * Self.rowHeight + Self.pad / 2
  }

  /// 줄 i의 자리(위에서부터, 창 안 좌표)
  public func rowRect(_ i: Int) -> CGRect {
    CGRect(x: 0, y: Self.headerHeight + CGFloat(i) * Self.rowHeight, width: Self.width, height: Self.rowHeight)
  }

  /// 위에서부터 잰 높이 y에 있는 줄(없으면 nil)
  public func row(atY y: CGFloat) -> Int? {
    guard y >= Self.headerHeight else { return nil }
    let i = Int((y - Self.headerHeight) / Self.rowHeight)
    return rows.indices.contains(i) ? i : nil
  }
}

/// 단축키 표 위 줄(키, 하는 일). 공식 연습 중에는 힌트 대신 공식 목록(F2)
public enum KeysTopLine {
  public static func items(scramble: String, undo: String, practicing: Bool) -> [(keys: String, what: String)] {
    var out: [(String, String)] = [(scramble, "섞기"), (undo, "되돌리기")]
    out.append(practicing ? ("F2", "공식 목록") : ("\\", "힌트"))
    out.append(("F1, Esc", "닫기"))
    return out.filter { !$0.0.isEmpty }
  }
}
