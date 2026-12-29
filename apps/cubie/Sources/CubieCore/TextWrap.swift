import Foundation

/// 앱 글의 줄바꿈 도우미(docs/52 5-8 「숫자와 단위」). AppKit의 낱말 단위 줄바꿈(`.hangulWordPriority`)은 숫자와 바로 붙은
/// 한글 사이도 끊을 수 있는 자리로 봐서, 좁은 창에서 「힌트를 쓴 판이 든 5 / 판은」처럼 숫자와 단위가 갈렸다. 그런 자리에
/// 줄바꿈을 막는 글자(U+2060 WORD JOINER, 폭 없음)를 넣어 「5판」「7~11번」「12.34초」가 한 덩이로 남게 한다.
/// 앱 글을 그리는 공통 자리(`NUI.attributed`·`NUI.paragraph`, 말풍선 `HintBubble`, 키 그림 아래 글)가 부른다.
/// 한글 사이 붙임표로 이은 자리 이름(「위-오른쪽」)도 같은 글자로 묶는다: AppKit은 붙임표 뒤를 줄바꿈 자리로 봐서 F2L 공식 연습
/// 고르기 카드가 「엣지 블럭 위- / 뒤」로 갈렸다(2026-12-14). 사이트 `lib/bracket-josa.ts` `hyphenRanges`와 같은 기준이다:
/// 붙임표 양쪽이 모두 한글인 덩이만, 덩이가 `hyphenMaxChars`자 안일 때만 묶는다(「R-위」는 묶지 않는다)
///
/// 낱말 바로 뒤 여는 괄호·낫표 앞(「뒤 살짝 보기 / (누르는 동안)」)과 닫는 괄호·낫표 뒤 조사 앞(「「키 지정」 / 으로」)도 AppKit이
/// 끊는다(2026-12-26, 폭을 1pt씩 바꿔 잼). 사이트 `openBracketRanges`·`bracketJosaRanges`와 같은 자리를 묶는다.
/// 다만 「·」로 이은 낱말이 `hyphenMaxChars`자를 넘으면 사이트는 「·」 뒤에서 나눈 조각마다 여는 괄호를 묶고, 앱은 묶지 않는다
public enum TextWrap {
  /// 줄바꿈 막는 글자(폭 없음)
  public static let joiner: Character = "\u{2060}"

  /// 숫자 사이에 붙어 한 값을 이루는 글자(소수점·분:초·범위·크기·백분율)
  static let numberGlue: Set<Character> = [".", ":", "~", "×", "%", ","]

  /// 닫는 괄호·낫표와 짝이 되는 여는 것
  static let openOf: [Character: Character] = [")": "(", "」": "「", "』": "『"]

  /// 붙임표 덩이와 괄호 묶음의 글자 수 상한(사이트 `GLUE_MAX_CHARS`와 같다. 더 길면 묶지 않아 상자를 넘치지 않는다).
  /// 두 값이 같은지는 웹 시험 `cube/native/text-wrap-parity.test.ts`가 본다
  static let hyphenMaxChars = 12

  /// 숫자와 그 뒤에 붙은 한글 단위·숫자 사이 기호, 한글 사이 붙임표, 괄호 묶음에 줄바꿈 막는 글자를 넣는다. 띄어 쓴 자리는 그대로 끊을 수 있다.
  /// 이미 거친 글이 다시 와도 같은 글을 낸다
  public static func keepNumberUnits(_ s: String) -> String {
    let chars = s.filter { $0 != joiner && $0 != breakable }.map { $0 }
    let glued = gluedHyphens(chars)
    let brackets = bracketJoints(chars)
    var out = ""
    for (i, c) in chars.enumerated() {
      if i > 0 {
        let p = chars[i - 1]
        if joins(p, c) || glued.contains(i) || glued.contains(i - 1) || brackets.contains(i) { out.append(joiner) }
      }
      out.append(c)
    }
    return out
  }

