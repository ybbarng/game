import CoreGraphics
import Foundation
import ImageIO
import Testing

@testable import CubieCore

/// 크기별 엠블럼 그림 얹기(docs/47 16-63 「앱 용량」): 3×3 그림 위에 그 크기의 큐브 네모를 바꿔 넣는다
struct EmblemPatchTests {
  private let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../")

  /// 한 색 RGBA 그림(알파 곱한 값으로 채운다)
  private func solid(_ w: Int, _ h: Int, _ rgba: [UInt8]) -> CGImage {
    var px = [UInt8](repeating: 0, count: w * h * 4)
    for i in 0..<(w * h) { px.replaceSubrange(i * 4..<i * 4 + 4, with: rgba) }
    let data = Data(px)
    return CGImage(
      width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
      provider: CGDataProvider(data: data as CFData)!, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
  }

  /// 화소(위 줄부터, RGBA 알파 곱한 값)
  private func pixel(_ img: CGImage, _ x: Int, _ y: Int) -> [UInt8] {
    var out = [UInt8](repeating: 0, count: img.width * img.height * 4)
    out.withUnsafeMutableBytes { raw in
      let ctx = CGContext(
        data: raw.baseAddress, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: img.width * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
      ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
    }
    let o = (y * img.width + x) * 4
    return Array(out[o..<o + 4])
  }

  @Test func patchReplacesOnlyItsRectInEveryFrameOfAStrip() throws {
    // 띠 두 장(장마다 6×4), 바탕 빨강. 네모 (1, 1) 2×2에 장마다 다른 색(투명 포함)
    let base = solid(12, 4, [255, 0, 0, 255])
    let green = solid(2, 2, [0, 255, 0, 255])
    let clear = solid(2, 2, [0, 0, 0, 0])
    let ctx = CGContext(
      data: nil, width: 4, height: 2, bitsPerComponent: 8, bytesPerRow: 16,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(green, in: CGRect(x: 0, y: 0, width: 2, height: 2))
    ctx.draw(clear, in: CGRect(x: 2, y: 0, width: 2, height: 2))
    let patch = try #require(ctx.makeImage())
    let rect = EmblemPatch.Rect(x: 1, y: 1, w: 2, h: 2)
    let made = try #require(EmblemPatch.compose(base: base, patch: patch, rect: rect, frames: 2))
    #expect(pixel(made, 0, 0) == [255, 0, 0, 255])
    #expect(pixel(made, 1, 1) == [0, 255, 0, 255])
    #expect(pixel(made, 2, 2) == [0, 255, 0, 255])
    #expect(pixel(made, 3, 1) == [255, 0, 0, 255])
    // 둘째 장 같은 자리는 투명하게 바뀐다(알파까지 바꿔 넣는다)
    #expect(pixel(made, 7, 1) == [0, 0, 0, 0])
    #expect(pixel(made, 9, 2) == [255, 0, 0, 255])
  }

  @Test func patchOfTheWrongSizeIsRefused() {
    let base = solid(6, 4, [255, 0, 0, 255])
    #expect(EmblemPatch.compose(base: base, patch: solid(3, 2, [0, 0, 0, 255]), rect: .init(x: 1, y: 1, w: 2, h: 2)) == nil)
    #expect(EmblemPatch.compose(base: base, patch: solid(2, 2, [0, 0, 0, 255]), rect: .init(x: 5, y: 1, w: 2, h: 2)) == nil)
  }

  @Test func parsesRectsByKindAndTier() {
    let json = #"{"sway":{"gold":[1,2,3,4]},"hdrMenu":{"diamond":[0,0,5,6]},"other":{"x":[1,1,1,1]}}"#
    let p = EmblemPatch.parse(Data(json.utf8))
    #expect(p[.sway]?["gold"] == .init(x: 1, y: 2, w: 3, h: 4))
    #expect(p[.hdrMenu]?["diamond"] == .init(x: 0, y: 0, w: 5, h: 6))
    #expect(p.count == 2)
  }

  // MARK: 묶은 그림

  private func image(_ path: String) -> CGImage? {
    guard let src = CGImageSourceCreateWithURL(root.appendingPathComponent(path) as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(src, 0, nil)
  }

  /// 종류마다 묶는 자리와 장 수(스크립트 `CUBIE_KINDS`, 앱 `EmblemArt`와 같다)
  private let kinds: [(EmblemPatch.Kind, Int, Bool, (String, Int) -> String)] = [
    (.sway, TierShowcase.heroFrames, false, { t, i in "sway/\(t)/\(String(format: "%02d", i)).avif" }),
    (.menu, TierShowcase.menuFrames, true, { t, _ in "sway/\(t)-menu.avif" }),
    (.ladder, TierShowcase.ladderFrames, true, { t, _ in "ladder/\(t).avif" }),
    (.hdr, TierShowcase.heroFrames, false, { t, i in "hdr/\(t)/\(String(format: "%02d", i)).avif" }),
    (.hdrMenu, TierShowcase.menuFrames, true, { t, _ in "hdr/\(t)-menu.avif" }),
  ]

  /// 3×3이 아닌 크기마다 네모 그림이 네모 자리 크기로 있고, 3×3 그림 위에 얹힌다
  @Test func everyBundledPatchFitsItsRectOnTheThreeByThreeImage() throws {
    let data = try Data(contentsOf: root.appendingPathComponent("Resources/Emblems/patches.json"))
    let rects = EmblemPatch.parse(data)
    for (kind, frames, strip, file) in kinds {
      let tiers = kind == .hdr || kind == .hdrMenu ? Array(EmblemHdr.tiers) : TierInfo.ids
      for id in tiers {
        let rect = try #require(rects[kind]?[id], "\(kind) \(id) 네모 자리")
        if !strip {
          for n in TierShowcase.emblemCubes {
            let dir = root.appendingPathComponent("Resources/\(TierShowcase.emblemDir(n))/\(file(id, 0))")
              .deletingLastPathComponent().path
            let count = try FileManager.default.contentsOfDirectory(atPath: dir).filter { $0.hasSuffix(".avif") }.count
            #expect(count == frames, "\(kind) \(id) \(n)×\(n) 장 수")
          }
        }
        // 크기는 머리만 읽어 본다(풀지 않는다). 장마다 같은 네모라 처음·끝 장
        for i in strip ? [0] : [0, frames - 1] {
          for n in TierShowcase.emblemCubes where n != 3 {
            let path = "Resources/\(TierShowcase.emblemDir(n))/\(file(id, i))"
            let want: [Int] = [rect.w * (strip ? frames : 1), rect.h]
            #expect(size(path) == want, "\(path) 크기")
          }
        }
      }
      // 실제로 얹히는지는 종류마다 한 티어(7×7)를 풀어 본다
      let id = kind == .hdr || kind == .hdrMenu ? "diamond" : "gold"
      let rect = try #require(rects[kind]?[id])
      let base = try #require(image("Resources/Emblems/\(file(id, 0))"))
      let patch = try #require(image("Resources/Emblems/7x7/\(file(id, 0))"))
      let made = try #require(EmblemPatch.compose(base: base, patch: patch, rect: rect, frames: strip ? frames : 1))
      #expect(made.width == base.width && made.height == base.height)
    }
  }

  /// 그림 머리의 가로·세로(풀지 않는다)
  private func size(_ path: String) -> [Int]? {
    guard let src = CGImageSourceCreateWithURL(root.appendingPathComponent(path) as CFURL, nil),
      let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
      let w = p[kCGImagePropertyPixelWidth] as? Int, let h = p[kCGImagePropertyPixelHeight] as? Int
    else { return nil }
    return [w, h]
  }

  /// 얹은 결과가 그 크기의 원래 장과 평균 화소 차·이음매 띠 차 3 안(찍기 스크립트가 무손실 원본과 견줘 남긴 값, 크기 여섯 × 열 티어)
  @Test func composedImagesStayWithinTheDiffLimitOfTheOriginals() throws {
    let data = try Data(contentsOf: root.appendingPathComponent("docs/emblem-patch-check.json"))
    let check = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    let limit = try #require(check["limit"] as? Double)
    let seamLimit = try #require(check["seamLimit"] as? Double)
    #expect(limit <= 3 && seamLimit <= 3)
    // 종류 → 티어 → { q: 고른 품질, "<n>": { mean, seam } }
    let byKind = try #require(check["kinds"] as? [String: [String: [String: Any]]])
    for kind in EmblemPatch.Kind.allCases.map(\.rawValue) + ["still"] {
      let tiers = kind == "hdr" || kind == "hdrMenu" ? Array(EmblemHdr.tiers) : TierInfo.ids
      for id in tiers {
        for n in TierShowcase.emblemCubes {
          let row = try #require(byKind[kind]?[id]?[String(n)] as? [String: Double], "\(kind) \(id) \(n)")
          #expect((row["mean"] ?? 99) <= limit, "\(kind) \(id) \(n)×\(n) 평균 \(row["mean"] ?? -1)")
          #expect((row["seam"] ?? 99) <= seamLimit, "\(kind) \(id) \(n)×\(n) 이음매 \(row["seam"] ?? -1)")
        }
      }
    }
  }
}
