#!/usr/bin/env bash
# deploy/nginx.conf 의 주소 규칙을 실제 nginx로 확인한다(CI 「nginx 리디렉션 확인」).
# 시험 자료 html/ 과 nginx.conf 를 운영과 같은 nginx 이미지에 넣어 띄운 뒤 이 스크립트를 돌린다.
#   bash deploy/nginx-check/check.sh http://127.0.0.1:8080
# 아래 표의 주소마다 상태와 Location 이 기대값과 같은지 보고, 하나라도 다르면 실패한다.
set -euo pipefail

BASE="${1:-http://127.0.0.1:8080}"

# nginx 가 뜰 때까지 헬스체크를 다시 시도한다(고정 시간 대기 없음).
# 연결 거부만이 아니라 뜨는 중에 끊긴 연결(curl 56)도 다시 시도한다(--retry-all-errors, 2026-12-05 #546 CI에서 56으로 실패).
curl -sf -o /dev/null --retry 30 --retry-all-errors --retry-delay 1 "$BASE/healthz"

# 주소                              상태  Location(없으면 -)
TABLE='
/healthz                            200   -
/                                   200   -
/?a=1                               200   -
/index.html                         301   /
/index.html?a=b                     301   /?a=b
/cube                               200   -
/cube/                              301   /cube
/cube/?seed=3&x=1                   301   /cube?seed=3&x=1
/cube//                             301   /cube
/cube.html                          301   /cube
/cube.html?x=1                      301   /cube?x=1
/cube?next=/a/                      200   -
/cube/learn                         200   -
/cube/learn/                        301   /cube/learn
/cube/learn/333-start               200   -
/cube/learn/333-start/              301   /cube/learn/333-start
/cube/learn/333-start.html          301   /cube/learn/333-start
/cube/tiers/emblems                 301   /cube/tiers
/cube.txt                           200   -
/cube/opengraph-image/share.png     200   -
/stardraw                           200   -
/stardraw/                          301   /stardraw
/stardraw.html                      301   /stardraw
/stardraw/verify                    200   -
/stardraw/verify.html               301   /stardraw/verify
/stardraw/demo                      404   -
/404.html                           200   -
/_not-found.html                    200   -
/sw.js                              200   -
/_next/static/x.js                  200   -
/lab                                404   -
/lab/                               301   /lab
/lab/reaction                       200   -
/nope                               404   -
//evil.com/                         404   -
/bungeo                             301   /bungeo/
/bungeo?a=1                         301   /bungeo/?a=1
/bungeo.html                        301   /bungeo/
/bungeo/index.html                  200   -
/bungeo//                           301   /bungeo/
/bungeo/                            200   -
/bungeo/?a=1                        200   -
/bungeo/assets/index-x.js           200   -
/bungeo/assets/nope.js              404   -
/bungeo/assets/sound-x.m4a          200   -
/bungeo/sw.js                       200   -
/bungeo/manifest.webmanifest        200   -
/bungeo/nope                        404   -
/bungeox                            404   -
'

# 주소                              Cache-Control(없으면 -)
CACHE_TABLE='
/                                   no-cache
/cube                               no-cache
/_next/static/x.js                  public, max-age=31536000, immutable
/bungeo/                            no-cache
/bungeo/index.html                  no-cache
/bungeo/assets/index-x.js           public, max-age=31536000, immutable
/bungeo/assets/sound-x.m4a          public, max-age=31536000, immutable
/bungeo/sw.js                       no-cache
/bungeo/manifest.webmanifest        no-cache
'

# 주소                              Content-Type(앞부분)
TYPE_TABLE='
/bungeo/manifest.webmanifest        application/manifest+json
/bungeo/assets/sound-x.m4a          audio/x-m4a
'

fail=0
while read -r path want_code want_loc; do
  [ -z "$path" ] && continue
  got=$(curl -s -o /dev/null --path-as-is -w '%{http_code} %header{location}' "$BASE$path")
  got_code=${got%% *}
  got_loc=${got#* }
  [ -z "$got_loc" ] && got_loc=-
  if [ "$got_code" = "$want_code" ] && [ "$got_loc" = "$want_loc" ]; then
    printf 'ok    %-36s %s %s\n' "$path" "$got_code" "$got_loc"
  else
    printf 'FAIL  %-36s 기대 %s %s, 받음 %s %s\n' "$path" "$want_code" "$want_loc" "$got_code" "$got_loc"
    fail=1
  fi
done <<<"$TABLE"

while read -r path want; do
  [ -z "$path" ] && continue
  got=$(curl -s -o /dev/null --path-as-is -w '%header{cache-control}' "$BASE$path")
  [ -z "$got" ] && got=-
  if [ "$got" = "$want" ]; then
    printf 'ok    %-36s Cache-Control %s\n' "$path" "$got"
  else
    printf 'FAIL  %-36s Cache-Control 기대 %s, 받음 %s\n' "$path" "$want" "$got"
    fail=1
  fi
done <<<"$CACHE_TABLE"

while read -r path want; do
  [ -z "$path" ] && continue
  got=$(curl -s -o /dev/null --path-as-is -w '%header{content-type}' "$BASE$path")
  if [ "${got%%;*}" = "$want" ]; then
    printf 'ok    %-36s Content-Type %s\n' "$path" "$got"
  else
    printf 'FAIL  %-36s Content-Type 기대 %s, 받음 %s\n' "$path" "$want" "${got:--}"
    fail=1
  fi
done <<<"$TYPE_TABLE"

exit "$fail"
