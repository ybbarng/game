import AppKit
import CubieCore
import CubieNativeC
import ImageIO
import Metal
import QuartzCore
import UniformTypeIdentifiers

/// 네이티브 보통 창(기록·티어표·설정, docs/52 5-8)의 스크린샷: `CUBIE_WINDOW_SHOT=<폴더> CUBIE_WINDOW_SHOT_STORE=<JSON> Cubie`.
/// 창을 화면에 띄우지 않고(보이지 않는 창에 붙여 그리기만) PNG로 쓰고 끝난다. 저장소는 JSON 파일(키 → 글, 사이트 localStorage와
/// 같은 꼴)을 읽은 메모리 저장소라 사용자 기록을 읽지도 쓰지도 않는다. `scripts/window-compare.mjs`가 같은 저장소로 사이트
/// 화면을 WebKit으로 찍어 나란히 얹는다. 글·바탕은 층을 CoreGraphics로, 다시 보기 큐브(3D)는 `CARenderer`로 그려 얹는다
@MainActor
enum NativeWindowShot {
  static func run(dir: String) -> Int32 {
    _ = NSApplication.shared
    NSApp.appearance = NSAppearance(named: .darkAqua)
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    var values: [String: String] = [:]
    if let path = ProcessInfo.processInfo.environment["CUBIE_WINDOW_SHOT_STORE"],
      let data = FileManager.default.contents(atPath: path),
      let d = (try? JSONSerialization.jsonObject(with: data)) as? [String: String]
    {
      values = d
    }
    let store = MemoryStore(values)
    let book = MiniBook(store: store, math: RustTierMath())
    let settings = CubeSettings.parse(store.string(CubeSettings.key))
    var ok = true

    // 연습할 상황 고르기(docs/47 16-61): 3×3 OLL 단계(OLL 21을 연습하는 중), F2L 단계, 가장 작은 크기, 2×2.
    // `CUBIE_WINDOW_SHOT_ONLY=picker`면 이것만 찍고 끝난다
    ok = shootPickers(dir: dir, settings: settings) && ok
    if ProcessInfo.processInfo.environment["CUBIE_WINDOW_SHOT_ONLY"] == "picker" {
      fflush(stdout)
      return ok ? 0 : 1
    }

    let records = NativeRecordsWindow(book: book) { settings }
    ok = shoot(records.window, name: "native-records", dir: dir) && ok
    if let first = book.records(book.n).first(where: RecordsSheet.canReplay) {
      records.watch(first)
      ok = shoot(records.window, name: "native-records-replay", dir: dir) && ok
    }
    // 그림 큐브 기록(docs/47 16-64): 종류 칩 「그림」을 고른 3×3 기록 창과 다시 보기
    let picture = NativeRecordsWindow(book: book) { settings }
    picture.pick(3)
    picture.pickKind(.picture)
    ok = shoot(picture.window, name: "native-records-picture", dir: dir) && ok
    if let first = book.records(3, kind: .picture).first(where: RecordsSheet.canReplay) {
      picture.watch(first)
      ok = shoot(picture.window, name: "native-records-picture-replay", dir: dir) && ok
    }
    // 구간 안 자리 막대(docs/47 14-9): 꼭대기(5×5 챌린저, 오른쪽 끝 0초), 맨 아래(6×6 아이언, 왼쪽 끝 「다 맞춤」),
    // 5판 전(4×4, 막대 없음)
    let bands = NativeRecordsWindow(book: book) { settings }
    bands.pick(5)
    ok = shoot(bands.window, name: "native-records-top", dir: dir) && ok
    bands.pick(6)
    ok = shoot(bands.window, name: "native-records-bottom", dir: dir) && ok
    bands.pick(4)
    ok = shoot(bands.window, name: "native-records-none", dir: dir) && ok
    // 티어 칸 긴 시간(6×6·7×7 아이언 100분대): 창을 휴대폰 너비(320)로 줄여 시간도 「:」 뒤에서 나뉘는 장면
    bands.pick(6)
    bands.window.setContentSize(NSSize(width: 320, height: NativeRecordsWindow.size.height))
    ok = shoot(bands.window, name: "native-records-narrow", dir: dir) && ok
    // 티어표 진열(docs/52 5-11): 내 티어를 보는 때, 사다리에서 챌린저를 고른 때, Cubie 기록이 없을 때
    let tiers = NativeTiersWindow(store: store, math: RustTierMath(), n: book.n)
    ok = shoot(tiers.window, name: "native-tiers", dir: dir, fullHeight: true) && ok
    tiers.page.pick(9)
    ok = shoot(tiers.window, name: "native-tiers-pick", dir: dir, fullHeight: true) && ok
    var noRecords = values
    noRecords[MiniBook.key] = nil
    let empty = NativeTiersWindow(store: MemoryStore(noRecords), math: RustTierMath(), n: book.n)
    ok = shoot(empty.window, name: "native-tiers-none", dir: dir, fullHeight: true) && ok
    // 엠블럼 속 큐브는 그 크기 칸 수(docs/47 16-63): 2×2·7×7 티어표
    for n in [2, 7] {
      let sized = NativeTiersWindow(store: store, math: RustTierMath(), n: n)
      ok = shoot(sized.window, name: "native-tiers-\(n)x\(n)", dir: dir, fullHeight: true) && ok
    }
    let settingsWindow = NativeSettingsWindow(store: store, onChange: {}, openWeb: {})
    ok = shoot(settingsWindow.window, name: "native-settings", dir: dir, fullHeight: true) && ok
    // 「사용자」 배치 편집(사이트에서 「사용자」를 누르고 R에 J를 지정): 겹친 키 묻기, 바꾼 뒤 알림·키 없음·내보내기 상자
    let custom = "customFrom".withCString { o in
      "twoHand".withCString { a in "".withCString { c in NativeCore.string { cubie_keymap_edit(nil, o, a, c, 0, $0, $1) } } }
    }
    store.set(KeymapEditorModel.parseEdit(custom).stored, for: StoredKeymap.key)
    let customWindow = NativeSettingsWindow(store: store, onChange: {}, openWeb: {})
    customWindow.page.editor.shotPress(action: "R", code: "KeyJ", mods: 0)
    ok = shoot(customWindow.window, name: "native-settings-ask", dir: dir, fullHeight: true) && ok
    customWindow.page.editor.shotAnswerYes()
    customWindow.page.port.setOpen(true)
    ok = shoot(customWindow.window, name: "native-settings-custom", dir: dir, fullHeight: true) && ok
    // 같은 장면을 막대가 내용 폭을 차지하는 꼴로(내보내기·가져오기 글 상자 안 막대 포함)
    legacyScrollers(customWindow.window)
    ok = shoot(customWindow.window, name: "native-settings-custom-scroll", dir: dir, fullHeight: true) && ok
    // 긴 동작 이름(「뒤 살짝 보기(누르는 동안)」)이 잘리지 않고 줄을 바꾸는지: 묶음을 모두 펼치고 가장 작은 크기로
    customWindow.page.editor.shotOpenAllGroups()
    shrink(customWindow)
    ok = shoot(customWindow.window, name: "native-settings-custom-names", dir: dir, fullHeight: true) && ok
    // 긴 키(「Ctrl+Shift+Enter」)와 키를 기다리는 줄
    customWindow.page.editor.shotPress(action: "scramble", code: "Enter", mods: 5)
    customWindow.page.editor.shotWaiting(action: "reset")
    ok = shoot(customWindow.window, name: "native-settings-custom-waiting", dir: dir, fullHeight: true) && ok
    // 가장 작은 크기(docs/52 5-8 「창 최소 크기」): 창을 `contentMinSize`까지 줄여 글이 잘리지 않는지 본다
    let recordsMin = NativeRecordsWindow(book: book) { settings }
    shrink(recordsMin)
    ok = shoot(recordsMin.window, name: "native-records-min", dir: dir) && ok
    if let first = book.records(book.n).first(where: RecordsSheet.canReplay) {
      recordsMin.watch(first)
      ok = shoot(recordsMin.window, name: "native-records-min-replay", dir: dir) && ok
    }
    // 판이 많아 세로 스크롤 막대가 내용 폭을 차지하는 꼴(macOS 「스크롤 막대 보기: 항상」·마우스 연결, 2026-11-20 「다시 보기」가
    // 막대에 가려 잘렸다): 기록 창 처음 너비·가장 작은 너비, 티어표·설정 창은 굴리는 창 그대로(막대가 보이게)
    if let path = ProcessInfo.processInfo.environment["CUBIE_WINDOW_SHOT_STORE_MANY"],
      let data = FileManager.default.contents(atPath: path),
      let d = (try? JSONSerialization.jsonObject(with: data)) as? [String: String]
    {
      let manyBook = MiniBook(store: MemoryStore(d), math: RustTierMath())
      let scrolled = NativeRecordsWindow(book: manyBook) { settings }
      legacyScrollers(scrolled.window)
      ok = shoot(scrolled.window, name: "native-records-scroll", dir: dir) && ok
      let scrolledMin = NativeRecordsWindow(book: manyBook) { settings }
      legacyScrollers(scrolledMin.window)
      shrink(scrolledMin)
      ok = shoot(scrolledMin.window, name: "native-records-scroll-min", dir: dir) && ok
    }
    let tiersScroll = NativeTiersWindow(store: store, math: RustTierMath(), n: book.n)
    legacyScrollers(tiersScroll.window)
    ok = shoot(tiersScroll.window, name: "native-tiers-scroll", dir: dir) && ok
    let settingsScroll = NativeSettingsWindow(store: store, onChange: {}, openWeb: {})
    legacyScrollers(settingsScroll.window)
    ok = shoot(settingsScroll.window, name: "native-settings-scroll", dir: dir) && ok
    let tiersMin = NativeTiersWindow(store: store, math: RustTierMath(), n: book.n)
    shrink(tiersMin)
    ok = shoot(tiersMin.window, name: "native-tiers-min", dir: dir, fullHeight: true) && ok
    let settingsMin = NativeSettingsWindow(store: store, onChange: {}, openWeb: {})
    shrink(settingsMin)
    ok = shoot(settingsMin.window, name: "native-settings-min", dir: dir, fullHeight: true) && ok
    for (name, look) in [("dark", NSAppearance.Name.darkAqua), ("light", .aqua)] {
      ok = shootProfiles(dir: dir, name: "native-profile-\(name)", appearance: NSAppearance(named: look)) && ok
      ok = shootProfileSway(dir: dir, name: "native-profile-sway-\(name)", appearance: NSAppearance(named: look)) && ok
    }
    fflush(stdout)
    return ok ? 0 : 1
  }

