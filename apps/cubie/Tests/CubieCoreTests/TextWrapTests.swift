import AppKit
import Testing

@testable import CubieCore

/// 숫자와 단위를 갈라 줄을 바꾸지 않게 하는 도우미(docs/52 5-8 「숫자와 단위」)
struct TextWrapTests {
  /// 줄바꿈 막는 글자를 「+」로 보이게 바꾼다(실패 메시지에서 어디에 들었는지 읽히게)
  func shown(_ s: String) -> String {
    String(TextWrap.keepNumberUnits(s).map { $0 == TextWrap.joiner ? "+" : $0 })
  }

  @Test func numberStaysWithItsHangulUnit() {
    #expect(shown("힌트를 쓴 판이 든 5판은") == "힌트를 쓴 판이 든 5+판은")
    #expect(shown("12판") == "12+판")
    #expect(shown("3초") == "3+초")
  }

  @Test func rangesAndTimesStayInOnePiece() {
    #expect(shown("7~11번") == "7+~+11+번")
    #expect(shown("12.34초") == "12+.+34+초")
    #expect(shown("1:05.20") == "1+:+05+.+20")
    #expect(shown("3×3 기록") == "3+×+3 기록")
    #expect(shown("상위 0.42% · 1,209명") == "상위 0+.+42+% · 1+,+209+명")
  }

  @Test func spacedWordsCanStillBreak() {
    // 띄어 쓴 자리, 글자끼리, 숫자 없는 글은 그대로
    #expect(shown("5 판") == "5 판")
    #expect(shown("최고 5판 평균") == "최고 5+판 평균")
    #expect(shown("큐브에 키 입력이 있는 동안만 재요.") == "큐브에 키 입력이 있는 동안만 재요.")
    #expect(shown("R U R'") == "R U R'")
  }

  @Test func hangulHyphenWordsStayInOnePiece() {
    // F2L 공식 연습 이름(「위- / 뒤」로 갈리던 고르기 카드). 뒤 쉼표와 띄어 쓴 자리는 그대로 끊을 수 있다
    #expect(shown("엣지 블럭 위-뒤, 초록이 위") == "엣지 블럭 위+-+뒤, 초록이 위")
    #expect(shown("앞-왼쪽 위") == "앞+-+왼쪽 위")
    // 한쪽이라도 한글이 아니면 그대로(사이트 `hyphenRanges`와 같은 기준)
    #expect(shown("R-U") == "R-U")
    #expect(shown("R-위") == "R-위")
    #expect(shown("위-R") == "위-R")
    // 덩이가 12자를 넘으면 묶지 않는다(상자를 넘치지 않게, 사이트 `GLUE_MAX_CHARS`)
    #expect(shown("가-" + String(repeating: "나", count: 10)) == "가+-+" + String(repeating: "나", count: 10))
    #expect(shown("가-" + String(repeating: "나", count: 11)) == "가-" + String(repeating: "나", count: 11))
    #expect(TextWrap.keepNumberUnits(TextWrap.keepNumberUnits("위-앞")) == TextWrap.keepNumberUnits("위-앞"))
  }

  @Test func latinAndHangulInOneWordStayTogether() {
    #expect(shown("T퍼뮤와 OLL 연습") == "T+퍼뮤와 OLL 연습")
    #expect(shown("면U를") == "면+U+를")
  }

  @Test func bracketsStayWithTheWordBeforeAndTheJosaAfter() {
    // 여는 괄호는 앞 낱말과(괄호 안 빈칸에서는 끊을 수 있다), 닫는 낫표는 뒤 조사와. 사이트 `openBracketRanges`·`bracketJosaRanges`
    #expect(shown("뒤 살짝 보기(누르는 동안)") == "뒤 살짝 보기+(+누르는 동안)")
    #expect(shown("「키 지정」으로 놓아 주세요.") == "「키 지정」+으로 놓아 주세요.")
    #expect(shown("카드(손패)가") == "카드+(+손패+)+가")
    // 괄호 앞에 빈칸이 있거나 닫는 것 뒤가 한글이 아니면 그대로
    #expect(shown("모서리 (흰색 앞)") == "모서리 (흰색 앞)")
    // 낱말이 12자를 넘으면 앞 낱말은 묶지 않고, 닫는 괄호와 뒤 글만 묶는다
    let long = String(repeating: "나", count: 10)
    #expect(shown("가(\(long)") == "가+(+\(long)")
    #expect(shown("가(나\(long)") == "가(나\(long)")
    #expect(shown("가(\(long)나)에") == "가(\(long)나)+에")
    #expect(TextWrap.keepNumberUnits(TextWrap.keepNumberUnits("카드(손패)가")) == TextWrap.keepNumberUnits("카드(손패)가"))
  }

  @Test func appKitKeepsBracketsWithTheirWords() {
    // 키 배치 편집기 동작 이름·알림, 2단계 PLL 카드 이름. 낱말이 통째로 들어가는 폭부터 1pt씩 바꿔 가며 잰다
    func bad(_ s: String) -> [String] {
      stride(from: 80, through: 240, by: 1).compactMap { w in
        let lines = laidOutLines(s, width: CGFloat(w))
        let starts = ["(", "으로", "퍼뮤"]
        return lines.dropFirst().contains { l in starts.contains { l.hasPrefix($0) } } ? "\(w): \(lines)" : nil
      }
    }
    for s in [
      "아래 살짝 보기(누르는 동안)", "코너: 헤드라이트 하나(이웃 바꾸기, T퍼뮤)", "키가 없는 동작: U. 「키 지정」으로 놓아 주세요.",
    ] {
      #expect(bad(TextWrap.keepNumberUnits(s)) == [], "\(s)")
      // 묶지 않으면 AppKit이 끊는다(이 시험이 실패할 수 있다는 확인)
      #expect(!bad(s).isEmpty, "\(s)")
    }
  }

