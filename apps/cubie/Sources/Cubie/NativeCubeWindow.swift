import AppKit
import CubieCore
import CubieNativeC

/// 네이티브 큐브 화면(기본, docs/52 5-6): 웹 미니 모드(`apps/web/src/cube/mini/MiniCubeApp.tsx`)가 하던 일을 앱이 한다.
/// - 그리기: `CACubeView`(Core Animation 3D), 큐브 상태·키 해석·섞기·판정·티어: Rust 코어(C ABI)
/// - 시간(포커스 있을 때만)·기록(사이트와 같은 JSON 꼴, `MiniBook`)·힌트 제한·떠 있을 때 움직임·축하·소리
/// - 기록 창·티어표·설정은 앱이 그린 보통 창(`SheetWindows`)이 이 창의 저장소·기록 책을 함께 읽는다
@MainActor
final class NativeCubeWindow: FloatingWindow {
  private(set) var cube: CACubeView
  let store: KeyValueStore
  let book: MiniBook
  /// 사용자 크기와 상황 놓기가 잠시 드는 3×3(docs/47 16-24)
  private let size: MiniSize
  private(set) var settings = CubeSettings()
  private(set) var keymap = StoredKeymap()
  private(set) var state = CubeState()
  private(set) var profile = Profile.placeholder
  private let realClock = RealClock()
  private let clock: FocusClock
  // 힌트 제한·떠 있을 때 움직임은 self를 붙잡는 닫힘이 있어 `super.init()` 앞에 만들 수 없다. 그렇다고 `!`로 두면
  // `super.init()` 안에서 저장한 창 크기를 놓을 때(크기 바뀜 알림 → `updateMirror`) 아직 nil이라 트랩한다
  // (0.11.6~0.12.3 켜자마자 충돌, docs/52 5-23). 처음 읽을 때 만든다
  private lazy var hintGate: HintGate = HintGate(clock: realClock) { [weak self] in
    guard let self, !self.hintGate.showing, self.hintMsgCancel == nil else { return }
    self.onHint?(nil)
  }
  private let sound = CubieSound()
  private lazy var idle: IdleShow = IdleShow(clock: realClock, hooks: idleHooks())
  private var idleTurn = 0
  /// 이번 판의 입력 방식(사이트 `inputs`, 처음 쓴 차례)과 키 출처(`keyOrigin`)
  private var inputs: [String] = []
  private var origins: Set<String> = []
  /// 앱이 키마다 바로 앞에 알린 출처(다음 키 하나가 꺼내 쓴다)
  private var pendingOrigin: String?
  private var peekKey: UInt16?
  private var hintMsgCancel: (() -> Void)?
  /// 공식 연습(docs/47 16-11·16-52 상황 반복): 연습하는 동안 맞추던 판(`mainCube`)은 그대로 두고 연습 판을 보인다.
  /// 연습 시간은 포커스가 있을 때만 흐른다(`practiceClock`)
  private var mainCube: CACubeView?
  private let practiceClock: FocusClock
  private var practiceLines: [String] = []
  static let algsKey = "cube.algs.v1"
  /// 반복 연습의 상황·고른 공식이 바뀌었거나 연습이 끝났다(앱이 공식 목록 창을 고친다)
  var onDrill: (() -> Void)?
  private var mirrorRecheck: (() -> Void)?

  var onReady: (() -> Void)?
  var onState: (() -> Void)?
  var onHint: (([[String: Any]]?) -> Void)?
  var onPressed: ((String) -> Void)?
  var menuProvider: (() -> NSMenu)?
  /// 단축키 표가 떠 있는가(떠 있는 동안 누른 키를 알린다)
  private var keysPanelOpen = false
  /// 기록을 남겼다(열린 기록 창에 넣는다)
  var onRecorded: (() -> Void)?
  /// 프로필(지금 크기·그 크기의 티어)을 다시 셈했다(메뉴 막대 아이콘을 다시 그린다, docs/52 5-26)
  var onProfile: (() -> Void)?
  /// 다 맞춘 판(확인·재기용)
  private(set) var solvedCount = 0

  /// 동작 줄이기(시스템 설정)
  var reducedMotion: Bool { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }

