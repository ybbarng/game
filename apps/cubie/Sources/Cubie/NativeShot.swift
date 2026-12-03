import AppKit
import CubieCore
import CubieNativeC
import ImageIO
import Metal
import QuartzCore
import UniformTypeIdentifiers

/// 네이티브 화면 스크린샷(docs/52 5-5): `CUBIE_NATIVE_SHOT=<폴더> Cubie`. 창을 띄우지 않고 층 트리를
/// `CARenderer`로 Metal 텍스처에 그려 투명 바탕 PNG로 쓴 뒤 끝난다(`layer.render(in:)`은 3D 변환을 납작하게 그려 쓰지 않는다).
/// 창 96pt(`CUBIE_NATIVE_SHOT_SIDE`로 바꿈)·배율 2. 결과: native-solved·native-scrambled·native-mirror(포커스 있고 섞인 큐브)·native-turning(R을 돌리는
/// 중간). `scripts/native-compare.mjs <폴더>`가 웹 그림과 바탕 넷 위에 나란히 얹는다.
/// 재기·확인용이라 사용자 앱 흐름에서는 쓰지 않는다. 이 모드에서만 이 프로세스가 GPU로 그린다.
@MainActor
enum NativeShot {
  static func run(dir: String, n: Int) -> Int32 {
    // 말풍선 패널(NSPanel)을 만들려면 앱 객체가 있어야 한다(창은 띄우지 않는다)
    _ = NSApplication.shared
    guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else {
      print("[shot] Metal 장치가 없다")
      return 1
    }
    // 창 크기(pt). `CUBIE_NATIVE_SHOT_SIDE`로 바꿀 수 있다(거울 판처럼 작은 것을 크게 견줄 때)
    let side = CGFloat(Double(ProcessInfo.processInfo.environment["CUBIE_NATIVE_SHOT_SIDE"] ?? "") ?? 96)
    let scale: CGFloat = 2
    let px = Int(side * scale)
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)

    func shoot(_ name: String, after: Double, setup: (CACubeView) -> Void) -> Bool {
      let view = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: n)
      view.buildForShot()
      setup(view)
      guard let cubeLayer = view.layer else { return false }
      let container = CALayer()
      container.bounds = CGRect(x: 0, y: 0, width: px, height: px)
      container.position = CGPoint(x: CGFloat(px) / 2, y: CGFloat(px) / 2)
      cubeLayer.removeFromSuperlayer()
      // 보기 층(NSView 뒷받침 층)은 기준점이 왼쪽 아래(0, 0)다
      cubeLayer.anchorPoint = .zero
      cubeLayer.position = .zero
      cubeLayer.transform = CATransform3DMakeScale(scale, scale, 1)
      container.addSublayer(cubeLayer)
      CATransaction.flush()

      let desc = MTLTextureDescriptor.texture2DDescriptor(
        pixelFormat: .bgra8Unorm, width: px, height: px, mipmapped: false)
      desc.usage = [.renderTarget, .shaderRead]
      desc.storageMode = .shared
      guard let tex = device.makeTexture(descriptor: desc) else { return false }
      let renderer = CARenderer(mtlTexture: tex, options: [kCARendererMetalCommandQueue as String: queue])
      renderer.layer = container
      renderer.bounds = container.bounds
      // 렌더러에 붙인 뒤 한 번 더 커밋해야 그릴 곳(updateBounds)이 생긴다
      CATransaction.begin()
      container.opacity = 1
      CATransaction.commit()
      CATransaction.flush()
      renderer.beginFrame(atTime: CACurrentMediaTime() + after, timeStamp: nil)
      renderer.addUpdate(renderer.bounds)
      renderer.render()
      renderer.endFrame()
      let done = queue.makeCommandBuffer()
      done?.commit()
      done?.waitUntilCompleted()