  @Test func nameNoteMovesDownAsOnePiece() {
    // 이름 칸: 빈칸이 든 괄호 풀이는 앞에서 줄을 바꾸고, 한 줄에 들어가면 안에서 갈리지 않는다. 폭을 1pt씩 바꿔 잰다
    let font = NSFont.systemFont(ofSize: 12)
    func width(_ s: String) -> CGFloat { (s as NSString).size(withAttributes: [.font: font]).width }
    for (head, note) in [
      ("뒤 살짝 보기", "(누르는 동안)"), ("코너: 헤드라이트 하나", "(이웃 바꾸기, T퍼뮤)"), ("OLL 24 T", "(크로스 T)"),
    ] {
      for w in stride(from: ceil(max(width(note), 60)) + 1, to: width(head + note), by: 1) {
        let shown = TextWrap.keepName(head + note) { width($0) <= w }
        let last = laidOutLines(shown, width: w).last?.map { $0 == "\u{00A0}" ? " " : String($0) }.joined()
          .replacingOccurrences(of: "\u{200B}", with: "")
        #expect(last == note, "\(w)")
      }
    }
  }

  @Test func namesWithoutASpacedNoteAreDrawnLikeSentences() {
    // 빈칸 없는 괄호, 괄호 뒤에 글이 이어지는 이름, 괄호 앞에 빈칸이 있는 이름(사이트 `nameNoteAt`과 같은 예)
    for s in ["OLL 22 파이(Pi)", "축소법(처음 맞추기) 해법", "모서리 (흰색 앞)"] {
      #expect(TextWrap.keepName(s) { _ in true } == TextWrap.keepNumberUnits(s))
    }
    // 칸보다 긴 풀이는 안에서 줄을 바꿀 수 있게 빈칸을 남긴다
    #expect(TextWrap.keepName("뒤 보기(누르는 동안)") { _ in false }.hasSuffix("(누르는 동안)"))
  }

  /// AppKit이 실제로 나눈 줄(고르기 카드 이름과 같은 글꼴·줄바꿈 설정)
  private func laidOutLines(_ s: String, width: CGFloat) -> [String] {
    let p = NSMutableParagraphStyle()
    p.alignment = .center
    p.lineBreakMode = .byWordWrapping
    p.lineBreakStrategy = .hangulWordPriority
    let storage = NSTextStorage(
      string: s, attributes: [.font: NSFont.systemFont(ofSize: 12), .paragraphStyle: p])
    let layout = NSLayoutManager()
    let box = NSTextContainer(size: NSSize(width: width, height: 10_000))
    box.lineFragmentPadding = 0
    layout.addTextContainer(box)
    storage.addLayoutManager(layout)
    layout.ensureLayout(for: box)
    var lines: [String] = []
    let all = storage.string as NSString
    layout.enumerateLineFragments(forGlyphRange: NSRange(location: 0, length: layout.numberOfGlyphs)) {
      _, _, _, glyphs, _ in
      let chars = layout.characterRange(forGlyphRange: glyphs, actualGlyphRange: nil)
      lines.append(
        all.substring(with: chars).replacingOccurrences(of: String(TextWrap.joiner), with: "")
          .trimmingCharacters(in: .whitespaces))
    }
    return lines
  }

  /// 붙임표 뒤에서 갈리거나 「·」가 줄 첫머리에 온 줄 바꿈(「폭: 앞 줄 / 뒷 줄」)
  private func badBreaks(_ s: String) -> [String] {
    var bad: [String] = []
    for w in stride(from: 40, through: 220, by: 1) {
      let lines = laidOutLines(s, width: CGFloat(w))
      for (a, b) in zip(lines, lines.dropFirst()) where a.hasSuffix("-") || b.hasPrefix("·") {
        bad.append("\(w): \(a) / \(b)")
      }
    }
    return bad
  }

  @Test func appKitKeepsF2lNamePiecesTogether() {
    // F2L 공식 연습 이름(사이트가 만든 글, 「·」 앞은 줄바꿈 없는 빈칸 U+00A0). 폭 40~220pt를 1pt씩 바꿔 가며 잰다
    let names = [
      "F2L 1 코너 블럭 흰색 오른쪽\u{00A0}· 엣지 블럭 위-뒤, 초록이 위",
      "F2L 3 코너 블럭 흰색 앞\u{00A0}· 엣지 블럭 위-오른쪽, 초록이 위",
      "F2L 35 코너 블럭이 자리에, 흰색 오른쪽\u{00A0}· 엣지 블럭 위-오른쪽, 초록이 위",
    ]
    for n in names { #expect(badBreaks(TextWrap.keepNumberUnits(n)) == [], "\(n)") }
    // 묶지 않으면 AppKit은 붙임표 뒤에서 갈리고, 보통 빈칸이면 「·」가 줄 첫머리에 온다(이 시험이 실패할 수 있다는 확인)
    // OS 글꼴·판이 바뀌어 아래 두 줄만 깨지면 제품이 아니라 이 대조 예시(글·폭 범위)를 고친다
    #expect(!badBreaks(names[1]).isEmpty)
    #expect(!badBreaks(TextWrap.keepNumberUnits("F2L 3 코너 블럭 흰색 앞 · 엣지 블럭 위-오른쪽, 초록이 위")).isEmpty)
  }

  @Test func joinerHasNoWidthAndIsNotDoubled() {
    let once = TextWrap.keepNumberUnits("5판")
    #expect(TextWrap.keepNumberUnits(once) == once)
    #expect(once.replacingOccurrences(of: String(TextWrap.joiner), with: "") == "5판")
  }
}
