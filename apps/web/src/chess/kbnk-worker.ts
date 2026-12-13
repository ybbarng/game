// 킹+비숍+나이트 대 킹 메이트 거리 표를 화면 밖에서 만든다(몇 초 걸린다). 만든 표는 버퍼째 넘긴다(`kbnk-load.ts`).
import { buildKbnkTable } from "@game/chess-ai/kbnk";

declare const self: {
  onmessage: (() => void) | null;
  postMessage: (message: unknown, transfer: ArrayBuffer[]) => void;
};

self.onmessage = () => {
  const table = buildKbnkTable();
  self.postMessage(table, [
    table.white.buffer as ArrayBuffer,
    table.black.buffer as ArrayBuffer,
  ]);
};
