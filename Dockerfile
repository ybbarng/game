# game 이미지 — GitHub Actions 가 빌드해 GHCR(ghcr.io/ybbarng/game)에 올린다. 서버에서는 빌드하지 않는다.
#
# 서버 없는 정적 사이트다(Next `output: "export"`). Node 런타임 없이 nginx 가 파일만 낸다.
# 그래서 standalone·node-linker=hoisted 는 필요 없고, DB 가 없으니 도구 이미지·배포 전 단계도 없다.
# 온라인 대전에서 서로를 찾는 신호 서버는 servers 저장소 byb.kr/apps/game-signal 이 따로 띄운다.

# Node 판은 .node-version(CI·재현 빌드)과 같은 정확한 판으로 둔다. 판이 다르면 같은 커밋도 결과물이 달라질 수 있다(docs/36 11-8)
FROM node:24.22.3-bookworm-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
# package.json 의 packageManager(pnpm 버전 고정)를 corepack 이 따른다
RUN corepack enable
# git: 붕어빵 톡톡 웹판을 커밋으로 받는다(add-bungeo.mjs, git 객체 해시로 내용을 확인). 빌드 단계에만 있고 실행 이미지에는 없다
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# 의존성 — lockfile 과 각 패키지의 package.json 이 바뀔 때만 다시 받는다
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/stardraw-server/package.json apps/stardraw-server/
COPY packages/core/package.json packages/core/
COPY packages/engine/package.json packages/engine/
COPY packages/ai/package.json packages/ai/
COPY packages/hearts-engine/package.json packages/hearts-engine/
COPY packages/hearts-ai/package.json packages/hearts-ai/
COPY packages/fair-play/package.json packages/fair-play/
COPY packages/omok-engine/package.json packages/omok-engine/
COPY packages/omok-ai/package.json packages/omok-ai/
COPY packages/janggi-engine/package.json packages/janggi-engine/
COPY packages/janggi-ai/package.json packages/janggi-ai/
COPY packages/hwatu/package.json packages/hwatu/
COPY packages/chess-engine/package.json packages/chess-engine/
COPY packages/chess-ai/package.json packages/chess-ai/
COPY packages/baduk-engine/package.json packages/baduk-engine/
COPY packages/baduk-ai/package.json packages/baduk-ai/
COPY packages/nyrongppong-engine/package.json packages/nyrongppong-engine/
COPY packages/nyrongppong-ai/package.json packages/nyrongppong-ai/
COPY packages/onecard-engine/package.json packages/onecard-engine/
COPY packages/onecard-ai/package.json packages/onecard-ai/
COPY packages/gostop-engine/package.json packages/gostop-engine/
COPY packages/gostop-ai/package.json packages/gostop-ai/
COPY packages/minhwatu-engine/package.json packages/minhwatu-engine/
COPY packages/minhwatu-ai/package.json packages/minhwatu-ai/
COPY packages/baseball-engine/package.json packages/baseball-engine/
COPY packages/baseball-ai/package.json packages/baseball-ai/
COPY packages/yut-engine/package.json packages/yut-engine/
COPY packages/yut-ai/package.json packages/yut-ai/
COPY packages/galaxy-engine/package.json packages/galaxy-engine/
COPY packages/galaxy-ai/package.json packages/galaxy-ai/
COPY packages/stardraw-core/package.json packages/stardraw-core/
COPY packages/stardraw-cli/package.json packages/stardraw-cli/
COPY packages/puzzle-core/package.json packages/puzzle-core/
COPY packages/cube-engine/package.json packages/cube-engine/
COPY packages/cube-reduction/package.json packages/cube-reduction/
COPY packages/cube-solver/package.json packages/cube-solver/
COPY packages/cube-scramble/package.json packages/cube-scramble/
COPY packages/cube-ai/package.json packages/cube-ai/
# lefthook 같은 개발용 설치 스크립트는 돌리지 않는다
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY . .
# 정적 빌드라 주소들은 빌드할 때 들어간다.
#   NEXT_PUBLIC_SITE_URL   공유 미리보기 이미지 주소
#   NEXT_PUBLIC_UMAMI_WEBSITE_ID  사이트 통계(stats.byb.kr umami) ID. 비우면 통계 스크립트를 싣지 않는다(docs/33)
#   NEXT_PUBLIC_STARDRAW_API  하늘의 별 따기 서버 주소(예: /stardraw-api). 비우면 기기 안 연습 장부로 돈다(docs/36 11-5)
#   NEXT_PUBLIC_STARDRAW_DEMO  0이면 로컬·시험 전용 데모 /stardraw/demo를 결과물에서 뺀다(scripts/drop-demo-pages.mjs). 운영 이미지는 늘 0
ARG NEXT_PUBLIC_SITE_URL=https://game.byb.kr
ARG NEXT_PUBLIC_UMAMI_WEBSITE_ID=
ARG NEXT_PUBLIC_STARDRAW_API=
ARG NEXT_PUBLIC_STARDRAW_DEMO=0
# 빌드한 커밋(.git 은 빌드 문맥에 없다). 빌드 id와 화면 코드 해시 목록 build-hashes.json 에 들어간다(docs/36 11-8 재현 빌드)
ARG SOURCE_COMMIT=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_UMAMI_WEBSITE_ID=$NEXT_PUBLIC_UMAMI_WEBSITE_ID \
    NEXT_PUBLIC_STARDRAW_API=$NEXT_PUBLIC_STARDRAW_API \
    NEXT_PUBLIC_STARDRAW_DEMO=$NEXT_PUBLIC_STARDRAW_DEMO \
    SOURCE_COMMIT=$SOURCE_COMMIT \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @game/web build
# 붕어빵 톡톡 웹판(ybbarng/bungeo-toktok)을 정해 둔 커밋으로 받아 빌드해 /bungeo/ 에 넣고, 화면 코드 해시 목록을 다시 적는다.
# 커밋은 apps/web/scripts/add-bungeo-core.mjs 의 BUNGEO_COMMIT. Image 워크플로(.github/workflows/image.yml)의 reproduce 작업도 같은 두 명령을 돌린다(deploy/README.md 「붕어빵 톡톡 웹판」)
RUN node apps/web/scripts/add-bungeo.mjs && node apps/web/scripts/build-hashes.mjs

# 화면 코드 해시 목록만 꺼내는 단계(Image 워크플로가 --output 으로 받아 기록에 남긴다)
FROM scratch AS hashes
COPY --from=build /app/apps/web/out/build-hashes.json /

# 실행 — 서버의 static 앱과 같은 nginx 판. 서버 compose 에서 read_only + tmpfs 로 띄운다
FROM nginx:1.31.8-alpine AS runner
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/out /usr/share/nginx/html
EXPOSE 80