  /// 메뉴 막대 메뉴 맨 위 프로필 칸(`ProfileMenuView`)을 열 티어 모두 한 장에(메뉴 바탕 위, 배율 2). 엠블럼은 앱에 묶은 그림
  static func shootProfiles(dir: String, name: String, appearance: NSAppearance?) -> Bool {
    let rows = TierInfo.ids.enumerated().reversed().map { i, id in
      ProfileMenuView(
        profile: Profile(
          name: "익명 큐버 #1234", tierText: "3×3 \(TierSheet.labels[i])", emblem: EmblemArt.stillData(id, n: 3)),
        sway: nil, onPick: {})
    }
    let w = rows.map(\.frame.width).max() ?? 240
    let h = ProfileMenuView.height * CGFloat(rows.count)
    let box = FlippedView(frame: NSRect(x: 0, y: 0, width: w, height: h))
    box.appearance = appearance
    box.fill = .windowBackgroundColor
    for (i, r) in rows.enumerated() {
      r.frame = NSRect(x: 0, y: CGFloat(i) * ProfileMenuView.height, width: w, height: ProfileMenuView.height)
      box.addSubview(r)
    }
    let window = NSWindow(contentRect: box.frame, styleMask: [.borderless], backing: .buffered, defer: true)
    window.appearance = appearance
    window.contentView = box
    return shoot(window, name: name, dir: dir)
  }


