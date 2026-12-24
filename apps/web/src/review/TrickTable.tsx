import { CardChip } from "./CardChip";

export interface TrickRow {
  leader: number;
  plays: { seat: number; card: string }[];
  winner: number;
}

/** 턴 표: 행 = 턴, 열 = 자리. 선은 테두리, 먹은 사람은 금색 테두리 */
export function TrickTable({
  tricks,
  seats,
  name,
  mark,
}: {
  tricks: readonly TrickRow[];
  seats: readonly number[];
  name: (seat: number) => string;
  /** 칸에 덧붙일 표시(마이티·조커콜 등). `trick`은 0부터 센 턴 */
  mark?: (card: string, seat: number, trick: number) => string | null;
}) {
  return (
    <div className="overflow-x-auto">
      {/* 카드 칸은 글자 사이에서 줄을 바꾸지 않고(`wrap-normal`), 긴 이름만 줄을 바꾼다 */}
      <table className="wrap-normal w-full text-center text-xs">
        <thead className="text-white/60">
          <tr>
            <th className="px-1 py-1 text-left font-normal">턴</th>
            {seats.map((s) => (
              <th key={s} className="px-1 py-1 font-normal">
                <span className="wrap-break-word mx-auto block max-w-16">
                  {name(s)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tricks.map((t, i) => (
            <tr
              // biome-ignore lint/suspicious/noArrayIndexKey: 턴 순서가 곧 정체다
              key={i}
              className="border-white/10 border-t"
            >
              <td className="px-1 py-1 text-left text-white/60">{i + 1}</td>
              {seats.map((s) => {
                const play = t.plays.find((p) => p.seat === s);
                const extra = play && mark?.(play.card, s, i);
                return (
                  <td key={s} className="px-1 py-1">
                    {play ? (
                      <span
                        className={
                          s === t.leader
                            ? "inline-flex flex-col items-center rounded border border-white/40 px-0.5"
                            : "inline-flex flex-col items-center"
                        }
                      >
                        <CardChip card={play.card} strong={s === t.winner} />
                        {extra && (
                          <span className="whitespace-pre-line text-[9px] text-amber-200 leading-tight">
                            {extra}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-white/30">·</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[10px] text-white/75">
        흰 테두리 = 선, 금색 테두리 = 그 턴을 먹은 카드
      </p>
    </div>
  );
}
