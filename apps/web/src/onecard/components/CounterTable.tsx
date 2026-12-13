import { cn } from "@/lib/cn";

import {
  COUNTER_COLUMNS,
  COUNTER_TABLE,
  VERDICT_SPOKEN,
  VERDICT_TEXT,
} from "../counter-table";

/** 받아치기 표(규칙 화면 「공격」 아래). 칸 값은 엔진 판정에서 만든 `COUNTER_TABLE` */
export function CounterTable() {
  return (
    <table
      aria-label="받아치기 표"
      data-counter-table
      className="mt-2 w-full table-fixed border-collapse text-center text-xs"
    >
      <colgroup>
        <col />
      </colgroup>
      <colgroup span={COUNTER_COLUMNS.length} />
      <thead>
        <tr>
          <td />
          <th
            scope="colgroup"
            colSpan={COUNTER_COLUMNS.length}
            className="p-1 font-normal opacity-70"
          >
            받아칠 카드
          </th>
        </tr>
        <tr>
          <th scope="col" className="p-1 text-left font-normal opacity-70">
            받은 공격
          </th>
          {COUNTER_COLUMNS.map((c) => (
            <th key={c.id} scope="col" className="p-1 font-bold">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {COUNTER_TABLE.map(({ row, cells }) => (
          <tr key={row.id} className="border-white/10 border-t">
            <th scope="row" className="p-1 text-left font-bold">
              {row.label}
            </th>
            {cells.map(({ column, verdict }) => (
              <td
                key={column.id}
                data-verdict={verdict}
                aria-label={VERDICT_SPOKEN[verdict]}
                className={cn(
                  "break-keep p-1",
                  verdict === "no" ? "opacity-50" : "text-emerald-300",
                )}
              >
                {VERDICT_TEXT[verdict]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