      var raw = [UInt8](repeating: 0, count: px * px * 4)
      tex.getBytes(&raw, bytesPerRow: px * 4, from: MTLRegionMake2D(0, 0, px, px), mipmapLevel: 0)
      // 텍스처 첫 줄이 층 좌표의 아래(y 위)라 위아래를 뒤집는다
      var bytes = [UInt8](repeating: 0, count: px * px * 4)
      for y in 0..<px {
        let src = (px - 1 - y) * px * 4
        bytes.replaceSubrange(y * px * 4..<(y + 1) * px * 4, with: raw[src..<src + px * 4])
      }
      guard
        let ctx = CGContext(
          data: &bytes, width: px, height: px, bitsPerComponent: 8, bytesPerRow: px * 4,
          space: CGColorSpace(name: CGColorSpace.sRGB)!,
          bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue),
        let image = ctx.makeImage()
      else { return false }
      let url = URL(fileURLWithPath: dir).appendingPathComponent("\(name).png")
      guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
      else { return false }
      CGImageDestinationAddImage(dest, image, nil)
      let ok = CGImageDestinationFinalize(dest)
      print("[shot] \(url.path) layers=\(view.layerCount)")
      return ok
    }

    /// 2D 화면(말풍선·단축키 표)을 PNG로(배율 2). 층으로 칠한 바탕·테두리까지 들게 층을 그린다
    func shoot2D(_ name: String, _ v: NSView) -> Bool {
      v.wantsLayer = true
      v.layoutSubtreeIfNeeded()
      v.display()
      guard
        let rep = NSBitmapImageRep(
          bitmapDataPlanes: nil, pixelsWide: Int(v.bounds.width * scale), pixelsHigh: Int(v.bounds.height * scale),
          bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
          bytesPerRow: 0, bitsPerPixel: 0),
        let layer = v.layer, let ctx = NSGraphicsContext(bitmapImageRep: rep)
      else { return false }
      rep.size = v.bounds.size
      let cg = ctx.cgContext
      // 바탕·테두리(층): 층 좌표(왼쪽 위 기준)로 뒤집고 배율을 건다
      cg.saveGState()
      cg.translateBy(x: 0, y: CGFloat(rep.pixelsHigh))
      cg.scaleBy(x: scale, y: -scale)
      layer.render(in: cg)
      cg.restoreGState()
      // 글(보기가 그리는 것)은 보기 그리기로 위에 얹는다
      cg.saveGState()
      cg.scaleBy(x: scale, y: scale)
      v.displayIgnoringOpacity(v.bounds, in: ctx)
      cg.restoreGState()
      let url = URL(fileURLWithPath: dir).appendingPathComponent("\(name).png")
      let ok = (try? rep.representation(using: .png, properties: [:])?.write(to: url)) != nil
      print("[shot] \(url.path)")
      return ok
    }

    var ok = true
    ok = shoot("native-solved", after: 1) { _ in } && ok
    ok = shoot("native-scrambled", after: 1) { $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT)) } && ok
    ok =
      shoot("native-mirror", after: 1) {
        $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
        $0.setMirror(true)
      } && ok
    // I = R(두 손 배치). 90ms 가운데쯤
    ok =
      shoot("native-turning", after: 0.04) {
        $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
        $0.press(keyCode: 34)
      } && ok
    // 거울 판이 돌리는 동안 따라 도는지: 거울 보임 + R 가운데쯤
    ok =
      shoot("native-mirror-turning", after: 0.045) {
        $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
        $0.setMirror(true)
        $0.press(keyCode: 34)
      } && ok
    // 다 맞춘 축하: 빛 고리가 퍼지고 시간 숫자가 보이는 순간(0.7초쯤)
    ok = shoot("native-cheer", after: 0.75) { $0.cheer(text: "12.34", best: true) } && ok
    // 공식 연습 가리기(docs/52 5-7): 초보자 십자(상관없는 칸 검정)·노란 십자(윗층은 노란 칸만, 나머지 회색 자리도 같은 가린 칸 색)
    if n == 3 {
      for (stage, name) in [("beginner-cross", "native-practice-cross"), ("beginner-yellow-cross", "native-practice-llcross")]
      {
        ok =
          shoot(name, after: 1) { v in
            _ = cubie_game_drill_start(v.game, stage, "", 7)
            v.paintShown()
          } && ok
      }
      // 상황 반복(docs/47 16-52): F2L 첫 상황을 씨앗 셋으로(가린 곳·윗면 돌리기가 매번 다르다)
      let f2lFirst = NativeCubeWindow.practiceMenu(n: 3).first { $0.id == "f2l" }?.cases.first?.id ?? ""
      for seed: UInt32 in [1, 2, 3] {
        ok =
          shoot("native-drill-f2l-\(seed)", after: 1) { v in
            _ = cubie_game_drill_start(v.game, "f2l", f2lFirst, seed)
            v.paintShown()
          } && ok
      }
      // 그림 큐브(docs/47 16-64): 맞춘 큐브·U 한 번(윗면 화살표가 오른쪽)·씨앗 42 그림 섞기(거울 없음·보임)
      ok = shoot("native-picture-solved", after: 1) { $0.setPicture(true) } && ok
      ok =
        shoot("native-picture-u", after: 1) {
          $0.setPicture(true)
          // J = U(두 손 배치)
          $0.press(keyCode: 38)
        } && ok
      ok =
        shoot("native-picture-scrambled", after: 1) {
          $0.setPicture(true)
          $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
        } && ok
      ok =
        shoot("native-picture-mirror", after: 1) {
          $0.setPicture(true)
          $0.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
          $0.setMirror(true)
        } && ok
      // 상황 놓기(docs/47 16-24): PLL T 퍼뮤를 놓은 큐브(거울 보임, 맞추는 중과 같다)
      ok =
        shoot("native-place-pll-t", after: 1) { v in
          v.place(set: "pll", id: "pll-t", algBook: "")
          v.setMirror(true)
        } && ok
    }

    // 홈 시연(docs/52 5-6): `CUBIE_NATIVE_SHOT_HERO=<해법>:<씨앗>`이면 그 판의 멈춤 자리 몇 곳(앞 걸음과 0.4초 넘게 떨어진 수
    // 바로 앞)을 native-hero-<i>.png로, 자리를 hero-frames.txt(첫 줄 「해법 씨앗」, 그다음 줄마다 「수 번호 시각」)로 쓴다.
    // `scripts/hero-compare.mjs <폴더>`가 같은 판을 웹 미니 화면에서 같은 시각에 찍어 나란히 얹는다
    // 해법 id의 크기로 찍는다(`CUBIE_NATIVE_N`을 해법 크기에 맞춘다. 예: `CUBIE_NATIVE_N=7 CUBIE_NATIVE_SHOT_HERO=7-cfop:5`)
    if let spec = ProcessInfo.processInfo.environment["CUBIE_NATIVE_SHOT_HERO"], spec.hasPrefix("\(n)-") {
      let parts = spec.split(separator: ":")
      if parts.count == 2, let seed = UInt32(parts[1]),
        let show = NativeCore.heroSteps(method: String(parts[0]), seed: seed)
      {
        let gaps = (1..<show.steps.count).filter { show.steps[$0].at - show.steps[$0 - 1].at >= 400 }
        let want = 10
        // `CUBIE_NATIVE_SHOT_HERO_AT=<수 번호>,…`면 그 자리를 찍는다(마지막 층 공식 도중처럼 멈춤이 없는 곳을 견줄 때)
        let at = (ProcessInfo.processInfo.environment["CUBIE_NATIVE_SHOT_HERO_AT"] ?? "")
          .split(separator: ",").compactMap { Int($0) }.filter { $0 > 0 && $0 < show.steps.count }
        let picks =
          !at.isEmpty
          ? at
          : gaps.isEmpty ? [] : (0..<min(want, gaps.count)).map { gaps[$0 * gaps.count / min(want, gaps.count)] }
        var lines = ["\(parts[0]) \(seed)"]
        for (i, k) in picks.enumerated() {
          lines.append("\(k) \(show.steps[k].at)")
          ok =
            shoot("native-hero-\(i)", after: 1) { v in
              // `CUBIE_NATIVE_SHOT_PICTURE=1`이면 그림 큐브 창의 홈 시연(센터 블럭 화살표, docs/47 16-64)
              if ProcessInfo.processInfo.environment["CUBIE_NATIVE_SHOT_PICTURE"] == "1" { v.setPicture(true) }
              v.showJump(solved: true)
              for j in 0..<k { _ = show.steps[j].move.withCString { cubie_game_show_push(v.game, $0, 0) } }
              var t = CubieTurn()
              while cubie_game_take_turn(v.game, &t) {}
              v.paintShown()
            } && ok
        }
        try? (lines.joined(separator: "\n") + "\n").write(
          toFile: URL(fileURLWithPath: dir).appendingPathComponent("hero-frames.txt").path, atomically: true, encoding: .utf8)
      } else {
        print("[shot] 홈 시연을 만들지 못했다: \(spec)")
        ok = false
      }
    }

    // 힌트 말풍선: 3×3 섞기(F2L 전, 사람 해법의 다음 단계)와 마지막 층(코어가 쓰는 같은 판)
    let hintView = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: n)
    hintView.scramble(seed: 42, show: Int32(CUBIE_SHOW_INSTANT))
    let bubble = HintBubble()
    ok = shoot2D("native-hint", bubble.layoutForShot(lines: NativeCubeWindow.hintLines(game: hintView.game).lines)) && ok
    // 공식 연습 말풍선(그 크기 메뉴 첫 단계 상황 섞어서, docs/47 16-43·16-52). `CUBIE_NATIVE_N`이 크기
    let practiceView = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: n)
    let first = NativeCubeWindow.practiceMenu(n: n).first?.id ?? ""
    // 크기마다 공식 연습 장면(같은 단계·씨앗의 큐브, 가리기 칠함)
    ok =
      shoot("native-practice-scene", after: 1) { v in
        _ = cubie_game_drill_start(v.game, first, "", 7)
        v.paintShown()
      } && ok
    let drillLines = { (g: OpaquePointer) in
      NativeCore.string { cubie_game_drill_lines(g, $0, $1) }.split(separator: "\n").map { BubbleLines.line(String($0)) }
    }
    if cubie_game_drill_start(practiceView.game, first, "", 7) {
      ok = shoot2D("native-practice", HintBubble().layoutForShot(lines: drillLines(practiceView.game))) && ok
    }
    // 상황 반복의 공식 목록 창과 따라 치기(3×3 PLL T 퍼뮤): 고르기 전 목록, 첫 공식을 고른 목록, 반쯤 친 말풍선,
    // 하나 틀린 말풍선, 통과 말풍선
    if n == 3 {
      let v = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: 3)
      if cubie_game_drill_start(v.game, "pll", "pll-t", 7) {
        let list = {
          AlgList(
            title: drillLines(v.game).first?["text"] as? String ?? "",
            rows: AlgList.rows(from: NativeCore.string { cubie_game_drill_algs(v.game, $0, $1) }))
        }
        ok = shoot2D("native-drill-algs", AlgsPanel.viewForShot(list())) && ok
        _ = cubie_game_drill_follow(v.game, 0)
        ok = shoot2D("native-drill-algs-picked", AlgsPanel.viewForShot(list())) && ok
        let alg = (drillLines(v.game).first { $0["style"] as? String == "alg" }?["text"] as? String ?? "")
          .split(separator: " ").map(String.init)
        let half = alg.count / 2
        // 수마다 0.25초(통과 시간이 보기 값이 되게)
        var now = 0.0
        let play = { (t: String) in
          now += 250
          cubie_game_set_now(v.game, now)
          _ = t.withCString { cubie_game_drill_input(v.game, $0) }
        }
        alg.prefix(half).forEach(play)
        ok = shoot2D("native-drill-following", HintBubble().layoutForShot(lines: drillLines(v.game))) && ok
        play("D")
        ok = shoot2D("native-drill-off", HintBubble().layoutForShot(lines: drillLines(v.game))) && ok
        play("D'")
        alg.dropFirst(half).forEach(play)
        ok = shoot2D("native-drill-passed", HintBubble().layoutForShot(lines: drillLines(v.game))) && ok
        // 같은 판의 큐브 장면 셋과 그 말풍선(목록을 연 처음 모양, 반쯤 친 모양, 통과한 모양). 키로 치듯 「R2」는
        // R 두 번으로 넣는다(사람이 키로 친 수 개수와 같게). `scripts/drill-compare.mjs`가 사이트 미니 화면의 같은
        // 단계·상황·씨앗과 나란히 얹는다
        let keyed = { (moves: [String]) in
          moves.flatMap { $0.hasSuffix("2") ? [String($0.dropLast()), String($0.dropLast())] : [$0] }
        }
        let scenes: [(String, [String])] = [
          ("start", []),
          ("half", keyed(Array(alg.prefix(half)))),
          ("passed", keyed(Array(alg.prefix(half)) + ["D", "D'"] + Array(alg.dropFirst(half)))),
        ]
        let replay = { (g: OpaquePointer, moves: [String]) in
          _ = cubie_game_drill_start(g, "pll", "pll-t", 7)
          // 처음 장면은 공식을 고르기 전(목록만 연 때)
          if !moves.isEmpty { _ = cubie_game_drill_follow(g, 0) }
          var at = 0.0
          for m in moves {
            at += 250
            cubie_game_set_now(g, at)
            _ = m.withCString { cubie_game_drill_input(g, $0) }
          }
        }
        for (name, moves) in scenes {
          ok =
            shoot("native-drill-scene-\(name)", after: 1) { c in
              replay(c.game, moves)
              var t = CubieTurn()
              while cubie_game_take_turn(c.game, &t) {}
              c.paintShown()
            } && ok
          let b = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: 3)
          replay(b.game, moves)
          ok = shoot2D("native-drill-bubble-\(name)", HintBubble().layoutForShot(lines: drillLines(b.game))) && ok
        }
      } else {
        print("[shot] 반복 연습을 열지 못했다")
        ok = false
      }
    }
    // 2×2 「윗면」 단계에서 이름이 가장 긴 상황의 공식 목록 창(긴 머리가 창 폭 안에 드는지 본다). 고른 상황 id는
    // drill-222.txt에 적는다(비교 스크립트가 사이트에서 같은 상황을 연다)
    if n == 2, let stage = NativeCubeWindow.practiceMenu(n: 2).first(where: { $0.id == "222-top-face" }),
      let longest = stage.cases.max(by: { $0.title.count < $1.title.count })
    {
      let v = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: 2)
      if cubie_game_drill_start(v.game, stage.id, longest.id, 7) {
        let list = AlgList(
          title: drillLines(v.game).first?["text"] as? String ?? "",
          rows: AlgList.rows(from: NativeCore.string { cubie_game_drill_algs(v.game, $0, $1) }))
        ok = shoot2D("native-drill-algs-222", AlgsPanel.viewForShot(list)) && ok
        try? "\(stage.id) \(longest.id)\n".write(
          toFile: URL(fileURLWithPath: dir).appendingPathComponent("drill-222.txt").path, atomically: true,
          encoding: .utf8)
      } else {
        print("[shot] 2×2 반복 연습을 열지 못했다")
        ok = false
      }
    }
    // 상황 놓기 말풍선(docs/47 16-24): 접힌 것(상황 이름)과 힌트 키로 펼친 것(공식 + 키캡)
    let placeView = CACubeView(frame: NSRect(x: 0, y: 0, width: side, height: side), n: 3)
    if placeView.place(set: "pll", id: "pll-t", algBook: "") {
      let read = {
        NativeCore.string { cubie_game_place_lines(placeView.game, $0, $1) }.split(separator: "\n")
          .map { BubbleLines.line(String($0)) }
      }
      ok = shoot2D("native-place", HintBubble().layoutForShot(lines: read())) && ok
      _ = cubie_game_place_reveal(placeView.game)
      ok = shoot2D("native-place-revealed", HintBubble().layoutForShot(lines: read())) && ok
    } else {
      print("[shot] 상황을 놓지 못했다")
      ok = false
    }
    // 새 판 알림 말풍선(docs/47 15-12, 판 번호는 보기)
    ok = shoot2D("native-update", HintBubble().layoutForShot(lines: HintBubble.updateLines(version: "0.3.1"))) && ok
    // F1 단축키 표(두 손): 3×3(J 누름 빛남)과 7×7
    for (size, name) in [(3, "native-keys"), (7, "native-keys-7")] {
      let keys = NativeKeysView(frame: NSRect(origin: .zero, size: Config.keysPanelSize))
      keys.n = size
      keys.source = .of(game: hintView.game, n: size, preset: "twoHand")
      if size == 3 { keys.press("KeyJ") }
      ok = shoot2D(name, keys) && ok
    }
    // 색약 친화 배색: 주황 칸 사선 무늬(사이트 `KEY_STRIPE`)
    let colorblind = CubeSettings.parse(#"{"colorScheme":"colorblind"}"#)
    let cbKeys = NativeKeysView(frame: NSRect(origin: .zero, size: Config.keysPanelSize))
    cbKeys.source = .of(
      game: hintView.game, n: 3, preset: "twoHand",
      look: .init(colors: colorblind.colors, scheme: colorblind.colorScheme, on: true))
    ok = shoot2D("native-keys-colorblind", cbKeys) && ok
    fflush(stdout)
    return ok ? 0 : 1
  }
}
