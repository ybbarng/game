import Testing

@testable import CubieCore

/// 공식 목록 창의 자료와 누르기 자리(`AlgList`), 단축키 표 위 줄(`KeysTopLine`)
struct AlgListTests {
  /// 코어 `cubie_game_drill_algs` 꼴(공식·수 개수·고름)
  private let text = [
    "R U R' U' R' F R2 U' R' U' R U R' F'\t14\t0",
    "R2 U R U R' U' R' U' R' U R'\t11\t1",
    "꼴이 틀림\t\t0",
    "\t3\t0",
  ].joined(separator: "\n")

  @Test func 코어_글을_줄로_읽고_틀린_줄은_버린다() {
    let rows = AlgList.rows(from: text)
    #expect(rows.map(\.moves) == [14, 11])
    #expect(rows.map(\.selected) == [false, true])
    #expect(AlgList(title: "PLL · T 퍼뮤", rows: rows).selectedIndex == 1)
    #expect(AlgList.rows(from: "").isEmpty)
    #expect(AlgList.movesText(14) == "14수")
  }

  @Test func 누른_높이로_줄을_찾고_머리와_빈_곳은_줄이_아니다() {
    let list = AlgList(title: "T 퍼뮤", rows: AlgList.rows(from: text))
    #expect(list.row(atY: AlgList.headerHeight / 2) == nil)
    #expect(list.row(atY: AlgList.headerHeight + 1) == 0)
    #expect(list.row(atY: AlgList.headerHeight + AlgList.rowHeight + 1) == 1)
    #expect(list.row(atY: AlgList.headerHeight + AlgList.rowHeight * 2 + 1) == nil)
    #expect(Double(list.rowRect(1).minY) == 62)
  }

  @Test func 창_높이는_줄_수만큼_많으면_열두_줄까지() {
    let one = AlgList(title: "", rows: [.init(alg: "R", moves: 1, selected: false)])
    let many = AlgList(title: "", rows: (0..<30).map { .init(alg: "R\($0)", moves: 1, selected: false) })
    // 머리 34 + 줄 28씩 + 아래 여백 6
    #expect(Double(one.height) == 68)
    #expect(Double(many.height) == 376)
  }

  @Test func 단축키_표_위_줄은_연습_중이면_힌트_대신_공식_목록_F2() {
    let normal = KeysTopLine.items(scramble: "Enter", undo: "Backspace", practicing: false).map { "\($0.keys) \($0.what)" }
    #expect(normal == ["Enter 섞기", "Backspace 되돌리기", "\\ 힌트", "F1, Esc 닫기"])
    let drill = KeysTopLine.items(scramble: "Enter", undo: "", practicing: true).map { "\($0.keys) \($0.what)" }
    #expect(drill == ["Enter 섞기", "F2 공식 목록", "F1, Esc 닫기"])
  }
}
