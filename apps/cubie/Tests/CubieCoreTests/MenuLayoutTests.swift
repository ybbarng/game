import Testing

@testable import CubieCore

struct MenuLayoutTests {
  /// 웹이 보내는 연습 단계(사이트 `practice/stages.ts` 차례 일부)
  private let stages = [
    PracticeStageItem(id: "beginner-cross", title: "십자", group: "처음 맞추기"),
    PracticeStageItem(id: "beginner-second", title: "2층", group: "처음 맞추기"),
    PracticeStageItem(id: "f2l", title: "F2L", group: "CFOP"),
    PracticeStageItem(id: "2look-oll", title: "2단계 OLL", group: "CFOP"),
  ]

  private func titles(_ entries: [MenuEntry]) -> [String] {
    entries.map { e in
      switch e {
      case .separator: "—"
      case .profile: "(프로필)"
      case .hotKeyWarning: "(경고)"
      case .installUpdate: "(새 판)"
      case .toggleVisible: "(숨기기·보이기)"
      case .windowSizes: "(창 크기 넷)"
      case .practiceGroup(let g): "[\(g)]"
      default: e.title ?? "?"
      }
    }
  }

  @Test func 메뉴_막대_메뉴의_차례() {
    let m = MenuLayout.main(
      forWindow: false, hotKeyOK: true, pendingUpdate: false, updaterAvailable: true, practiceAvailable: true,
      placeAvailable: true)
    #expect(
      titles(m) == [
        "(프로필)", "—",
        "큐브로 가기", "(숨기기·보이기)", "—",
        "섞기", "맞춘 상태로", "힌트", "공식 연습", "상황 놓기", "큐브 크기", "—",
        "기록 보기", "티어표", "—",
        "대결하기", "배우기", "—",
        "창", "키 배치·색…", "단축키 보기", "—",
        "다시 불러오기", "업데이트 확인…", "Cubie 끝내기",
      ])
  }

  @Test func 오른쪽_클릭_메뉴는_큐브로_가기와_업데이트_확인이_없고_끝내기는_맨_끝에() {
    let m = MenuLayout.main(
      forWindow: true, hotKeyOK: true, pendingUpdate: false, updaterAvailable: true, practiceAvailable: true,
      placeAvailable: true)
    #expect(
      titles(m) == [
        "섞기", "맞춘 상태로", "힌트", "공식 연습", "상황 놓기", "큐브 크기", "—",
        "기록 보기", "티어표", "—",
        "대결하기", "배우기", "—",
        "창", "키 배치·색…", "단축키 보기", "—",
        "다시 불러오기", "Cubie 끝내기",
      ])
  }

  @Test func 끝내기는_어느_메뉴에서도_맨_끝에_있다() {
    // 메뉴 막대 아이콘이 가려지면 오른쪽 클릭 메뉴가 앱을 끄는 유일한 길이다(2026-11-16)
    for forWindow in [false, true] {
      for hotKeyOK in [false, true] {
        for pending in [false, true] {
          for avail in [false, true] {
            let m = MenuLayout.main(
              forWindow: forWindow, hotKeyOK: hotKeyOK, pendingUpdate: pending, updaterAvailable: avail,
              practiceAvailable: avail)
            #expect(m.last == .quit)
            #expect(m.filter { $0 == .quit }.count == 1)
          }
        }
      }
    }
  }

  @Test func 경고와_새_판은_맨_위에() {
    let bar = MenuLayout.main(forWindow: false, hotKeyOK: false, pendingUpdate: true, updaterAvailable: true, practiceAvailable: true)
    #expect(
      Array(bar.prefix(7)) == [.profile, .separator, .hotKeyWarning, .separator, .installUpdate, .separator, .focus])
    // 오른쪽 클릭 메뉴에도 단축키 경고와 새 판 알림이 맨 위에 보인다(메뉴 막대 아이콘이 가려지면 이 메뉴가 유일한 길, 2026-11-16)
    let win = MenuLayout.main(forWindow: true, hotKeyOK: false, pendingUpdate: true, updaterAvailable: true, practiceAvailable: true)
    #expect(Array(win.prefix(5)) == [.hotKeyWarning, .separator, .installUpdate, .separator, .scramble])
    #expect(!win.contains(.checkForUpdates))
    // 프로필 칸은 앱 전체의 것이라 메뉴 막대 메뉴에만
    #expect(!win.contains(.profile))
  }

  @Test func 업데이트를_못_쓰면_업데이트_확인이_없다() {
    let m = MenuLayout.main(forWindow: false, hotKeyOK: true, pendingUpdate: false, updaterAvailable: false, practiceAvailable: true)
    #expect(Array(m.suffix(2)) == [.reload, .quit])
  }

  @Test func 창_하위_메뉴의_차례() {
    #expect(
      titles(MenuLayout.window(multipleScreens: false)) == [
        "(창 크기 넷)", "—", "거울", "—", "자리 처음으로",
      ])
    #expect(
      titles(MenuLayout.window(multipleScreens: true)) == [
        "(창 크기 넷)", "—", "화면 옮기기", "거울", "—", "자리 처음으로",
      ])
  }

  @Test func 구분선은_처음_끝에_없고_겹치지_않는다() {
    var all: [[MenuEntry]] = [
      MenuLayout.window(multipleScreens: false), MenuLayout.window(multipleScreens: true),
      MenuLayout.practice(stages: stages), MenuLayout.practice(stages: []),
      MenuLayout.practiceCases(
        PracticeStageItem(id: "pll", title: "PLL", group: "CFOP", cases: PracticeStageItem.cases(from: pllCases))),
      MenuLayout.practiceCases(PracticeStageItem(id: "x", title: "빈", group: "g")),
    ]
    all += PlaceSetItem.list(from: placeText).map(MenuLayout.placeCases)
    for forWindow in [false, true] {
      for hotKeyOK in [false, true] {
        for pending in [false, true] {
          for avail in [false, true] {
            all.append(
              MenuLayout.main(
                forWindow: forWindow, hotKeyOK: hotKeyOK, pendingUpdate: pending, updaterAvailable: avail,
                practiceAvailable: avail, placeAvailable: avail))
          }
        }
      }
    }
    for m in all {
      #expect(m.first != .separator)
      #expect(m.last != .separator)
      #expect(!zip(m, m.dropFirst()).contains { $0 == .separator && $1 == .separator })
    }
  }

  @Test func 거울과_창_항목은_맨_위가_아니라_창_안에() {
    let m = MenuLayout.main(forWindow: false, hotKeyOK: true, pendingUpdate: false, updaterAvailable: true, practiceAvailable: true)
    for e in [MenuEntry.mirror, .windowSizes, .moveScreen, .resetFrame] {
      #expect(!m.contains(e))
    }
  }

  @Test func 공식_연습_하위_메뉴는_묶음마다_이름_줄과_단계_맨_아래_공식_목록과_연습_끝내기() {
    #expect(
      titles(MenuLayout.practice(stages: stages)) == [
        "[처음 맞추기]", "십자", "2층", "—",
        "[CFOP]", "F2L", "2단계 OLL", "—",
        "공식 목록", "연습 끝내기",
      ])
    #expect(MenuLayout.practice(stages: stages)[1] == .practiceStage(id: "beginner-cross", title: "십자"))
    #expect(!MenuLayout.practice(stages: stages).contains { $0.title == "보고 치기" })
  }

  /// 코어 `cubie_practice_cases` 꼴(상황 id·상황 이름·모양 묶음)
  private let pllCases = [
    "pll-ua\tUa 퍼뮤\tedges-only",
    "pll-ub\tUb 퍼뮤\tedges-only",
    "pll-t\tT 퍼뮤\tadjacent",
    "칸이 모자람",
    "\t빈 id\tx",
  ].joined(separator: "\n")

  @Test func 단계_하위_메뉴는_섞어서_다음에_상황마다_한_줄_모양_묶음_사이에_구분선() {
    let stage = PracticeStageItem(id: "pll", title: "PLL", group: "CFOP", cases: PracticeStageItem.cases(from: pllCases))
    #expect(stage.cases.map(\.id) == ["pll-ua", "pll-ub", "pll-t"])
    let m = MenuLayout.practiceCases(stage)
    #expect(titles(m) == ["모든 상황 섞어서", "—", "Ua 퍼뮤", "Ub 퍼뮤", "—", "T 퍼뮤"])
    #expect(m[3] == .practiceCase(stage: "pll", id: "pll-ub", title: "Ub 퍼뮤"))
    // 묶음이 없는 상황들은 섞어서 아래 구분선 하나뿐
    let plain = PracticeStageItem(
      id: "beginner-cross", title: "십자", group: "처음 맞추기",
      cases: PracticeStageItem.cases(from: "a\t가\t\nb\t나\t"))
    #expect(titles(MenuLayout.practiceCases(plain)) == ["모든 상황 섞어서", "—", "가", "나"])
  }

  @Test func 상황을_고르면_그_단계와_상황_id로_섞어서는_빈_상황_id로_연다() {
    let stage = PracticeStageItem(id: "pll", title: "PLL", group: "CFOP", cases: PracticeStageItem.cases(from: pllCases))
    let m = MenuLayout.practiceCases(stage)
    let picks = m.compactMap(MenuLayout.drillPick).map { "\($0.stage)/\($0.caseID)" }
    #expect(picks == ["pll/", "pll/pll-ua", "pll/pll-ub", "pll/pll-t"])
    #expect(MenuLayout.drillPick(.practiceStage(id: "pll", title: "PLL")) == nil)
    #expect(MenuLayout.drillPick(.practiceStop) == nil)
  }

  @Test func 옛_화면이면_공식_연습이_없다() {
    let m = MenuLayout.main(
      forWindow: false, hotKeyOK: true, pendingUpdate: false, updaterAvailable: true, practiceAvailable: false)
    #expect(!m.contains(.practice))
    #expect(m.contains(.hint))
  }

  /// 코어 `cubie_place_menu` 꼴(단계 id·단계 이름·상황 id·상황 이름·모양 묶음)
  private let placeText = [
    "2look-oll\t2단계 OLL\t2look-oll-line\t엣지: 가로줄\tedges",
    "2look-oll\t2단계 OLL\t2look-oll-l\t엣지: ㄱ자(작은 L)\tedges",
    "2look-oll\t2단계 OLL\t2look-oll-h\t코너: H 모양\tcorners",
    "pll\tPLL\tpll-ua\tUa 퍼뮤\tedges-only",
    "pll\tPLL\tpll-t\tT 퍼뮤\tadjacent",
    "pll\t칸이 모자람",
    "\t빈 단계\tx\ty\t",
  ].joined(separator: "\n")

  @Test func 상황_놓기는_묶음_하위_메뉴_안에_상황_모양_묶음_사이에_구분선() {
    let sets = PlaceSetItem.list(from: placeText)
    #expect(sets.map(\.id) == ["2look-oll", "pll"])
    #expect(titles(MenuLayout.place(sets: sets)) == ["2단계 OLL", "PLL"])
    #expect(
      titles(MenuLayout.placeCases(sets[0])) == ["엣지: 가로줄", "엣지: ㄱ자(작은 L)", "—", "코너: H 모양"])
    #expect(MenuLayout.placeCases(sets[1]).last == .placeCase(set: "pll", id: "pll-t", title: "T 퍼뮤"))
    #expect(PlaceSetItem.list(from: "").isEmpty)
  }

  @Test func 상황_놓기_묶음이_없으면_메뉴에_없다() {
    let m = MenuLayout.main(
      forWindow: false, hotKeyOK: true, pendingUpdate: false, updaterAvailable: true, practiceAvailable: true)
    #expect(!m.contains(.place))
    #expect(m.contains(.reset))
  }

  @Test func 맞춘_상태로_키는_기본_배치면_Shift_Enter_사용자_배치는_Esc_자리를_고르지_않는다() {
    #expect(StoredKeymap(preset: "twoHand").resetKey == .init(code: "Enter", shift: true, action: "reset"))
    #expect(StoredKeymap(preset: "notation").resetKey == .init(code: "Enter", shift: true, action: "reset"))
    let custom = StoredKeymap(
      preset: "custom",
      bindings: [
        .init(code: "Escape", action: "reset"), .init(code: "KeyR", shift: true, action: "reset"),
      ])
    #expect(custom.resetKey == .init(code: "KeyR", shift: true, action: "reset"))
    #expect(StoredKeymap(preset: "custom", bindings: [.init(code: "Escape", action: "reset")]).resetKey == nil)
  }

  @Test func 연습_단계_목록_읽기는_틀린_줄을_버린다() {
    let rows: [[String: Any]] = [
      ["id": "f2l", "title": "F2L", "group": "CFOP"],
      ["id": "", "title": "빈", "group": "CFOP"],
      ["title": "id 없음", "group": "CFOP"],
      ["id": "oll", "title": 3, "group": "CFOP"],
    ]
    #expect(PracticeStageItem.list(from: rows) == [PracticeStageItem(id: "f2l", title: "F2L", group: "CFOP")])
    #expect(PracticeStageItem.list(from: nil).isEmpty)
    #expect(PracticeStageItem.list(from: "x").isEmpty)
  }
}
