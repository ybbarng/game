# 배포 (game.byb.kr)

byb.kr 서버의 규칙(`servers` 저장소 `byb.kr/apps/README.md`)을 따른다. 이미지는 GitHub Actions 가 빌드해 GHCR 에 올리고,
서버는 받아서 띄우기만 한다. 서버에서는 빌드하지 않는다.

## 나누는 일

| 어디 | 무엇 |
|---|---|
| **이 저장소** | `Dockerfile`(정적 빌드 → nginx), `.github/workflows/image.yml`(빌드 → `ghcr.io/ybbarng/mighty` → SSH 로 `deploy <sha>`/`test <sha>`), `deploy/nginx.conf` |
| **servers 저장소 `byb.kr/apps/mighty/`** | `compose.yaml`, `deploy.sh`(wine 의 것을 본떠 이름·헬스체크만 바꾼다) |
| **서버에만** | `~/.ssh/authorized_keys` 의 배포 키 한 줄 |

정적 사이트라 DB·배포 전 단계(`ops/release.sh`)·도구 이미지가 없다. 헬스체크 주소는 `/healthz`(늘 200).

## 이 저장소의 GitHub 설정

- 시크릿: `SERVER_HOST`(byb.kr), `SERVER_USER`(ybbarng), `SERVER_SSH_KEY`(mighty 전용 배포 키의 개인키). 시크릿이 없으면 이미지만 올리고 배포는 건너뛴다.

## servers 저장소에 둘 compose.yaml 초안

```yaml
# game.byb.kr — 이미지는 ybbarng/mighty 의 GitHub Actions 가 GHCR 에 올린다. 배포는 deploy.sh.
services:
  mighty:
    image: ghcr.io/ybbarng/mighty:${MIGHTY_TAG:-latest}
    restart: unless-stopped
    mem_limit: 32m
    read_only: true
    tmpfs:
      - /var/cache/nginx
      - /var/run
      - /tmp
    networks: [web]
    labels:
      - traefik.enable=${MIGHTY_TRAEFIK:-true} # 시험 판(deploy.sh test)은 false
      - traefik.http.routers.mighty-secure.rule=Host(`game.byb.kr`)
      - traefik.http.routers.mighty-secure.entrypoints=websecure
      - traefik.http.routers.mighty-secure.tls.certresolver=le
      - traefik.http.services.mighty.loadbalancer.server.port=80

networks:
  web:
    external: true
```

`deploy.sh` 는 wine 의 것에서 DB 백업·`tools` 단계를 빼고, 헬스체크를 이렇게 바꾼다(nginx alpine 에는 busybox wget 이 있다):

```sh
CODE=$(docker compose exec -T mighty wget -qO /dev/null -S http://127.0.0.1/healthz 2>&1 | awk '/HTTP\//{print $2; exit}' || echo 000)
```

## 붕어빵 톡톡 웹판 (/bungeo/, 2026-12-14)

클리커 게임 붕어빵 톡톡(저장소 `ybbarng/bungeo-toktok`, MIT) 웹판을 `game.byb.kr/bungeo/`에 낸다. 그 저장소는 2026-12-16부터 비공개라, 이 맥에서 빌드한 **결과물만** 이 저장소 `apps/web/vendor/bungeo/`에 커밋해 두고 배포 때 복사한다(2026-12-16 사용자 정함). 붕어빵 소스(TypeScript·시험·설정)는 이 공개 저장소에 넣지 않는다.

- 결과물 폴더: `site/`는 `/bungeo/`에 그대로 나가는 파일(index.html, `assets/`, sw.js, manifest.webmanifest, 아이콘, og.png), `build.json`은 빌드한 커밋 40자와 빌드 날짜다. 소스 지도(`.map`)는 넣지 않는다(소스가 통째로 들어갈 수 있다).
- 이미지를 만들 때 `apps/web/scripts/add-bungeo.mjs`(하는 일은 `add-bungeo-core.mjs`)가 `site/`의 필수 파일을 확인하고 `out/bungeo/`로 복사한다. 받거나 빌드하지 않는다. 이어 `build-hashes.mjs`를 다시 돌려 화면 코드 해시 목록에도 싣는다. Image 워크플로의 `reproduce` 작업도 같은 두 명령을 돌려 이미지와 견준다(docs/36 11-8).
- **새 판을 올리려면** HQ가 이 맥에서 `node apps/web/scripts/vendor-bungeo.mjs <커밋 40자>`를 돌려 바뀐 결과물 폴더를 PR로 올린다. 스크립트는 그 저장소를 이 맥의 git 자격으로 받아(`git fetch`, git 객체 해시로 내용이 그 커밋인지 확인된다) 커밋이 **main에 머지된 것**인지 `git merge-base --is-ancestor`로 보고(GitHub는 포크끼리 객체를 함께 써서 포크에만 있는 커밋도 원래 저장소 주소로 받아진다), `web/`을 `VITE_GAME_SERVER=`(비움, 웹판은 광고 보상 서버를 읽지 않는다)와 `VITE_SITE_URL=https://game.byb.kr/bungeo/`(링크 미리보기 절대 주소)로 빌드한다(바깥 `VITE_*`는 뺀다). 결과물이 필수 파일을 갖추고 소스 지도가 없어야 `site/`를 통째로 바꾸고 `build.json`을 적는다. 웹판은 같은 출처에서 돌아 별 따기 자격(localStorage)에 닿으므로 PR을 올리기 전에 HQ가 그 저장소에서 `web/` 변경을 리뷰한다.
- 그 저장소가 비공개라 **바깥 사람은 결과물이 소스에서 나왔는지 확인할 수 없다.** 재현 확인(docs/36 11-8)은 이 저장소에 커밋된 결과물이 배포된 파일과 같은지까지만 보인다.
- PR CI의 `bungeo` 작업(`ci.yml`)이 결과물 폴더·스크립트·`Dockerfile`·워크플로가 바뀐 PR에서 결과물을 한 번 복사해 보고(필수 파일·소스 지도 검사 포함), 빌드한 커밋이 바뀌었으면 옛·새 커밋 번호를 실행 요약과 알림에 찍는다(비공개라 비교 링크는 찍지 않는다). `ci-ok`가 이 작업을 기다린다.
- 주소: `/bungeo` → `/bungeo/` 301(자산을 `./assets/` 상대 주소로 불러 끝 빗금이 있어야 한다), 페이지는 no-cache, `assets/`는 해시 붙은 이름이라 1년 immutable(`nginx.conf`, 검사 표 `nginx-check/check.sh`). 서비스 워커는 `/bungeo/`를 Next 첫 화면으로 바꿔 내지 않는다(`public/sw.js`).
- 홈 화면 설치(2026-12-14, 웹판 0c4d784부터): 웹판이 제 서비스 워커 `/bungeo/sw.js`(범위 `/bungeo/`, 저장소 이름 `bungeo-…`)와 설치 목록 `/bungeo/manifest.webmanifest`를 낸다. 둘 다 no-cache이고 목록은 `application/manifest+json`이다(`nginx.conf`, 검사 표). 같은 출처라 저장소(Cache Storage)를 함께 쓰므로 사이트 서비스 워커는 판을 바꿀 때 제 앞머리 `mighty-` 저장소만 지운다(예전에는 제 것 밖을 모두 지워 웹판의 오프라인 저장본도 지웠다).
- 첫 화면 카드는 `games/registry.ts`의 `LINKED_GAMES`, 그림 `public/icons/bungeo-toktok.png`, 라이선스 `public/licenses/bungeo-toktok.txt`(저작권자가 이 사이트와 같아 링크 없이 함께 낸다. 첫 화면에는 카드 하나만 둔다, 2026-12-14 사용자 정함).
- 로컬·CI의 `pnpm --filter @game/web build`와 화면 시험 결과물에는 `/bungeo/`가 없다(첫 화면 카드의 주소만 본다).

