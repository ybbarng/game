import Testing

@testable import CubieCore

/// 「연습할 상황 고르기」 창의 판단과 배치(docs/47 16-61)
struct PracticePickerTests {
  private let pll = PracticeStageItem(
    id: "pll", title: "PLL", group: "CFOP",
    cases: PracticeStageItem.cases(from: "pll-ua\tUa 퍼뮤\tedges-only\npll-ub\tUb 퍼뮤\tedges-only\npll-t\tT 퍼뮤\tadjacent"))
  private var stages: [PracticeStageItem] {
    [
      PracticeStageItem(id: "beginner-cross", title: "십자", group: "처음 맞추기"),
      PracticeStageItem(id: "f2l", title: "F2L", group: "CFOP"),
      pll,
    ]
  }

  @Test func 카드는_모든_상황_섞어서_다음에_상황들() {
    #expect(
      PracticePicker.cards(pll).map(\.title) == ["모든 상황 섞어서", "Ua 퍼뮤", "Ub 퍼뮤", "T 퍼뮤"])
    #expect(PracticePicker.cards(pll).map(\.caseID) == ["", "pll-ua", "pll-ub", "pll-t"])
  }

  @Test func 왼쪽_목록은_해법마다_단계들() {
    let g = PracticePicker.groups(stages)
    #expect(g.map(\.group) == ["처음 맞추기", "CFOP"])
    #expect(g[1].stages.map(\.id) == ["f2l", "pll"])
  }

  @Test func 열면_지금_하는_단계와_상황이_골라져_있다() {
    #expect(PracticePicker.initial(stages: stages, practice: "pll", practiceCase: "pll-ub") == ("pll", 2))
    // 섞어서는 맨 앞 카드
    #expect(PracticePicker.initial(stages: stages, practice: "pll", practiceCase: "") == ("pll", 0))
    // 연습 밖·다른 크기 단계면 첫 단계 첫 카드
    #expect(PracticePicker.initial(stages: stages, practice: nil, practiceCase: "") == ("beginner-cross", 0))
    #expect(PracticePicker.initial(stages: stages, practice: "ortega-oll", practiceCase: "") == ("beginner-cross", 0))
    #expect(PracticePicker.picked(pll, practice: "f2l", practiceCase: "") == nil)
  }

  @Test func 화살표는_격자를_따라_옮기고_끝에서_멈춘다() {
    #expect(PracticePicker.move(0, .right, columns: 4, count: 10) == 1)
    #expect(PracticePicker.move(0, .left, columns: 4, count: 10) == 0)
    #expect(PracticePicker.move(1, .down, columns: 4, count: 10) == 5)
    #expect(PracticePicker.move(7, .down, columns: 4, count: 10) == 7)
    #expect(PracticePicker.move(5, .up, columns: 4, count: 10) == 1)
    #expect(PracticePicker.move(9, .right, columns: 4, count: 10) == 9)
  }

  @Test func 격자는_폭에_맞춰_열_수를_줄이고_카드가_겹치지_않는다() {
    // 창 처음 너비·가장 작은 너비에서 목록과 세로 막대(15)를 뺀 폭
    let wide = PracticePicker.Grid(width: SheetSize.picker.width - PracticePicker.listWidth - 1 - 15)
    let narrow = PracticePicker.Grid(width: SheetSize.picker.minWidth - PracticePicker.listWidth - 1 - 15)
    #expect(wide.columns == 4)
    #expect(narrow.columns == 2)
    for g in [wide, narrow] {
      #expect(g.card >= PracticePicker.Grid.minCard)
      let a = g.frame(0)
      let b = g.frame(1)
      #expect(b.x >= a.x + a.width)
      let below = g.frame(g.columns)
      #expect(below.y >= a.y + a.height)
      #expect(g.index(x: a.x + 1, y: a.y + 1, count: 5) == 0)
      #expect(g.index(x: a.x + a.width + 1, y: a.y + 1, count: 5) == nil)
    }
    // 아주 좁아도 한 열
    #expect(PracticePicker.Grid(width: 40).columns == 1)
  }

  @Test func 이름이_길면_이름_칸이_늘어나_카드가_길어진다() {
    let base = PracticePicker.Grid(width: 500)
    let long = PracticePicker.Grid(width: 500, nameRoom: 75)
    #expect(long.nameRoom == 75)
    #expect(long.cardHeight == base.cardHeight + 75 - PracticePicker.Grid.nameHeight)
    #expect(long.frame(long.columns).y >= long.frame(0).y + long.cardHeight)
    // 짧은 이름이어도 두 줄 자리는 둔다
    #expect(PracticePicker.Grid(width: 500, nameRoom: 10).nameRoom == PracticePicker.Grid.nameHeight)
  }

  /// 3×3 스티커 자리(코어 `cube_topology` 차례: 면 U R F D L B, 면마다 줄·칸)
  private func slots3() -> [PracticePicker.Slot] {
    let normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]
    var out: [PracticePicker.Slot] = []
    for nrm in normals {
      for r in 0..<3 {
        for c in 0..<3 {
          // 면 위의 두 축 자리(차례는 이 시험에서 상관없다: 그림에 들어가는 칸 수와 자리만 본다)
          let (u, v) = (c * 2 - 2, 2 - r * 2)
          let pos: [Int] =
            nrm[0] != 0 ? [nrm[0] * 2, v, u] : nrm[1] != 0 ? [u, nrm[1] * 2, v] : [u, v, nrm[2] * 2]
          out.append(.init(pos2: pos, normal: nrm))
        }
      }
    }
    return out
  }

  @Test func 윗면_평면도는_윗면_아홉_칸과_옆면_윗줄_열두_칸만_그린다() {
    let slots = slots3()
    let colors = slots.indices.map { UInt8($0 / 9) }
    let q = PracticePicker.topQuads(n: 3, slots: slots, colors: colors)
    #expect(q.count == 9 + 12)
    #expect(q.filter { $0.color == 0 }.count == 9)
    // 아랫면(3)은 그리지 않는다(전개도가 아니다)
    #expect(!q.contains { $0.color == 3 })
    #expect(q.allSatisfy { $0.points.allSatisfy { p in p.allSatisfy { (0...1).contains($0) } } })
  }

  @Test func 입체_그림은_위_앞_오른쪽_세_면만_몸통과_스티커로() {
    let slots = slots3()
    let colors = slots.indices.map { UInt8($0 / 9) }
    let q = PracticePicker.cubeQuads(n: 3, slots: slots, colors: colors)
    #expect(q.filter { $0.color == PracticePicker.body }.count == 3)
    // U(0)·R(1)·F(2) 스티커 27칸, 보이지 않는 면 D·L·B는 없다
    #expect(Set(q.map(\.color)) == [0, 1, 2, PracticePicker.body])
    #expect(q.count == 3 + 27)
    let xs = q.flatMap { $0.points.map { $0[0] } }
    let ys = q.flatMap { $0.points.map { $0[1] } }
    #expect(abs((xs.min() ?? -1) - 0) < 1e-9 || abs((ys.min() ?? -1) - 0) < 1e-9)
    #expect(xs.allSatisfy { (0...1.000001).contains($0) } && ys.allSatisfy { (0...1.000001).contains($0) })
    // 윗면은 그림 위쪽에 있다(위가 0)
    let topY = q.filter { $0.color == 0 }.flatMap { $0.points.map { $0[1] } }.reduce(0, +)
    let frontY = q.filter { $0.color == 2 }.flatMap { $0.points.map { $0[1] } }.reduce(0, +)
    #expect(topY < frontY)
  }
}