  /// 메뉴 프로필 칸 흔들기(docs/52 5-11): 티어 넷 × 각 다섯(-0.5·-0.25·0·0.25·0.5 라디안, 0.125는 두 장을 겹친 사이 각)
  static func shootProfileSway(dir: String, name: String, appearance: NSAppearance?) -> Bool {
    let tiers = [3, 6, 7, 9]
    let yaws = [-0.5, -0.25, -0.125, 0, 0.25, 0.5]
    let w: CGFloat = 240
    let box = FlippedView(
      frame: NSRect(x: 0, y: 0, width: w * CGFloat(yaws.count), height: ProfileMenuView.height * CGFloat(tiers.count)))
    box.appearance = appearance
    box.fill = .windowBackgroundColor
    for (r, t) in tiers.enumerated() {
      for (c, yaw) in yaws.enumerated() {
        let id = TierInfo.ids[t]
        let p = Profile(
          name: "익명 큐버 #1234", tierText: "3×3 \(TierSheet.labels[t]) · \(yaw)", emblem: EmblemArt.stillData(id, n: 3),
          emblemTier: id)
        let v = ProfileMenuView(profile: p, sway: MenuEmblemSway.make(p), onPick: {})
        v.toolTip = String(yaw)
        v.frame = NSRect(x: CGFloat(c) * w, y: CGFloat(r) * ProfileMenuView.height, width: w, height: ProfileMenuView.height)
        box.addSubview(v)
      }
    }
    let window = NSWindow(contentRect: box.frame, styleMask: [.borderless], backing: .buffered, defer: true)
    window.appearance = appearance
    window.contentView = box
    // 창에 붙으면 정면에서 흔들기를 시작하므로 붙인 뒤에 각을 정한다
    for v in box.subviews.compactMap({ $0 as? ProfileMenuView }) { v.showYaw(Double(v.toolTip ?? "") ?? 0) }
    return shoot(window, name: name, dir: dir)
  }

