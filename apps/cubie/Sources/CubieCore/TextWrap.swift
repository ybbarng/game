import Foundation

/// 앱 글의 줄바꿈 도우미(docs/52 5-8 「숫자와 단위」). AppKit의 낱말 단위 줄바꿈(`.hangulWordPriority`)은 숫자와 바로 붙은
/// 한글 사이도 끊을 수 있는 자리로 봐서, 좁은 창에서 「힌트를 쓴 판이 든 5 / 판은」처럼 숫자와 단위가 갈렸다. 그런 자리에
/// 줄바꿈을 막는 글자(U+2060 WORD JOINER, 폭 없음)를 넣어 「5판」「7~11번」「12.34초」가 한 덩이로 남게 한다.
/// 앱 글을 그리는 공통 자리(`NUI.attributed`·`NUI.paragraph`, 말풍선 `HintBubble`, 키 그림 아래 글)가 부른다.
/// 한글 사이 붙임표로 이은 자리 이름(「위-오른쪽」)도 같은 글자로 묶는다: AppKit은 붙임표 뒤를 줄바꿈 자리로 봐서 F2L 공식 연습
/// 고르기 카드가 「엣지 블럭 위- / 뒤」로 갈렸다(2026-12-14). 사이트 `lib/bracket-josa.ts` `hyphenRanges`와 같은 기준이다:
/// 붙임표 양쪽이 모두 한글인 덩이만, 덩이가 `hyphenMaxChars`자 안일 때만 묶는다(「R-위」는 묶지 않는다)
public enum TextWrap {
  /// 줄바꿈 막는 글자(폭 없음)
  public static let joiner: Character = "\u{2060}"

  /// 숫자 사이에 붙어 한 값을 이루는 글자(소수점·분:초·범위·크기·백분율)
  static let numberGlue: Set<Character> = [".", ":", "~", "×", "%", ","]

  /// 붙임표 덩이를 묶는 글자 수 상한(사이트 `GLUE_MAX_CHARS`와 같다. 더 길면 묶지 않아 상자를 넘치지 않는다).
  /// 두 값이 같은지는 웹 시험 `cube/native/text-wrap-parity.test.ts`가 본다
  static let hyphenMaxChars = 12

  /// 숫자와 그 뒤에 붙은 한글 단위·숫자 사이 기호, 한글 사이 붙임표 둘레에 줄바꿈 막는 글자를 넣는다. 띄어 쓴 자리는 그대로 끊을 수 있다
  public static func keepNumberUnits(_ s: String) -> String {
    let chars = Array(s)
    let glued = gluedHyphens(chars)
    var out = ""
    for (i, c) in chars.enumerated() {
      if i > 0 {
        let p = chars[i - 1]
        if joins(p, c) || glued.contains(i) || glued.contains(i - 1) { out.append(joiner) }
      }
      out.append(c)
    }
    return out
  }

  /// 「한글…-한글…(-한글…)」 덩이 안의 붙임표 자리들(덩이가 상한 안일 때만)
  static func gluedHyphens(_ chars: [Character]) -> Set<Int> {
    var out = Set<Int>()
    var i = 0
    while i < chars.count {
      guard isHangul(chars[i]) else {
        i += 1
        continue
      }
      // 한글 덩이 뒤에 「-한글 덩이」가 이어지는 동안 늘린다
      var end = i
      while end < chars.count && isHangul(chars[end]) { end += 1 }
      var hyphens: [Int] = []
      while end + 1 < chars.count && chars[end] == "-" && isHangul(chars[end + 1]) {
        hyphens.append(end)
        end += 1
        while end < chars.count && isHangul(chars[end]) { end += 1 }
      }
      if !hyphens.isEmpty && end - i <= hyphenMaxChars { out.formUnion(hyphens) }
      i = end
    }
    return out
  }

  static func joins(_ a: Character, _ b: Character) -> Bool {
    if isDigit(a) { return isHangul(b) || numberGlue.contains(b) }
    if numberGlue.contains(a) && a != "%" { return isDigit(b) }
    // 「12.5%의」 같은 백분율 뒤 조사
    if a == "%" { return isHangul(b) }
    return false
  }

  static func isDigit(_ c: Character) -> Bool { c.isASCII && c.isNumber }

  static func isHangul(_ c: Character) -> Bool {
    guard let u = c.unicodeScalars.first?.value else { return false }
    return (0xAC00...0xD7A3).contains(u)
  }
}