## TURN 중계 (2026-10-27)

직접 연결이 막힌 네트워크(회사 와이파이 등)를 위한 TURN(coturn)은 servers 저장소 `byb.kr/apps/turn/` 이 맡는다.

- 주소: `turns:turn.byb.kr:443?transport=tcp` 하나. traefik 이 443 에서 넘긴다(새 포트를 열지 않는다). 그래서 두 사람 모두 이 TURN 으로 중계할 때만 이어진다.
- 계정: 앱이 방에 들어갈 때 같은 출처 `GET /turn-credentials` → `{username, credential, urls, ttl}`(요청마다 새 계정, 6시간). 계정을 번들에 넣지 않는다. 못 받으면 TURN 없이 잇는다(`apps/web/src/net/turn.ts`).
- 서비스 워커는 이 주소를 저장하지 않는다(`public/sw.js` 의 `NO_STORE`).
- 남용 막기(대역폭·동시 중계 수 제한, 내부 주소로 중계 금지)는 servers 쪽 설정에 있다.

## 신호 서버

방에서 서로를 찾는 신호(trystero의 알리기·연결 정보)는 servers 저장소 `byb.kr/apps/mighty-signal/` 이 맡는다(2026-10-27부터, 그 전에는 공개 Nostr 릴레이).

- 주소: 같은 출처 `https://game.byb.kr/signal/`. `GET /signal/sub?t=<주제>` 로 구독(SSE), `POST /signal/pub?t=<주제>` 로 올린다. 주제는 방 코드에서 만든 SHA-1 해시(바이트마다 36진수, 20~40자).
- 저장하지 않고 지금 구독한 사람에게만 넘긴다. 내용은 trystero가 방 코드로 암호화한 연결 정보라 서버가 읽지 못한다.
- 앱 쪽은 `apps/web/src/net/signal.ts`(trystero `createTopicStrategy`). 같은 서버를 통로 셋(`LANES`)으로 써서 연결 시도를 겹친다(한 사람이 들어갈 때 구독 6개, 올리기 수십 번). 주소는 `NEXT_PUBLIC_SIGNAL_URL`(기본 `https://game.byb.kr/signal`). 개발 서버(localhost:3456)도 같은 서버를 쓴다.
- 서비스 워커는 `/signal/` 아래를 건드리지 않는다(`public/sw.js` 의 `NO_STORE_PREFIXES`).
- 남용 막기: Traefik 요청 횟수 제한, 본문 16KB, 연결 수(전체·IP·주제), 다른 사이트 출처 거절.

## 확인

- `https://game.byb.kr` 첫 화면, `/cards` 카드 모음, `/healthz` 가 열린다.
- 한 화면은 주소 하나로만 열린다(2026-12-05, `deploy/nginx.conf` 맨 위 map): `/cube/` → `/cube`, `/cube.html` → `/cube`, `/index.html` → `/` 가 301(쿼리 문자열 유지). noindex인 `/404.html`·`/_not-found.html`은 그대로 200. CI 「nginx 리디렉션 확인」이 `deploy/nginx-check/`(시험 자료와 주소 표 `check.sh`)로 실제 요청을 보내 본다.
- 홈 화면에 추가했을 때 아이콘과 이름이 나온다(`manifest.webmanifest`).
- 휴대폰 두 대(다른 네트워크)로 방을 만들고 들어가 한 판을 끝까지 둔다. 끝에 "공정성 확인" 문구가 나온다.
- 방에 들어가면 브라우저 개발자 도구의 네트워크 탭에서 `/signal/sub` 구독 두 개(방 공용·내 주제)가 열려 있다.