  override init() {
    // 재기는 사용자 기록·설정을 읽지도 쓰지도 않는다(늘 같은 처음 상태에서 잰다)
    store = Config.measure ? MemoryStore() : DefaultsStore()
    book = MiniBook(store: store, math: RustTierMath())
    size = MiniSize(book: book)
    clock = FocusClock(base: realClock)
    practiceClock = FocusClock(base: realClock)
    // 지난번에 켜다 꺼졌으면 웹 저장소 옮기기를 다음 켜기로 미룬다(옮긴 표시가 없어 다음에 다시 돈다, docs/52 5-24)
    if !Config.measure, !Launch.mode.skipsSaved {
      let r = WebStorageMigration.run(
        store: store,
        // 번들 id를 바꾼 시험 사본은 제 웹 저장소만 본다(설치된 앱의 기록을 옮겨 오지 않는다). 실행 파일만 띄우면 번들 id가
        // 없어 기본(kr.byb.cubie)
        websiteData: WebStorageMigration.websiteData(bundleID: Bundle.main.bundleIdentifier ?? "kr.byb.cubie"),
        host: Config.miniURL.host ?? "game.byb.kr")
      if Config.debug { print("[cubie] migrate \(r)"); fflush(stdout) }
    }
    let n = book.n
    cube = CACubeView(frame: NSRect(origin: .zero, size: Config.defaultSize), n: n)
    super.init()
    state.n = n
    state.mirror = book.mirror
    state.practiceStages = Self.practiceMenu(n: n)
    state.placeSets = PlaceSetItem.list(from: NativeCore.string { cubie_place_menu($0, $1) })
    readSettings()
    applyKind()
    install(cube)
    refreshProfile()
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil, queue: .main
    ) { [weak self] _ in MainActor.assumeIsolated { self?.applySettings() } }
  }

  // MARK: 화면 만들기

  private func install(_ view: CACubeView) {
    view.frame = host.bounds
    view.autoresizingMask = [.width, .height]
    host.subviews.forEach { $0.removeFromSuperview() }
    host.addSubview(view)
    view.onKeyDown = { [weak self] e in self?.keyDown(e) ?? false }
    view.onKeyUp = { [weak self] e in self?.keyUp(e) }
    view.onLayout = { [weak self] in self?.sendHit() }
    applySettings()
    if panel.isKeyWindow { panel.makeFirstResponder(view) }
    sendHit()
  }

  private func sendHit() {
    hitRects = cube.hitRects
  }

  /// 맞추는 중(섞은 뒤 아직 맞추지 않은 판·공식 연습·놓은 상황). 거울을 보일지 정할 때 쓴다
  var solving: Bool {
    state.practice != nil || state.placedCase != nil || (cubie_game_solving(cube.game) && !cube.solved)
  }

  /// 큐브 위 오른쪽 클릭 메뉴(앱이 메뉴 막대 메뉴와 같은 길로 만든다, `AppDelegate+Menu` `buildMenu(forWindow: true)`)
  override func contextMenu() -> NSMenu? { menuProvider?() }

  /// 앱 저장소의 설정·키 배치를 읽는다(설정 창을 닫은 뒤에도)
  private func readSettings() {
    settings = CubeSettings.parse(store.string(CubeSettings.key))
    keymap = StoredKeymap.parse(store.string(StoredKeymap.key))
    state.scrambleKey = keymap.scrambleKey.flatMap {
      MenuKey.fromWeb(code: $0.code, shift: $0.shift, alt: $0.alt, ctrl: $0.ctrl)
    }
    state.resetKey = keymap.resetKey.flatMap {
      MenuKey.fromWeb(code: $0.code, shift: $0.shift, alt: $0.alt, ctrl: $0.ctrl)
    }
  }

  private func applySettings() {
    cube.reducedMotion = reducedMotion
    cube.setColors(settings.colors, masked: settings.hiddenColor)
    cube.setMoveMs(settings.moveMs)
    cube.setScrambleShow(scrambleShow)
    sound.enabled = settings.sound
    if cube.stickerless != settings.stickerless {
      cube.stickerless = settings.stickerless
      cube.rebuild()
    }
    applyKeymap()
  }

  private func applyKeymap() {
    let codes = keymap.bindings.map { strdup($0.code) }
    let actions = keymap.bindings.map { strdup($0.action) }
    defer {
      codes.forEach { free($0) }
      actions.forEach { free($0) }
    }
    let mods = keymap.bindings.map(\.mods)
    let ok = keymap.preset.withCString { preset in
      codes.map { UnsafePointer($0) }.withUnsafeBufferPointer { cp in
        actions.map { UnsafePointer($0) }.withUnsafeBufferPointer { ap in
          mods.withUnsafeBufferPointer { mp in
            cubie_game_set_keymap(cube.game, preset, cp.baseAddress, mp.baseAddress, ap.baseAddress, UInt32(cp.count))
          }
        }
      }
    }
    if !ok, Config.debug { print("[cubie] keymap rejected preset=\(keymap.preset)"); fflush(stdout) }
  }

  /// 크기를 고른다(메뉴·재기): 고른 크기가 사용자 크기가 되고 놓은 상황은 끝난다
  private func setSize(_ n: Int) {
    guard MiniBook.sizes.contains(n) else { return }
    size.pick(n)
    showSize(n)
  }

  /// 그 크기의 새 한 판을 보인다(기록도 크기별). 맞추던 판은 버린다(사이트와 같다). 사용자 크기는 저장하지 않는다
  /// (상황 놓기가 잠시 드는 3×3과 놓기가 끝나 사용자 크기로 돌아올 때도 이 길)
  private func showSize(_ n: Int) {
    guard MiniBook.sizes.contains(n) else { return }
    stopPractice()
    idle.reset()
    hintGate.reset()
    hideHint()
    cube = CACubeView(frame: host.bounds, n: n)
    applyKind()
    install(cube)
    state.n = n
    state.practiceStages = Self.practiceMenu(n: n)
    refreshProfile()
    syncPlaced()
    updateMirror()
    onState?()
  }

  /// 기억한 큐브 종류를 지금 크기에 맞춰 큐브에 넣는다(그림은 3×3에서만, 다른 크기는 일반으로 열고 기억은 그대로)
  private func applyKind() {
    state.kind = CubeKind.shown(n: cube.n, remembered: book.kind)
    cube.setPicture(state.kind == .picture)
  }

  /// 종류를 고른다(메뉴): 기억하고 그 종류의 새 한 판을 보인다(맞추던 판은 버린다, 크기 고르기와 같다)
  private func setKind(_ kind: CubeKind) {
    guard CubeKind.kinds(for: cube.n).contains(kind) else { return }
    book.saveKind(kind)
    showSize(cube.n)
  }

  // MARK: 앱이 시키는 일

  func send(_ command: CubeCommand) {
    switch command {
    case .scramble:
      scramble()
    case .reset:
      resetCube()
    case .place(let set, let id):
      placeCase(set, id)
    case .toggleMirror:
      state.mirror.toggle()
      // 크기는 사용자 크기 그대로(상황을 놓는 동안 보이는 3×3을 저장하지 않는다)
      size.saveMirror(state.mirror)
      updateMirror()
      onState?()
    case .hint:
      requestHint()
    case .size(let n):
      setSize(n)
    case .kind(let k):
      setKind(k)
    case .practice(let stage, let caseID):
      if let stage { startDrill(stage, caseID: caseID) } else { stopPractice() }
    case .drillRandom(let on):
      book.saveDrillRandom(on)
      cubie_game_drill_set_random_place(cube.game, on)
    case .followAlg(let i):
      guard state.practice != nil else { return }
      _ = cubie_game_drill_follow(cube.game, Int32(i))
      drillChanged(force: true)
      onDrill?()
    case .keysPanel(let open):
      keysPanelOpen = open
    }
  }

  func reload() {
    readSettings()
    applySettings()
    refreshProfile()
    onReady?()
    // 앱이 `onReady`에서 말풍선을 숨긴다. 공식 연습 중·놓은 상황이 있으면 줄이 그대로여도 다시 그린다
    if state.practice != nil {
      drillChanged(force: true)
    } else if state.placedCase != nil {
      placeChanged(force: true)
    }
  }

  /// 설정 창이 값을 바꿨다: 설정·키 배치만 다시 읽어 큐브에 넣는다(프로필·말풍선은 그대로, 끄는 동안 여러 번 불린다)
  func applyStoredSettings() {
    readSettings()
    applySettings()
  }

  func takeKeys() { panel.makeFirstResponder(cube) }

  func keyArriving(_ event: NSEvent) {
    let source = KeySource.of(event)
    if Config.debug, let f = KeySource.fields(event) {
      print("[cubie] key code=\(event.keyCode) repeat=\(event.isARepeat) source=\(source.rawValue) \(f)")
      fflush(stdout)
    }
    pendingOrigin = source == .keyboard ? "hardware" : "synthetic"
  }

  func sendFocus() {
    let f = focused
    let practicing = state.practice != nil
    clock.setFocused(f && !practicing)
    practiceClock.setFocused(f && practicing)
    idle.setActive(!f && visible && !reducedMotion && !practicing)
    updateMirror()
    if Config.debug { dump("focus=\(f) visible=\(visible)") }
  }

  func dump(_ why: String) {
    print(
      "[cubie] \(why) native n=\(cube.n) solved=\(cube.solved) scrambled=\(cube.scrambled) moves=\(cube.moveCount) mirror=\(cube.mirrorShown) idle=\(idle.showing?.rawValue ?? "none") ignores=\(panel.ignoresMouseEvents)"
    )
    fflush(stdout)
  }

  override func becameKey() {
    panel.makeFirstResponder(cube)
    sendFocus()
  }

  override func resignedKey() { sendFocus() }
  override func occlusionChanged() { sendFocus() }

  // MARK: 키

  /// 큐브 화면이 받은 키. 먹었으면 true
  private func keyDown(_ e: NSEvent) -> Bool {
    let origin = pendingOrigin ?? "unknown"
    pendingOrigin = nil
    if keysPanelOpen, let code = WebKeyCode.of(e.keyCode), !e.isARepeat { onPressed?(code) }
    let mods = e.modifierFlags.intersection(.deviceIndependentFlagsMask).subtracting([.function, .numericPad, .capsLock])
    // 힌트 키 `\`(사용자 배치가 `\`를 쓰면 배치를 따른다, 사이트 `HINT_KEYS`). 공식 연습 중에는 먹기만 한다(공식은 F2 목록)
    if e.keyCode == 42, mods.isEmpty, !keymap.usesBackslash {
      // 놓은 상황이면 공식 펼치기·접기(`requestHint`가 가른다)
      if !e.isARepeat, state.practice == nil { requestHint() }
      return true
    }
    if state.practice != nil { return drillKey(e.keyCode, flags: CACubeView.flags(e)) }
    // 떠 있을 때 연출 중이면 멈추고 장면을 되돌린 뒤 받는다
    idle.setActive(false)
    let seed = UInt32.random(in: 0...UInt32.max)
    cubie_game_set_now(cube.game, clock.now())
    let r = cube.press(keyCode: e.keyCode, flags: CACubeView.flags(e), seed: seed)
    switch r {
    case Int32(CUBIE_KEY_SCRAMBLED):
      // 상황을 놓느라 잠시 든 3×3이면 사용자 크기로 돌아가 그 큐브를 섞는다(섞인 3×3은 버린다)
      if let n = size.release() {
        showSize(n)
        scramble()
      } else {
        startedScramble()
      }
    case Int32(CUBIE_KEY_RESET):
      // 맞춘 상태로 키(기본 Shift+Enter): 맞추던 판은 기록 없이 끝났다(코어), 묻지 않는다.
      // 상황을 놓느라 잠시 든 3×3이면 사용자 크기의 맞춘 큐브로
      if let n = size.release() { showSize(n) }
      resetDone()
    case Int32(CUBIE_KEY_MOVED), Int32(CUBIE_KEY_SOLVED):
      moved(origin: origin)
    case Int32(CUBIE_KEY_PEEK_BACK):
      cube.setPeek(CACubeView.peekBack)
      peekKey = e.keyCode
    case Int32(CUBIE_KEY_PEEK_DOWN):
      cube.setPeek(CACubeView.peekDown)
      peekKey = e.keyCode
    case Int32(CUBIE_KEY_VIEW_HOME):
      cube.setPeek(nil)
    default:
      break
    }
    return r != Int32(CUBIE_KEY_IGNORED)
  }

  private func keyUp(_ e: NSEvent) {
    guard let k = peekKey, k == e.keyCode else { return }
    peekKey = nil
    cube.setPeek(nil)
  }

  /// 섞기(메뉴·재기). 섞기 연출은 설정을 따르고, 동작 줄이기면 바로. 공식 연습 중이면 섞기 키처럼 다음 상황
  private func scramble() {
    if state.practice != nil {
      cubie_game_drill_next(cube.game)
      drillChanged()
      return
    }
    // 상황을 놓느라 잠시 든 3×3이면 사용자 크기로 돌아가 섞는다
    if let n = size.release() { showSize(n) }
    idle.setActive(false)
    let seed = UInt32.random(in: 0...UInt32.max)
    cubie_game_set_now(cube.game, clock.now())
    cube.scramble(seed: seed, show: scrambleShow)
    startedScramble()
    sendFocus()
  }

  private var scrambleShow: Int32 {
    if reducedMotion { return Int32(CUBIE_SHOW_INSTANT) }
    switch settings.scrambleShow {
    case .auto: return Int32(CUBIE_SHOW_AUTO)
    case .instant: return Int32(CUBIE_SHOW_INSTANT)
    case .moves: return Int32(CUBIE_SHOW_MOVES)
    case .spin: return Int32(CUBIE_SHOW_SPIN)
    }
  }

  /// 섞었다: 새 판(섞기 글·씨앗·시간은 코어 한 판 세션이 들고 있다). 놓은 상황은 끝난다
  private func startedScramble() {
    hintGate.reset()
    hideHint()
    inputs = []
    origins = []
    idle.reset()
    syncPlaced()
    updateMirror()
  }

  // MARK: 맞춘 상태로·상황 놓기(docs/47 16-24)

  /// 맞춘 상태로(메뉴): 공식 연습 중이면 맞추기 키처럼 그 상황을 맞춘 모양으로. 아니면 맞추던 판이 기록 없이 끝난다(묻지 않는다)
  private func resetCube() {
    if state.practice != nil {
      _ = cubie_game_drill_show_solved(cube.game)
      drillChanged()
      return
    }
    idle.setActive(false)
    // 상황을 놓느라 잠시 든 3×3이면 사용자 크기의 맞춘 큐브로(새 한 판)
    if let n = size.release() { showSize(n) } else { cube.reset() }
    resetDone()
  }

  /// 맞춘 상태로 뒤: 판이 새로 비었다(힌트 제한·입력 방식·놓은 상황)
  private func resetDone() {
    hintGate.reset()
    hideHint()
    inputs = []
    origins = []
    idle.reset()
    syncPlaced()
    updateMirror()
    sendFocus()
    onState?()
  }

  /// 상황 놓기(메뉴): 공식 연습은 끝내고, 3×3이 아니면 3×3 판을 잠시 든 뒤(사용자 크기는 저장하지 않는다) 그 상황의
  /// 처음 모양으로. 같은 상황을 다시 고르면 처음부터. 내 공식은 `cube.algs.v1`(없으면 키가 싼 대표 공식)
  private func placeCase(_ set: String, _ id: String) {
    stopPractice()
    idle.setActive(false)
    if let n = size.holdForPlace() { showSize(n) }
    guard cube.place(set: set, id: id, algBook: store.string(Self.algsKey) ?? "") else { return }
    hintGate.reset()
    hideHint()
    inputs = []
    origins = []
    idle.reset()
    syncPlaced(force: true)
    updateMirror()
    sendFocus()
    onState?()
  }

  /// 코어가 들고 있는 놓은 상황을 메뉴 상태·말풍선에 맞춘다(섞기·맞춘 상태로·크기가 끝낸다)
  private func syncPlaced(force: Bool = false) {
    let p = cube.placed
    let changed = state.placedSet != p?.set || state.placedCase != p?.id
    state.placedSet = p?.set
    state.placedCase = p?.id
    if force || changed { placeChanged(force: true) }
  }

  private var placeLines: [String] = []

  /// 놓은 상황의 말풍선(상황 이름, 펼쳤으면 공식과 키). 놓은 상황이 없으면 닫는다
  private func placeChanged(force: Bool = false) {
    let lines = NativeCore.string { cubie_game_place_lines(cube.game, $0, $1) }.split(separator: "\n").map(String.init)
    guard force || lines != placeLines else { return }
    let had = !placeLines.isEmpty
    placeLines = lines
    if !lines.isEmpty {
      onHint?(lines.map(BubbleLines.line))
    } else if had || force {
      onHint?(nil)
    }
  }

  private func moved(origin: String) {
    let undo = cubie_game_last_undo(cube.game)
    hintGate.hide()
    // 맞춰서 기록이 생기는 수도 그 판에 든다. 되돌리기는 입력 방식에 세지 않지만 키 출처에는 넣는다(사이트와 같다)
    if !undo, !inputs.contains("keyboard") { inputs.append("keyboard") }
    origins.insert(origin)
    sound.play(.turn)
    let text = NativeCore.string { cubie_game_take_record(cube.game, $0, $1) }
    if let data = text.data(using: .utf8), let rec = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
      finish(rec)
    }
    updateMirror()
  }

  /// 다 맞춘 판: 기록에 남기고 축하(이 판 전의 최고보다 빠르면 금색)
  private func finish(_ partial: [String: Any]) {
    let n = cube.n
    let r = SolveRecord.compose(
      partial: partial, n: n, atMs: Int(Date().timeIntervalSince1970 * 1000), inputs: inputs, origins: origins,
      hints: hintGate.used, kind: state.kind)
    let before = book.best(n, kind: state.kind)
    let ms = Timeable(record: r).result ?? 0
    book.add(r)
    hintGate.hide()
    hideHint()
    solvedCount += 1
    sound.play(.solved)
    cube.cheer(text: MiniBook.formatMs(ms), best: before.map { ms < $0 } ?? false)
    refreshProfile()
    onRecorded?()
    if Config.debug || Config.measure { print("[cubie] solved n=\(n) ms=\(Int(ms)) moves=\(r["moves"] ?? "")"); fflush(stdout) }
  }

  // MARK: 힌트(docs/47 15-15)

  private func requestHint() {
    // 놓은 상황: 힌트 키는 그 상황 공식 펼치기·접기(공식 연습 보고 치기처럼, 제한 없음)
    if state.placedCase != nil {
      _ = cubie_game_place_reveal(cube.game)
      return placeChanged()
    }
    guard cubie_game_solving(cube.game) else { return flash("섞은 뒤 맞추는 동안 볼 수 있어요") }
    guard cube.n == 2 || cube.n == 3 else { return flash("이 크기는 힌트 없음") }
    let (kind, out) = Self.hintLines(game: cube.game)
    switch kind {
    case "hint": break
    case "unsupported": return flash("이 크기는 힌트 없음")
    default: return flash("지금은 보일 공식이 없어요")
    }
    switch hintGate.request() {
    case .limit: return flash("이번 판 \(HintGate.perSolve)번 다 봤어요")
    case .cooldown(let s): return flash("\(s)초 뒤에 다시 볼 수 있어요")
    case .ok: break
    }
    hintMsgCancel?()
    hintMsgCancel = nil
    onHint?(out)
  }

  /// 코어 힌트 → 갈래와 말풍선 줄(`BubbleLines.hint`)
  static func hintLines(game: OpaquePointer) -> (kind: String, lines: [[String: Any]]) {
    BubbleLines.hint(NativeCore.string { cubie_game_hint(game, $0, $1) })
  }

  /// 짧은 알림 한 줄(1.5초)
  private func flash(_ text: String) {
    hintGate.hide()
    hintMsgCancel?()
    onHint?([["text": text, "style": "plain"]])
    hintMsgCancel = realClock.after(1500) { [weak self] in
      self?.hintMsgCancel = nil
      self?.onHint?(nil)
    }
  }

  private func hideHint() {
    hintMsgCancel?()
    hintMsgCancel = nil
    onHint?(nil)
  }

  // MARK: 단축키 표(F1)

  /// 지금 배치에서 크기 n에 쓰는 키(맞추던 판의 배치. 연습 판도 같은 배치다)
  func keyBindings(n: Int) -> NativeKeysView.Source {
    NativeKeysView.Source.of(
      game: (mainCube ?? cube).game, n: n, preset: keymap.preset,
      look: .init(colors: settings.colors, scheme: settings.colorScheme, on: settings.keyColors),
      practicing: state.practice != nil)
  }

  // MARK: 공식 연습 — 상황 반복(docs/47 16-11·16-43·16-52)

  /// 크기 n 큐브의 메뉴 「공식 연습 ▸」 단계와 그 상황들(그 크기 해법들의 단계, 코어 `menu_stages`)
  static func practiceMenu(n: Int) -> [PracticeStageItem] {
    NativeCore.string { cubie_practice_menu(UInt32(n), $0, $1) }.split(separator: "\n").compactMap {
      let f = $0.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
      guard f.count == 3 else { return nil }
      let cases = PracticeStageItem.cases(from: f[0].withCString { s in NativeCore.string { cubie_practice_cases(s, $0, $1) } })
      return PracticeStageItem(id: f[0], title: f[1], group: f[2], cases: cases)
    }
  }

  /// 반복 연습을 연다(`caseID`가 빈 글이면 그 단계 상황 섞어서). 같은 것을 다시 고르면 새 모양으로 처음부터
  private func startDrill(_ id: String, caseID: String) {
    idle.setActive(false)
    hintGate.hide()
    hideHint()
    if mainCube == nil { mainCube = cube }
    // 메뉴는 지금 크기의 단계만 보이니 연습 판도 지금 크기다(코어가 단계 크기와 다르면 열지 않는다)
    let view = CACubeView(frame: host.bounds, n: state.n)
    cube = view
    install(view)
    cubie_game_set_now(view.game, practiceClock.now())
    cubie_game_drill_set_random_place(view.game, book.drillRandom)
    guard cubie_game_drill_start(view.game, id, caseID, UInt32.random(in: 0...UInt32.max)) else {
      stopPractice()
      return
    }
    state.practice = id
    state.practiceCase = caseID
    sendFocus()
    drillChanged(force: true)
    onDrill?()
    onState?()
  }

  /// 연습 끝내기: 맞추던 판으로 돌아간다(Esc·메뉴·크기)
  private func stopPractice() {
    guard state.practice != nil || mainCube != nil else { return }
    cubie_game_drill_stop(cube.game)
    state.practice = nil
    state.practiceCase = ""
    practiceLines = []
    if let main = mainCube {
      cube = main
      mainCube = nil
      install(main)
    }
    onHint?(nil)
    // 연습 전에 놓은 상황이 있었으면 그 말풍선을 다시
    if state.placedCase != nil { placeChanged(force: true) }
    sendFocus()
    onDrill?()
    onState?()
  }

  private func drillKey(_ keyCode: UInt16, flags: UInt32) -> Bool {
    cubie_game_set_now(cube.game, practiceClock.now())
    let r = cube.press(keyCode: keyCode, flags: flags, seed: UInt32.random(in: 0...UInt32.max))
    switch r {
    case Int32(CUBIE_KEY_MOVED): sound.play(.turn)
    case Int32(CUBIE_KEY_PEEK_BACK):
      cube.setPeek(CACubeView.peekBack)
      peekKey = keyCode
    case Int32(CUBIE_KEY_PEEK_DOWN):
      cube.setPeek(CACubeView.peekDown)
      peekKey = keyCode
    case Int32(CUBIE_KEY_VIEW_HOME):
      cube.setPeek(nil)
    default: break
    }
    drillChanged()
    return r != Int32(CUBIE_KEY_IGNORED)
  }

  /// 진행기가 알린 일(1 다시 칠함 · 2 통과)을 처리하고 말풍선 줄을 고친다. 새 상황이면 공식 목록도 고친다
  private func drillChanged(force: Bool = false) {
    let ev = cubie_game_drill_events(cube.game)
    if ev & 1 != 0 {
      cube.showJump(solved: false)
      onDrill?()
    }
    if ev & 2 != 0 { sound.play(.solved) }
    let lines = NativeCore.string { cubie_game_drill_lines(cube.game, $0, $1) }.split(separator: "\n").map(String.init)
    guard force || lines != practiceLines else { return }
    practiceLines = lines
    onHint?(lines.map(BubbleLines.line))
  }

  /// 지금 상황의 공식 목록(반복 연습 중이 아니면 nil). 머리는 말풍선 제목과 같은 「단계 · 상황」
  func algList() -> AlgList? {
    guard state.practice != nil else { return nil }
    let rows = AlgList.rows(from: NativeCore.string { cubie_game_drill_algs(cube.game, $0, $1) })
    let title = practiceLines.first.flatMap { l -> String? in
      let f = l.split(separator: "\t", omittingEmptySubsequences: false)
      return f.count >= 2 && f[0] == "title" ? String(f[1]) : nil
    } ?? ""
    return AlgList(title: title, rows: rows)
  }

  // MARK: 거울(사이트 `mirror.ts`, docs/47 15-14)

  private func updateMirror() {
    mirrorRecheck?()
    mirrorRecheck = nil
    // 섞기 연출 동안은 연출 전 그대로 두고, 끝난 뒤에 바꾼다(docs/47 3-1)
    if cube.showing {
      mirrorRecheck = realClock.after(120) { [weak self] in
        self?.mirrorRecheck = nil
        self?.updateMirror()
      }
      return
    }
    cube.setMirror(
      MirrorRule.shows(
        on: state.mirror, width: host.bounds.width, height: host.bounds.height, n: cube.n, focused: focused,
        solving: solving, idleShowing: idle.showing != nil))
  }

  override func windowDidResize(_ notification: Notification) {
    super.windowDidResize(notification)
    updateMirror()
  }

  // MARK: 프로필(docs/47 15-20)

  private func refreshProfile() {
    var name = Profile.storedName(store.string(Profile.storeKey))
    if name == nil {
      let made = Profile.madeName(Int.random(in: 0..<9000))
      if !Config.measure { store.set(made.stored, for: Profile.storeKey) }
      name = made.name
    }
    let n = state.n
    let tier = book.tier(n)
    profile = Profile(
      name: name ?? Profile.placeholder.name, tierText: Profile.tierText(n: n, tierName: tier?.name),
      emblem: tier.flatMap { EmblemArt.stillData($0.id, n: n) }, emblemTier: tier?.id, emblemCube: n)
    onProfile?()
  }

  // MARK: 떠 있을 때(docs/47 15-5)

  private func idleHooks() -> IdleShow.Hooks {
    IdleShow.Hooks(
      solved: { [weak self] in self?.cube.solved ?? true },
      replay: { [weak self] done in self?.startReplay(done) },
      hero: { [weak self] done in self?.startHero(done) },
      jiggle: { [weak self] done in self?.startJiggle(done) ?? {} },
      restore: { [weak self] in
        self?.cube.showJump(solved: false)
        self?.updateMirror()
      },
      started: { [weak self] kind in
        if Config.debug { print("[cubie] idle \(kind.rawValue)"); fflush(stdout) }
        self?.updateMirror()
      })
  }

  /// 걸음들을 차례로 돌린다. 멈추는 함수를 돌려준다
  private func play(_ steps: [IdleShow.Step], moveMs: @escaping (Int) -> Double, hold: Double, done: @escaping @MainActor () -> Void)
    -> () -> Void
  {
    var cancel: (() -> Void)?
    var stopped = false
    func step(_ i: Int) {
      guard !stopped else { return }
      if i >= steps.count {
        cancel = realClock.after(hold) { done() }
        return
      }
      cube.showPush(steps[i].moves, ms: moveMs(i))
      let wait = i + 1 < steps.count ? steps[i + 1].at - steps[i].at : 0
      cancel = realClock.after(max(0, wait)) { step(i + 1) }
    }
    cancel = realClock.after(steps.first?.at ?? 0) { step(0) }
    return {
      stopped = true
      cancel?()
    }
  }

  private func startReplay(_ done: @escaping @MainActor () -> Void) -> (() -> Void)? {
    let n = cube.n
    guard let r = IdleShow.pickReplay(records: book.records(n), best5: book.bestFive(n), turn: idleTurn),
      let scramble = r["scramble"] as? String
    else { return nil }
    let steps = IdleShow.replaySteps(
      record: r, scrambleMoves: scramble.split(separator: " ").map(String.init),
      solveSteps: { NativeCore.replaySteps(n: n, text: $0, maxPauseMs: IdleShow.maxPauseMs, offset: $1) })
    guard !steps.isEmpty else { return nil }
    idleTurn += 1
    cube.showJump(solved: true)
    let base = settings.moveMs
    return play(
      steps,
      moveMs: { i in
        steps[i].scramble ? min(IdleShow.scrambleMoveMs, base) : IdleShow.replayMoveMs(steps, i, base: base)
      }, hold: IdleShow.endHoldMs, done: done)
  }

  /// 다시 볼 판이 없을 때 홈 시연(사이트 미니 `HeroLoop` 한 판): 맞춘 큐브에서 섞기 → 쥐는 방향 → 사람 해법 풀이,
  /// 「맞춤」 멈춤에 들어서면 1.5초 보이고 끝낸다. 코어에 없는 해법·크기면 nil(조금 섞기로 넘어간다).
  /// 섞기는 바로 보이고, 풀이는 그동안 화면 스레드 밖에서 만든다(사이트도 섞는 동안 워커가 푼다). 큰 큐브 풀이는 수백 ms
  /// (7×7 약 0.6초)라 섞기와 섞은 뒤 멈춤(7×7 약 6.5초) 안에 끝난다. 늦으면 풀이가 올 때까지 멈춘 채 기다린다
  private func startHero(_ done: @escaping @MainActor () -> Void) -> (() -> Void)? {
    guard let id = settings.heroMethodId(n: cube.n), NativeCore.heroMethods.contains(id) else { return nil }
    let seed = UInt32.random(in: 0...UInt32.max)
    guard let pre = NativeCore.heroScramble(method: id, seed: seed), let lastPre = pre.steps.last else { return nil }
    cube.showJump(solved: true)
    let run = HeroRun()
    let asked = Date()
    DispatchQueue.global(qos: .userInitiated).async {
      let show = NativeCore.heroSteps(method: id, seed: seed)
      Task { @MainActor in run.arrive(show) }
    }
    run.solve = { [weak self, weak run] show in
      guard let self, let run, !run.stopped else { return }
      // 섞기가 다르면(못 풀어 다른 섞기로 다시 짠 판, 생기지 않는다) 이어 붙이지 않고 끝낸다
      guard let show, show.steps.count > pre.steps.count,
        zip(show.steps, pre.steps).allSatisfy({ $0.move == $1.move && $0.at == $1.at }),
        let last = show.steps.last
      else { return done() }
      if Config.debug {
        let ms = Int(Date().timeIntervalSince(asked) * 1000)
        print("[cubie] hero \(id) steps=\(show.steps.count) end=\(show.end) ready=\(ms)ms"); fflush(stdout)
      }
      let rest = Array(show.steps[pre.steps.count...])
      let steps = rest.map { IdleShow.Step(at: $0.at - pre.end, moves: $0.move, scramble: false) }
      run.cancel = self.play(
        steps, moveMs: { rest[$0].moveMs }, hold: show.end - last.at + IdleShow.endHoldMs, done: done)
    }
    let steps = pre.steps.map { IdleShow.Step(at: $0.at, moves: $0.move, scramble: false) }
    run.cancel = play(
      steps, moveMs: { pre.steps[$0].moveMs }, hold: pre.end - lastPre.at, done: { [weak run] in run?.scrambled() })
    // `run`은 이 멈추는 함수(떠 있을 때 움직임이 쥐고 있다)만 붙잡는다. 걸음 함수들은 약하게 본다(서로 붙잡아 남지 않게)
    return { run.stop() }
  }

  private func startJiggle(_ done: @escaping @MainActor () -> Void) -> () -> Void {
    let plan = IdleShow.jigglePlan(count: idle.timing.jiggleMoves) { Double.random(in: 0..<1) }
    let every = idle.timing.jiggleStepMs
    let steps = plan.enumerated().map { IdleShow.Step(at: Double($0.offset) * every, moves: $0.element, scramble: false) }
    let ms = settings.moveMs
    return play(steps, moveMs: { _ in ms }, hold: every, done: done)
  }

  // MARK: 재기(`NativeMeasure`)

  /// 재기 명령: 포커스 알림(앱은 앞으로 나올 수 없다)
  func measureSetFocus(_ on: Bool) {
    measureFocus = on
    sendFocus()
  }

  func measureScramble() { scramble() }

  private var measureHeroStop: (() -> Void)?
  /// 재기: 홈 시연을 바로 시작(끝나면 멈춘다)·멈춤
  func measureHero(_ on: Bool) {
    measureHeroStop?()
    measureHeroStop = nil
    if on {
      measureHeroStop = startHero { [weak self] in self?.measureHeroStop = nil }
    } else {
      cube.showJump(solved: false)
    }
  }
  func measureMirror(_ on: Bool) {
    state.mirror = on
    updateMirror()
  }
  func measureSize(_ n: Int) { setSize(n) }

  /// 키 하나를 실제 키처럼(재기의 돌리기)
  func measurePress(_ keyCode: UInt16) {
    if state.practice != nil {
      _ = drillKey(keyCode, flags: 0)
      return
    }
    cubie_game_set_now(cube.game, clock.now())
    let r = cube.press(keyCode: keyCode, flags: 0)
    if r == Int32(CUBIE_KEY_MOVED) || r == Int32(CUBIE_KEY_SOLVED) { moved(origin: "synthetic") }
  }
}

/// 맥 키 코드 → `KeyboardEvent.code`(단축키 표의 칸 빛내기). 배치 키 표와 같은 값(코어 `keycode.rs`)
enum WebKeyCode {
  static func of(_ key: UInt16) -> String? {
    let s = NativeCore.string { cubie_mac_key_code(key, $0, $1) }
    return s.isEmpty ? nil : s
  }
}