  /// 창을 가장 작은 내용 크기로 줄인다(사람이 창 모서리를 끝까지 끌어 줄인 것과 같다)
  static func shootPickers(dir: String, settings: CubeSettings) -> Bool {
    var ok = true
    let stages3 = NativeCubeWindow.practiceMenu(n: 3)
    let oll = PracticePickerWindow(
      n: 3, stages: stages3, practice: "oll", practiceCase: "oll-21", settings: settings, pick: { _, _ in })
    oll.window.makeFirstResponder(oll.page.grid)
    ok = shoot(oll.window, name: "native-picker-oll", dir: dir) && ok
    // 아래 띠 「시작 위치를 무작위로」를 켠 모습(docs/47 16-84)
    let f2l = PracticePickerWindow(
      n: 3, stages: stages3, practice: nil, practiceCase: "", settings: settings, random: true, pick: { _, _ in })
    f2l.page.showStage("f2l", card: nil)
    f2l.window.makeFirstResponder(f2l.page.grid)
    ok = shoot(f2l.window, name: "native-picker-f2l", dir: dir) && ok
    let small = PracticePickerWindow(
      n: 3, stages: stages3, practice: "pll", practiceCase: "", settings: settings, pick: { _, _ in })
    shrink(small)
    small.window.makeFirstResponder(small.page.grid)
    ok = shoot(small.window, name: "native-picker-min", dir: dir) && ok
    // 괄호가 든 긴 이름(「코너: 헤드라이트 하나(이웃 바꾸기, T퍼뮤)」)
    let twoLook = PracticePickerWindow(
      n: 3, stages: stages3, practice: "2look-pll", practiceCase: "", settings: settings, pick: { _, _ in })
    shrink(twoLook)
    ok = shoot(twoLook.window, name: "native-picker-min-2look", dir: dir) && ok
    let two = PracticePickerWindow(
      n: 2, stages: NativeCubeWindow.practiceMenu(n: 2), practice: nil, practiceCase: "", settings: settings,
      pick: { _, _ in })
    two.page.showStage("ortega-pbl", card: nil)
    ok = shoot(two.window, name: "native-picker-222", dir: dir) && ok
    // 긴 글: 해법 이름·단계 이름·상황 이름이 길어도 잘리지 않고 줄을 바꾼다(가장 작은 창)
    if let pt = stages3.first(where: { $0.id == "pt-f2l" }) {
      let longName = "아주 긴 경우 표 제목처럼 여러 낱말로 된 상황 이름"
      let long = PracticeStageItem(
        id: pt.id, title: "긴 단계 이름이 목록 폭을 넘는 경우 마무리", group: "아주 긴 해법 이름(경우 표 제목처럼 긴 묶음)",
        cases: pt.cases.enumerated().map { i, c in
          i == 0 ? PlaceSetItem.Case(id: c.id, title: longName, group: c.group) : c
        })
      let w = PracticePickerWindow(
        n: 3, stages: [long] + stages3.filter { $0.id != "pt-f2l" }, practice: nil, practiceCase: "", settings: settings,
        pick: { _, _ in })
      shrink(w)
      ok = shoot(w.window, name: "native-picker-long", dir: dir) && ok
    }
    return ok
  }

