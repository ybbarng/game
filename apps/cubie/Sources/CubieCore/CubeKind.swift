/// 큐브 종류(docs/55, docs/47 16-64): 일반 큐브와 그림 큐브(센터 방향까지 맞춰야 다 맞은 3×3). 사이트
/// `apps/web/src/cube/picture/kind.ts`와 같은 이름·같은 규칙이다.
/// - 그림은 3×3에서만 고를 수 있다. 기억한 종류가 그림이어도 다른 크기는 일반으로 연다(기억한 값은 그대로).
/// - 큐브 창은 기록 책(`cube.mini.v1`)의 `kind` 칸에 기억한다(사이트 미니 화면과 같은 칸).
public enum CubeKind: String, CaseIterable, Sendable {
  case normal
  case picture

  /// 메뉴 이름(사이트 `KIND_LABELS`)
  public var label: String {
    switch self {
    case .normal: "일반"
    case .picture: "그림"
    }
  }

  /// 그림 큐브를 고를 수 있는 크기(사이트 `PICTURE_SIZES`)
  public static let pictureSizes: Set<Int> = [3]

  /// 크기 n에서 고를 수 있는 종류(사이트 `kindsFor`)
  public static func kinds(for n: Int) -> [CubeKind] {
    pictureSizes.contains(n) ? allCases : [.normal]
  }

  /// 크기 n의 큐브 창이 열 종류(사이트 `kindFor`): 기억한 종류가 그 크기에 있으면 그것, 없으면 일반
  public static func shown(n: Int, remembered: CubeKind) -> CubeKind {
    kinds(for: n).contains(remembered) ? remembered : .normal
  }

  /// 기록 책의 목록 키(사이트 미니 `miniRecordKey`, 혼자 맞추기 `bookKey`와 같은 꼴): 일반은 「3」, 그림은 「3-picture」
  public static func recordKey(n: Int, kind: CubeKind) -> String {
    kind == .picture ? "\(n)-picture" : String(n)
  }
}
