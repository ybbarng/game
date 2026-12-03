#!/bin/sh
# Cubie.app을 이 폴더 안에 만든다(apps/cubie/Cubie.app). 시스템 자리(/Applications 등)에는 설치하지 않는다.
#   ./build.sh               이 맥 칩용만 빌드(빠르다, 확인용)
#   ./build.sh --universal   arm64 + x86_64 둘 다(배포본. release.sh가 쓴다)
# 판은 VERSION 파일 한 곳에 두고(새 판은 release.sh가 올린다) 여기서 Info.plist 두 칸(CFBundleShortVersionString·CFBundleVersion)에 넣는다.
# 서명: 환경 변수 CUBIE_SIGN_IDENTITY에 키체인의 코드 서명 신원 이름이 있으면 그것으로, 없으면 ad-hoc.
#   Sparkle 2는 업데이트 파일의 EdDSA 서명이 맞으면 ad-hoc 앱 사이 업데이트도 받아들인다(docs/47 15-12).
set -eu
cd "$(dirname "$0")"

UNIVERSAL=0
for a in "$@"; do
  case "$a" in
    --universal) UNIVERSAL=1 ;;
    *) echo "모르는 옵션: $a" >&2; exit 2 ;;
  esac
done

# CUBIE_VERSION은 release.sh --dry-run이 VERSION 파일을 고치지 않고 판을 줄 때 쓴다
VERSION="${CUBIE_VERSION:-$(tr -d ' \n' < VERSION)}"
if [ "$UNIVERSAL" = 1 ]; then ARCHS="arm64 x86_64"; else ARCHS="$(uname -m)"; fi

# 네이티브 화면 정적 라이브러리(docs/52 5-2, CUBIE_NATIVE=1 실험). 앱과 같은 칩으로 만든다
if [ "$UNIVERSAL" = 1 ]; then scripts/build-native.sh --universal; else scripts/build-native.sh; fi

# 칩마다 따로 빌드해 lipo로 합친다(`--arch` 두 개를 한 번에 주면 xcbuild로 빌드해 결과 자리가 달라진다).
# 도구 모음에 따라 칩마다 빌드해도 결과 자리(--show-bin-path)가 같아 다음 칩이 덮어쓰므로(2026-11-18),
# 칩마다 빌드한 직후 실행 파일을 따로 복사해 둔다.
SLICE_DIR=.build/slices
rm -rf "$SLICE_DIR"
mkdir -p "$SLICE_DIR"
SLICES=""
for arch in $ARCHS; do
  nice -n 15 swift build -c release --arch "$arch"
  cp "$(swift build -c release --arch "$arch" --show-bin-path)/Cubie" "$SLICE_DIR/Cubie-$arch"
  SLICES="$SLICES $SLICE_DIR/Cubie-$arch"
done
BIN_DIR="$(swift build -c release --arch "$(echo "$ARCHS" | cut -d' ' -f1)" --show-bin-path)"

APP=Cubie.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$APP/Contents/Frameworks"
# shellcheck disable=SC2086
lipo -create $SLICES -output "$APP/Contents/MacOS/Cubie"
# 칩마다 하나씩 확인한다(새 lipo는 -verify_arch 뒤 여러 칩을 받지 않는다, 2026-11-18)
for arch in $ARCHS; do lipo "$APP/Contents/MacOS/Cubie" -verify_arch "$arch"; done
strip -rSTx "$APP/Contents/MacOS/Cubie"

cp Resources/Info.plist "$APP/Contents/Info.plist"
# 앱 아이콘(scripts/icon/make-art.mjs)과 메뉴 막대 아이콘(scripts/make-menu-icon.swift)
cp Resources/AppIcon.icns Resources/MenuIcon*.png "$APP/Contents/Resources/"
# 메뉴 막대 티어 아이콘 층(scripts/make-menu-tier-icons.swift, docs/52 5-26)
cp -R Resources/MenuTier "$APP/Contents/Resources/"
# 티어 엠블럼(네이티브 화면). 사이트 3D 엠블럼을 정면에서 찍은 정지 그림, apps/web/scripts/render-emblem-posters.mjs가 만든다
cp -R Resources/Emblems "$APP/Contents/Resources/"
# 티어표 진열 사다리 칸 그림은 사이트 진열 칸 그림을 그대로 쓴다(17각 띠, 같은 render-emblem-posters.mjs가 만든다, docs/52 5-11)
# 큐브 크기마다(3×3은 Emblems/ladder, 그 밖은 Emblems/<n>x<n>/ladder, docs/47 16-63)
mkdir -p "$APP/Contents/Resources/Emblems/ladder"
cp ../web/public/cube/tiers/emblem3d/sprite/*.webp "$APP/Contents/Resources/Emblems/ladder/"
for c in 2 4 5 6 7; do
  mkdir -p "$APP/Contents/Resources/Emblems/${c}x${c}/ladder"
  cp ../web/public/cube/tiers/emblem3d/${c}x${c}/sprite/*.webp "$APP/Contents/Resources/Emblems/${c}x${c}/ladder/"
done
plutil -insert CFBundleShortVersionString -string "$VERSION" "$APP/Contents/Info.plist"
plutil -insert CFBundleVersion -string "$VERSION" "$APP/Contents/Info.plist"

# Sparkle.framework(배포본은 arm64·x86_64가 함께 든 판). 심볼 링크를 그대로 두려고 ditto로 옮긴다.
# 프레임워크는 Sparkle이 서명한 그대로 둔다(앱은 hardened runtime이 아니라 라이브러리 서명 확인을 하지 않는다).
ditto "$BIN_DIR/Sparkle.framework" "$APP/Contents/Frameworks/Sparkle.framework"

IDENTITY="${CUBIE_SIGN_IDENTITY:-}"
if [ -n "$IDENTITY" ] && security find-identity -v -p codesigning | grep -F "\"$IDENTITY\"" >/dev/null; then
  codesign --force --sign "$IDENTITY" "$APP"
  SIGNED="$IDENTITY"
else
  if [ -n "$IDENTITY" ]; then echo "코드 서명 신원 「$IDENTITY」를 키체인에서 못 찾아 ad-hoc으로 서명한다" >&2; fi
  codesign --force --sign - "$APP"
  SIGNED=ad-hoc
fi
codesign --verify --deep --strict "$APP"
echo "만듦: $(pwd)/$APP (판 $VERSION, $(lipo -archs "$APP/Contents/MacOS/Cubie"), 서명 $SIGNED)"
