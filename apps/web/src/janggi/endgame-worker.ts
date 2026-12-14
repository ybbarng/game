// 장기 끝내기 승패표를 화면 밖에서 만든다(짜임에 따라 몇 초 걸린다). 바뀐 짜임의 표까지 버퍼째 넘긴다(`endgame-load.ts`).
import {
  builtEndgameTables,
  type EndgameMaterial,
  endgameTable,
  type TableRule,
} from "@game/janggi-ai/endgame-table";

declare const self: {
  onmessage: ((event: { data: EndgameRequest }) => void) | null;
  postMessage: (message: unknown, transfer: ArrayBuffer[]) => void;
};

export interface EndgameRequest {
  material: EndgameMaterial;
  rule: TableRule;
}

self.onmessage = (event) => {
  endgameTable(event.data.material, event.data.rule);
  const tables = builtEndgameTables();
  self.postMessage(
    tables,
    tables.map((t) => t.value.buffer as ArrayBuffer),
  );
};