  static func shrink(_ sheet: NativeSheetWindow) {
    sheet.window.setContentSize(sheet.window.contentMinSize)
    sheet.window.contentView?.needsLayout = true
    sheet.window.contentView?.layoutSubtreeIfNeeded()
  }

  /// 창 안 스크롤 보기 모두 막대가 내용 폭을 차지하는 꼴로(`.legacy`, 시스템 설정과 상관없이). 다시 배치한다
  static func legacyScrollers(_ window: NSWindow) {
    guard let root = window.contentView else { return }
    for s in ([root] + allSubviews(root)).compactMap({ $0 as? NSScrollView }) {
      s.scrollerStyle = .legacy
      s.autohidesScrollers = true
      s.tile()
    }
    root.needsLayout = true
    root.layoutSubtreeIfNeeded()
  }

  /// 창 내용을 PNG로(배율 2). `fullHeight`면 굴리는 내용 전체 높이로
  static func shoot(_ window: NSWindow, name: String, dir: String, fullHeight: Bool = false) -> Bool {
    guard var view = window.contentView else { return false }
    if fullHeight, let scroll = view as? NSScrollView, let doc = scroll.documentView {
      doc.layoutSubtreeIfNeeded()
      view = doc
      // 문서 높이를 다시 셈한 뒤 한 번 더 배치한다
      doc.needsLayout = true
      doc.layoutSubtreeIfNeeded()
    }
    // 배치가 가라앉을 때까지(막대가 생겨 내용 폭이 바뀌면 `ContentScrollView.tile()`이 다음 차례 배치를 main 큐에 건다.
    // 화면 창과 같은 길로 가게 실행 루프를 잠깐 돌린다)
    for _ in 0..<3 {
      view.window?.contentView?.layoutSubtreeIfNeeded()
      RunLoop.main.run(until: Date().addingTimeInterval(0.02))
    }
    view.layoutSubtreeIfNeeded()
    view.displayIfNeeded()
    let scale: CGFloat = 2
    let size = view.bounds.size
    let px = (w: Int(size.width * scale), h: Int(size.height * scale))
    guard
      let ctx = CGContext(
        data: nil, width: px.w, height: px.h, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    else { return false }
    // 3D 큐브는 따로 그려 얹는다(층 그리기는 3D를 납작하게 그린다)
    let cubes = allSubviews(view).compactMap { $0 as? CACubeView }.filter { !$0.isHiddenOrHasHiddenAncestor }
    for c in cubes { c.isHidden = true }
    view.display()
    // AppKit이 창에 그리는 길(층 바탕·테두리와 글 모두)로 비트맵에 그린다
    guard
      let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: px.w, pixelsHigh: px.h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
        isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
    else { return false }
    rep.size = size
    view.cacheDisplay(in: view.bounds, to: rep)
    // 창 바탕을 먼저 깐다. 굴리는 창의 바탕은 스크롤 보기가 그려 문서 보기만 찍으면 빠지고, 그러면 반투명 칸(크기 단추·상자
    // 바탕·고른 칸 빛)이 투명 바탕 위에 남아 알파를 무시하는 보기 도구에서 흰 상자·붉은 번짐으로 보였다(실제 창은 정상)
    if let bg = shotBackground(window) {
      ctx.setFillColor(bg)
      ctx.fill(CGRect(x: 0, y: 0, width: px.w, height: px.h))
    }
    if let flat = rep.cgImage { ctx.draw(flat, in: CGRect(x: 0, y: 0, width: px.w, height: px.h)) }
    // 층 그림(티어표 진열의 엠블럼)은 보기 그리기에 들지 않아 따로 얹는다
    for p in allSubviews(view).compactMap({ $0 as? ShotPicture }) where !p.isHiddenOrHasHiddenAncestor {
      guard let img = p.shotImage else { continue }
      let local = (p as? LadderCellView)?.artRect ?? p.bounds
      let r = p.convert(local, to: view)
      let y = view.isFlipped ? size.height - r.maxY : r.minY
      let dest = CGRect(x: r.minX * scale, y: y * scale, width: r.width * scale, height: r.height * scale)
      ctx.saveGState()
      ctx.addPath(CGPath(roundedRect: dest, cornerWidth: p.shotCorner * scale, cornerHeight: p.shotCorner * scale, transform: nil))
      ctx.clip()
      ctx.interpolationQuality = .high
      ctx.draw(img, in: dest)
      ctx.restoreGState()
    }
    for c in cubes {
      c.isHidden = false
      c.layer?.isHidden = false
      c.layoutSubtreeIfNeeded()
      if ProcessInfo.processInfo.environment["CUBIE_DEBUG"] != nil {
        print("[shot] cube bounds=\(c.bounds) layers=\(c.layerCount)")
      }
      let target = (c.superview as? ReplayBoxView)?.shotCube() ?? (c.superview as? SettingsPageView)?.shotCube() ?? c
      guard let img = render3D(target, scale: scale) else { continue }
      // 창 좌표(아래가 0)로 옮긴다
      let r = c.convert(c.bounds, to: view)
      let y = view.isFlipped ? size.height - r.maxY : r.minY
      ctx.draw(img, in: CGRect(x: r.minX * scale, y: y * scale, width: r.width * scale, height: r.height * scale))
    }
    guard let image = ctx.makeImage() else { return false }
    let url = URL(fileURLWithPath: dir).appendingPathComponent("\(name).png")
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
      return false
    }
    CGImageDestinationAddImage(dest, image, nil)
    let ok = CGImageDestinationFinalize(dest)
    print("[shot] \(url.path)")
    return ok
  }