  /// 줄을 바꿀 수 있는 자리(폭 없음)
  static let breakable: Character = "\u{200B}"

  /// 이름만 놓이는 칸(동작·공식 이름)의 글. 끝에 빈칸이 든 괄호 풀이가 붙은 이름은 풀이 앞에서 줄을 바꿀 수 있고, 풀이가
  /// 한 줄에 들어가면(`fits`) 풀이 안에서는 바꾸지 않는다(「뒤 살짝 보기 / (누르는 동안)」). 사이트 `KeepName`과 같은 자리다.
  /// 그 밖의 이름은 문장과 같다(`keepNumberUnits`)
  public static func keepName(_ s: String, fits: (String) -> Bool) -> String {
    let plain = String(s.filter { $0 != joiner && $0 != breakable })
    guard let open = noteStart(plain) else { return keepNumberUnits(plain) }
    let note = String(plain[open...])
    let shown =
      fits(note)
      ? note.map { $0 == " " ? "\u{00A0}" : String($0) }.joined(separator: String(joiner)) : keepNumberUnits(note)
    return keepNumberUnits(String(plain[..<open])) + String(breakable) + shown
  }

  /// 이름 끝에 붙은, 빈칸이 든 괄호 풀이의 첫 자리(사이트 `nameNoteAt`)
  static func noteStart(_ s: String) -> String.Index? {
    guard s.hasSuffix(")"), let open = s.lastIndex(of: "("), open > s.startIndex else { return nil }
    let inside = s[s.index(after: open)...].dropLast()
    guard inside.contains(where: \.isWhitespace), !inside.contains(")"), !s[s.index(before: open)].isWhitespace else {
      return nil
    }
    return open
  }

  /// 괄호 묶음 안에서 줄바꿈을 막을 자리들(그 글자 바로 앞). 낱말(빈칸 사이)마다 본다.
  /// - 낱말 첫머리가 아닌 곳에서 괄호가 열리면 낱말 전체(「보기(누르는」)
  /// - 닫는 것 뒤에 한글이 붙으면 닫는 것부터 낱말 끝까지(「지정」으로」), 짝이 같은 낱말 안이면 낱말 첫머리부터
  /// 어느 것이나 `hyphenMaxChars`자까지다. 한글끼리는 AppKit이 끊지 않아 넣지 않는다
  static func bracketJoints(_ chars: [Character]) -> Set<Int> {
    var out = Set<Int>()
    func glue(_ start: Int, _ end: Int) -> Bool {
      guard end - start <= hyphenMaxChars else { return false }
      for k in (start + 1)..<max(start + 1, end) where !(isHangul(chars[k - 1]) && isHangul(chars[k])) { out.insert(k) }
      return true
    }
    var start = 0
    while start < chars.count {
      guard !chars[start].isWhitespace else {
        start += 1
        continue
      }
      var end = start
      while end < chars.count && !chars[end].isWhitespace { end += 1 }
      let word = start..<end
      if let open = word.first(where: { openOf.values.contains(chars[$0]) }), open > start { _ = glue(start, end) }
      if let close = word.first(where: { openOf[chars[$0]] != nil && $0 + 1 < end && isHangul(chars[$0 + 1]) }) {
        let paired = (start..<close).contains { chars[$0] == openOf[chars[close]] }
        if !(paired && glue(start, end)) { _ = glue(close, end) }
      }
      start = end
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
    // 붙여 쓴 영문과 한글(「T퍼뮤」). 사이트 `break-keep`은 끊지 않는다
    return isLatin(a) && isHangul(b) || isHangul(a) && isLatin(b)
  }

  static func isLatin(_ c: Character) -> Bool { c.isASCII && c.isLetter }

  static func isDigit(_ c: Character) -> Bool { c.isASCII && c.isNumber }

  static func isHangul(_ c: Character) -> Bool {
    guard let u = c.unicodeScalars.first?.value else { return false }
    return (0xAC00...0xD7A3).contains(u)
  }
}
