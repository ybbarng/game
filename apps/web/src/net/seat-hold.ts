import { holdRoom, type RoomHold } from "./room-hold";
import { behind, numbering, type TabNumber, writeNumber } from "./room-number";
import {
  clearSeatToken,
  fairStoreFor,
  loadSeatToken,
  type SavedSeat,
  saveSeatToken,
} from "./session";
import { randomId, type Transport } from "./transport";

/** 참가자 탭이 잡은 자리. 자리 하나는 한 탭에서만 쓴다 */
export interface SeatHold {
  readonly hold: RoomHold;
  /** 이 탭에 남긴 자리. 새 손님이면 null */
  readonly saved: SavedSeat | null;
  save(seat: Omit<SavedSeat, "id">): void;
  readonly fairStore: ReturnType<typeof fairStoreFor>;
  /** 이 연결을 닫을 때(방을 나갈 때) 자리를 놓는다 */
  releaseWith(transport: Transport): void;
}

const numberKey = (room: string) => `mighty-seat-no-${room}`;
const seatName = (id: string) => `seat-${id}`;

function tabNumber(room: string): TabNumber {
  try {
    return JSON.parse(sessionStorage.getItem(numberKey(room)) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * 탭에 남긴 자리를 잡는다. 다른 탭이 쓰고 있거나 다른 탭에서 더 나아간 자리면(탭을 복제했다) 이 탭에 남긴 것을 지우고
 * 새 손님으로 들어간다. 한 브라우저의 두 탭이 따로 들어온 자리는 서로 다른 자리라 함께 쓴다
 */
export async function holdSeat(
  room: string,
  host?: string,
  options?: Parameters<typeof holdRoom>[1],
): Promise<SeatHold> {
  let saved = loadSeatToken(room, host);
  let id = saved?.id ?? randomId();
  let hold = await holdRoom(seatName(id), options);
  if (!hold || (saved && behind(seatName(id), tabNumber(room)))) {
    hold?.release();
    clearSeatToken(room);
    saved = null;
    id = randomId();
    // 새로 지은 이름이라 다른 탭이 잡고 있을 수 없다.
    hold = (await holdRoom(seatName(id), options)) as RoomHold;
  }
  const held = hold;
  const store = fairStoreFor(room);
  const nextNumber = numbering(seatName(id), () => tabNumber(room));
  let released = false;
  /** 자리를 쥔 동안만 남긴다. 놓은 뒤에는 다른 탭이 쓸 수 있어 번호를 올리지 않는다 */
  const write = (put: () => void) => {
    if (held.lost) return;
    put();
    if (released) return;
    const number = nextNumber();
    try {
      sessionStorage.setItem(numberKey(room), JSON.stringify(number));
    } catch {
      // 이 탭의 번호를 못 올렸으면 모두가 보는 번호도 그대로 둔다. 새로고침한 제 자리를 잃지 않게 한다.
      return;
    }
    writeNumber(seatName(id), number.no);
  };
  return {
    hold: held,
    saved,
    save: (seat) => write(() => saveSeatToken(room, { ...seat, id })),
    fairStore: {
      load: () => store.load(),
      save: (value) => write(() => store.save(value)),
      clear: () => write(() => store.clear()),
    },
    releaseWith(transport) {
      const leave = transport.leave.bind(transport);
      transport.leave = () => {
        leave();
        released = true;
        held.release();
      };
    },
  };
}
