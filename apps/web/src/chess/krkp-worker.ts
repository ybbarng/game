// 킹+룩 대 킹+폰 연습 표(폰 세로줄마다)와 킹+룩 대 킹 표를 화면 밖에서 만든다. 만든 표는 버퍼째 넘긴다(`krkp-load.ts`).
import { buildKrkpFile } from "@game/chess-ai/krkp";
import { tbTable } from "@game/chess-ai/tablebase";

declare const self: {
  onmessage: ((event: { data: number[] }) => void) | null;
  postMessage: (message: unknown, transfer: ArrayBuffer[]) => void;
};

self.onmessage = (event) => {
  const files = event.data;
  const tables = files.map((f) => buildKrkpFile(f));
  const krk = tbTable({ white: "R", black: null }, "w").value;
  self.postMessage({ files, tables, krk }, [
    ...tables.map((t) => t.buffer as ArrayBuffer),
    krk.buffer as ArrayBuffer,
  ]);
};
