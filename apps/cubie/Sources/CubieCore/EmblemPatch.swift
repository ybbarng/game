import CoreGraphics
import Foundation

/// 크기별 엠블럼 그림 얹기(docs/47 16-63 「앱 용량」). 크기마다 엠블럼은 큐브 둘레만 다르므로, 앱은 3×3 그림을 통째로 묶고
/// 3×3이 아닌 크기는 3×3 그림과 다른 큐브 둘레 네모만 묶는다(찍기 스크립트 `apps/web/scripts/render-emblem-posters.mjs`
/// `ONLY=cubie`, 사이트 `emblem3d/cubiePack.ts`와 같은 셈). 그 크기 그림은 3×3 그림 위 같은 자리에 네모를 바꿔 넣어 만든다.
/// 네모 자리는 종류·티어마다 하나(`Emblems/patches.json`, 위가 0인 화소 `[x, y, 너비, 높이]`, 한 장 기준)
public enum EmblemPatch {
  public struct Rect: Equatable, Sendable {
    public var x: Int
    public var y: Int
    public var w: Int
    public var h: Int
    public init(x: Int, y: Int, w: Int, h: Int) {
      self.x = x
      self.y = y
      self.w = w
      self.h = h
    }
  }

  /// 그림 종류(스크립트 `CUBIE_KINDS`의 `key`): 큰 칸 흔들기, 메뉴 띠, 사다리 띠, HDR 배율 지도, HDR 메뉴 띠
  public enum Kind: String, CaseIterable, Sendable {
    case sway, menu, ladder, hdr, hdrMenu
  }

  /// `patches.json`(종류 → 티어 → `[x, y, w, h]`)
  public static func parse(_ data: Data) -> [Kind: [String: Rect]] {
    guard let d = (try? JSONSerialization.jsonObject(with: data)) as? [String: [String: [Int]]] else { return [:] }
    var out: [Kind: [String: Rect]] = [:]
    for (k, tiers) in d {
      guard let kind = Kind(rawValue: k) else { continue }
      out[kind] = tiers.compactMapValues { v in v.count == 4 ? Rect(x: v[0], y: v[1], w: v[2], h: v[3]) : nil }
    }
    return out
  }

  /// `base`(3×3 그림, 띠면 `frames`장을 가로로 이은 것) 위에 `patch`(같은 장 수만큼 네모를 가로로 이은 것)를 장마다 `rect`
  /// 자리에 바꿔 넣는다(알파까지 바꾼다). 크기가 맞지 않으면 nil
  public static func compose(base: CGImage, patch: CGImage, rect: Rect, frames: Int = 1) -> CGImage? {
    let W = base.width
    let H = base.height
    let fw = W / max(frames, 1)
    guard frames > 0, fw * frames == W, patch.width == rect.w * frames, patch.height == rect.h,
      rect.x >= 0, rect.y >= 0, rect.x + rect.w <= fw, rect.y + rect.h <= H,
      let space = CGColorSpace(name: CGColorSpace.sRGB),
      let ctx = CGContext(
        data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    else { return nil }
    ctx.draw(base, in: CGRect(x: 0, y: 0, width: W, height: H))
    for i in 0..<frames {
      guard let piece = patch.cropping(to: CGRect(x: i * rect.w, y: 0, width: rect.w, height: rect.h)) else { return nil }
      // CGContext는 아래가 0
      let r = CGRect(x: i * fw + rect.x, y: H - rect.y - rect.h, width: rect.w, height: rect.h)
      ctx.clear(r)
      ctx.draw(piece, in: r)
    }
    return ctx.makeImage()
  }
}
