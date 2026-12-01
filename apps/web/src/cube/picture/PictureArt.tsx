import type { MarkArt } from "./mark";

/**
 * 그림 큐브 무늬 한 칸(SVG). 칸 한 변 = 1인 자리에 그리므로 `transform`으로 칸에 맞춘다(비스듬한 면이면 찌그러진다).
 * 큐브 그림(`CubePoster`)이 스티커·거울 판 칸 위에 얹는다
 */
export function PictureArt({
  art,
  transform,
}: {
  art: MarkArt;
  transform: string;
}) {
  return (
    <g transform={transform} data-picture-art={art.key} pointerEvents="none">
      {art.paths.map((p) => (
        <path
          key={p.d}
          d={p.d}
          fill={p.fill}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}
