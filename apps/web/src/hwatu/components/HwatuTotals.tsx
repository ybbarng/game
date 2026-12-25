import { cn } from "@/lib/cn";
import { minusOnly } from "@/lib/signed";

/** 화투 셋이 함께 쓰는 합계 표. 게임을 중간에 끝냈을 때(판 도중이든 판이 끝난 화면이든) 판 점수표 대신 지금까지의 합계를 보인다 */
export function HwatuTotals({
  totals,
  name,
  me,
}: {
  totals: readonly number[];
  name: (seat: number) => string;
  me: number;
}) {
  return (
    <div className="rounded-2xl border border-white/15 bg-black/60 px-4 py-2">
      <table
        aria-label="합계"
        className="wrap-normal w-full text-sm tabular-nums"
      >
        <thead className="text-white/60 text-xs">
          <tr>
            <th className="text-left font-normal">이름</th>
            <th className="text-right font-normal">합계</th>
          </tr>
        </thead>
        <tbody>
          {totals.map((total, seat) => (
            <tr
              // biome-ignore lint/suspicious/noArrayIndexKey: 자리 번호가 곧 정체다
              key={seat}
              className={cn(seat === me && "font-bold text-amber-200")}
            >
              <td className="wrap-anywhere py-0.5">{name(seat)}</td>
              <td className="text-right">{minusOnly(total, 0)}점</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
