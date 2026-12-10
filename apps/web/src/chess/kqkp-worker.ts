// 킹+퀸 대 킹+폰 표(폰이 2번째 가로줄)와 킹+퀸 대 킹 표를 화면 밖에서 만든다(몇 초 걸린다). 만든 표는 버퍼째 넘긴다(`kqkp-load.ts`).
import { buildKqkpSlice } from "@game/chess-ai/kqkp";
import { tbTable } from "@game/chess-ai/tablebase";

declare const self: {
  onmessage: (() => void) | null;
  postMessage: (message: unknown, transfer: ArrayBuffer[]) => void;
};

self.onmessage = () => {
  const slice = buildKqkpSlice();
  const kqk = tbTable({ white: "Q", black: null }, "w").value;
  self.postMessage({ slice, kqk }, [
    slice.buffer as ArrayBuffer,
    kqk.buffer as ArrayBuffer,
  ]);
};
