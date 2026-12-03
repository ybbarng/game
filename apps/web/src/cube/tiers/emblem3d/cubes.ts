/**
 * 엠블럼 속 큐브 크기(docs/47 16-63). 티어는 큐브 크기마다 매기므로 엠블럼 속 큐브도 그 크기 칸 수로 그린다(3D 장면
 * `BuildOptions.cubeCells`). 미리 찍은 그림(대기 그림·진열 칸 그림·정지 그림)은 3×3이 예전 자리 그대로이고, 그 밖의
 * 크기는 `<n>x<n>/` 아래 같은 꼴로 둔다(`scripts/render-emblem-posters.mjs`, Cubie `Resources/Emblems/<n>x<n>/`).
 */

/** 엠블럼을 찍어 둔 큐브 크기(티어를 매기는 크기, `table.ts` `TIER_TABLE`) */
export const EMBLEM_CUBES = [2, 3, 4, 5, 6, 7] as const;
export type EmblemCube = (typeof EMBLEM_CUBES)[number];

/** 큐브 크기 → 엠블럼 큐브 칸 수. 찍어 두지 않은 크기(또는 모름)는 3×3 */
export function emblemCube(n: number | undefined): EmblemCube {
  return EMBLEM_CUBES.find((c) => c === n) ?? 3;
}

/** 그 크기 그림이 놓인 하위 폴더(3×3은 빈 글, 그 밖은 `/2x2` 꼴) */
export function cubeDir(n: number | undefined): string {
  const c = emblemCube(n);
  return c === 3 ? "" : `/${c}x${c}`;
}
