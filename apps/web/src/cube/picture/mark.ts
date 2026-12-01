import { cubeTopology, type PieceKind } from "@game/cube-engine";

/**
 * 그림 큐브의 무늬 모듈 계약(docs/55 3절 3번, docs/47 16-50). 무늬 하나가 모듈 하나이고, 지금 쓰는 무늬는
 * `current-mark.ts` 한 곳에서 고른다. 그리기(3D 큐브·거울 판·정지 그림)는 이 계약만 부르므로 무늬 모듈을 바꿔도
 * 다른 코드는 바뀌지 않는다.
 *
 * - 좌표: 스티커 한 변 = 1인 정사각형(왼쪽 위 0,0 · 오른쪽 아래 1,1). 위쪽(-y)이 그 스티커의 「위」다.
 * - 스티커의 「위」는 맞춘 큐브에서 옆 네 면은 흰 면 쪽, 흰 면은 파란 면 쪽, 노란 면은 초록 면 쪽이다(엔진 `FACE_UPS`).
 *   스티커가 돌아가면(엔진 `twist`) 무늬도 함께 돌아 보인다.
 * - 무늬는 스티커 정체(맞춘 큐브에서의 면·줄·칸·조각 종류)마다 고른다. 같은 그림이면 같은 `key`를 준다(그리기가 그림을
 *   한 번만 만든다).
 */

export interface MarkPath {
  /** SVG 경로(위 좌표) */
  d: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface MarkArt {
  key: string;
  paths: readonly MarkPath[];
}

/** 무늬를 고를 때 보는 스티커 정체 */
export interface MarkSticker {
  n: number;
  /** 맞춘 큐브에서 있던 면(U R F D L B = 0~5) */
  face: number;
  row: number;
  col: number;
  kind: PieceKind;
}

export interface PictureMark {
  /** 무늬 이름(시험·화면 시험 표시 `data-picture-mark`) */
  id: string;
  /** 이 스티커에 그릴 무늬. 없으면 null(민무늬) */
  artFor(sticker: MarkSticker): MarkArt | null;
}

const cache = new WeakMap<PictureMark, Map<number, (MarkArt | null)[]>>();

/** 크기 n 스티커 정체 id(엔진 `state.perm`의 값)의 무늬 */
export function markArtOf(
  mark: PictureMark,
  n: number,
  id: number,
): MarkArt | null {
  let byN = cache.get(mark);
  if (!byN) {
    byN = new Map();
    cache.set(mark, byN);
  }
  let arts = byN.get(n);
  if (!arts) {
    const topo = cubeTopology(n);
    arts = topo.stickers.map((s) =>
      mark.artFor({
        n,
        face: s.face,
        row: s.row,
        col: s.col,
        kind: topo.pieces[s.piece]?.kind ?? "corner",
      }),
    );
    byN.set(n, arts);
  }
  return arts[id] ?? null;
}
