import { cn } from "@/lib/cn";

/** 화투 셋이 함께 쓰는 합계 표. 판 도중에 끝내 이번 판 점수표가 없을 때, 앞 판까지의 합계를 보인다 */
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
              <td className="text-right">{total}점</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