  static func allSubviews(_ v: NSView) -> [NSView] { v.subviews + v.subviews.flatMap(allSubviews) }

  /// 창에서 내용 뒤에 보이는 바탕색(굴리는 창은 스크롤 보기 바탕, 아니면 창 바탕). 창 모양(어두운·밝은)으로 푼다
  static func shotBackground(_ window: NSWindow) -> CGColor? {
    let color: NSColor? =
      if let scroll = window.contentView as? NSScrollView, scroll.drawsBackground {
        scroll.backgroundColor
      } else {
        window.backgroundColor
      }
    guard let color else { return nil }
    var out: CGColor?
    window.effectiveAppearance.performAsCurrentDrawingAppearance { out = color.cgColor }
    return out
  }

  /// 큐브 층 트리를 Metal 텍스처에 그린다(`NativeShot`과 같은 방법). 그린 뒤 그 층은 창에서 떨어진다(스크린샷 끝에만 부른다)
  static func render3D(_ view: CACubeView, scale: CGFloat) -> CGImage? {
    guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue(), let cubeLayer = view.layer
    else { return nil }
    let w = Int(view.bounds.width * scale)
    let h = Int(view.bounds.height * scale)
    guard w > 0, h > 0 else { return nil }
    let container = CALayer()
    container.bounds = CGRect(x: 0, y: 0, width: w, height: h)
    container.position = CGPoint(x: CGFloat(w) / 2, y: CGFloat(h) / 2)
    cubeLayer.removeFromSuperlayer()
    cubeLayer.anchorPoint = .zero
    cubeLayer.position = .zero
    cubeLayer.transform = CATransform3DMakeScale(scale, scale, 1)
    container.addSublayer(cubeLayer)
    CATransaction.flush()
    let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: w, height: h, mipmapped: false)
    desc.usage = [.renderTarget, .shaderRead]
    desc.storageMode = .shared
    guard let tex = device.makeTexture(descriptor: desc) else { return nil }
    let renderer = CARenderer(mtlTexture: tex, options: [kCARendererMetalCommandQueue as String: queue])
    renderer.layer = container
    renderer.bounds = container.bounds
    CATransaction.begin()
    container.opacity = 1
    CATransaction.commit()
    CATransaction.flush()
    renderer.beginFrame(atTime: CACurrentMediaTime() + 1, timeStamp: nil)
    renderer.addUpdate(renderer.bounds)
    renderer.render()
    renderer.endFrame()
    let done = queue.makeCommandBuffer()
    done?.commit()
    done?.waitUntilCompleted()
    var raw = [UInt8](repeating: 0, count: w * h * 4)
    tex.getBytes(&raw, bytesPerRow: w * 4, from: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0)
    // 텍스처 첫 줄이 층 좌표의 아래다. CGImage는 첫 줄이 위라 뒤집는다
    var bytes = [UInt8](repeating: 0, count: w * h * 4)
    for y in 0..<h {
      let src = (h - 1 - y) * w * 4
      bytes.replaceSubrange(y * w * 4..<(y + 1) * w * 4, with: raw[src..<src + w * 4])
    }
    return bytes.withUnsafeMutableBytes { p in
      CGContext(
        data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)?.makeImage()
    }
  }
}
