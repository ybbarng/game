import Foundation
import Testing

@testable import CubieCore

/// 그림 큐브(docs/55, docs/47 16-64): 종류 고르기·기억, 기록 목록, 무늬를 돌릴 각
struct PictureCubeTests {
  @Test func 그림은_3x3에서만_고를_수_있고_다른_크기는_일반으로_연다() {
    #expect(CubeKind.kinds(for: 3) == [.normal, .picture])
    #expect(CubeKind.kinds(for: 4) == [.normal])
    #expect(CubeKind.shown(n: 3, remembered: .picture) == .picture)
    #expect(CubeKind.shown(n: 2, remembered: .picture) == .normal)
    #expect(CubeKind.allCases.map(\.label) == ["일반", "그림"])
  }

  @Test func 종류는_기록_책에_기억하고_크기·거울을_저장해도_남는다() {
    let book = MiniBook(store: MemoryStore(), math: FakeMath())
    #expect(book.kind == .normal)
    book.saveKind(.picture)
    book.savePrefs(n: 4, mirror: false)
    #expect(book.kind == .picture)
    #expect(book.n == 4)
  }

  @Test func 그림_큐브_판은_3_picture_목록에_쌓이고_최고_5판에_들지_않는다() {
    let book = MiniBook(store: MemoryStore(), math: FakeMath())
    for i in 0..<5 {
      var r = record(Double(9000 + i), at: i)
      r["kind"] = "picture"
      book.add(r)
    }
    book.add(record(20_000))
    #expect(book.records(3, kind: .picture).count == 5)
    #expect(book.records(3).count == 1)
    #expect(book.records(3, kind: .picture).first?["no"] as? Int == 5)
    #expect(book.bestFive(3).isEmpty)
    #expect(book.best(3, kind: .picture) == 9000)
    #expect(book.best(3) == 20_000)
  }

  @Test func 그림_큐브_기록에는_kind_칸을_남기고_일반은_남기지_않는다() {
    let p = SolveRecord.compose(
      partial: [:], n: 3, atMs: 1, inputs: [], origins: [], hints: 0, kind: .picture)
    let n = SolveRecord.compose(partial: [:], n: 3, atMs: 1, inputs: [], origins: [], hints: 0)
    #expect(p["kind"] as? String == "picture")
    #expect(n["kind"] == nil)
  }

  @Test func 그림_기록_요약에는_티어를_정하는_최고_5판_평균이_없다() {
    #expect(RecordsSheet.summaryLabels(kind: .normal) == RecordsSheet.summaryLabels)
    #expect(RecordsSheet.summaryLabels(kind: .picture) == ["최고", "평균", "최근 5판 평균", "최근 12판 평균"])
  }

  @Test func 메뉴의_큐브_종류는_고를_수_있을_때만_큐브_크기_바로_아래에() {
    let with = MenuLayout.main(
      forWindow: true, hotKeyOK: true, pendingUpdate: false, updaterAvailable: false, practiceAvailable: false,
      kindAvailable: true)
    let i = with.firstIndex(of: .cubeSize)!
    #expect(with[i + 1] == .cubeKind)
    #expect(MenuEntry.cubeKind.title == "큐브 종류")
    let without = MenuLayout.main(
      forWindow: true, hotKeyOK: true, pendingUpdate: false, updaterAvailable: false, practiceAvailable: false)
    #expect(!without.contains(.cubeKind))
  }

  /// 층의 위(0, 1)를 각만큼 돌려 스티커 층의 두 축으로 펼치면 무늬의 세계 방향이 된다
  @Test func 무늬를_돌릴_각은_층의_위를_코어가_준_세계_방향으로_보낸다() {
    let normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    for nrm in normals {
      let m = CubeGeometry.faceRotation(nrm)
      // 층의 앞(+z)은 면 방향이다(축 계산이 맞는지)
      #expect(zip([m[8], m[9], m[10]], nrm).allSatisfy { abs($0 - Double($1)) < 1e-9 })
      // 그 면 평면 안의 네 방향
      let inPlane = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter { v in
        zip(v, nrm).allSatisfy { $0 * $1 == 0 }
      }
      #expect(inPlane.count == 4)
      for up in inPlane {
        let t = CubeGeometry.pictureAngle(normal: nrm, up: up)
        let world = (0..<3).map { k in -sin(t) * m[k] + cos(t) * m[4 + k] }
        #expect(zip(world, up).allSatisfy { abs($0 - Double($1)) < 1e-9 }, "면 \(nrm) 위 \(up)")
      }
    }
  }

  @Test func 앞면_무늬가_왼쪽을_보면_층에서_시계_반대로_90도() {
    // 앞면(+z) 층은 세계와 축이 같다: 위(+y)는 0, 왼쪽(−x)은 +90°, 오른쪽(+x)은 −90°
    #expect(abs(CubeGeometry.pictureAngle(normal: [0, 0, 1], up: [0, 1, 0])) < 1e-9)
    #expect(abs(CubeGeometry.pictureAngle(normal: [0, 0, 1], up: [-1, 0, 0]) - .pi / 2) < 1e-9)
    #expect(abs(CubeGeometry.pictureAngle(normal: [0, 0, 1], up: [1, 0, 0]) + .pi / 2) < 1e-9)
  }
}
