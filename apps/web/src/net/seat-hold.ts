import { holdNew, holdRoom, type RoomHold } from "./room-hold";
import { behind, numbering, type TabNumber, writeNumber } from "./room-number";
import {
  clearSeatToken,
  fairStoreFor,
  loadSeatToken,
  type SavedSeat,
  saveSeatToken,
  seatNumberKey,
} from "./session";
import { randomId, type Transport } from "./transport";

/** 참가자 탭이 잡은 자리. 자리 하나는 한 탭에서만 쓴다 */
export interface SeatHold {
  readonly hold: RoomHold;
  /** 이 탭에 남긴 자리. 새 손님이면 null */
  readonly saved: SavedSeat | null;
  /** 이 탭에 남긴 자리를 다른 탭이 쓰고 있어 새 손님으로 들어간다 */
  readonly inOtherTab: boolean;
  save(seat: Omit<SavedSeat, "id">): void;
  /** 새 손님이면 새 자리를 남기기(`save`) 전까지 비어 있고 아무것도 남기지 않는다. 이 탭에 앞 자리의 것이 있을 수 있다 */
  readonly fairStore: Omit<ReturnType<typeof fairStoreFor>, "open">;
  /** 이 연결을 닫을 때(방을 나갈 때) 자리를 놓는다 */
  releaseWith(transport: Transport): void;
}

export const SEAT_IN_OTHER_TAB = "이 자리는 다른 탭에서 쓰고 있어요.";

const seatName = (id: string) => `seat-${id}`;

function tabNumber(room: string): TabNumber {
  try {
    return JSON.parse(sessionStorage.getItem(seatNumberKey(room)) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * 탭에 남긴 자리를 잡는다. 탭을 복제해 다른 탭에서 더 나아간 자리면 이 탭에 남긴 것을 지우고 새 손님으로 들어간다. 다른 탭이
 * 쓰는 중이라 못 잡았으면 남긴 것을 둔 채 새 손님으로 들어간다. 새 자리를 받지 못했으면, 그 탭이 닫힌 뒤 다시 불러
 * 제 자리로 돌아온다. 한 브라우저의 두 탭이 따로 들어온 자리는 서로 다른 자리라 함께 쓴다
 */
export async function holdSeat(
  room: string,
  host?: string,
  options?: Parameters<typeof holdRoom>[1],
): Promise<SeatHold> {
  let saved = loadSeatToken(room, host);
  let kept: RoomHold | null = null;
  let inOtherTab = false;
  // 이름이 없으면 이름을 붙이기 전 화면이 남긴 자리다. 남은 번호는 이 자리의 것이 아니다.
  if (saved?.id) {
    kept = await holdRoom(seatName(saved.id), options);
    inOtherTab = kept === null;
    if (kept && behind(seatName(saved.id), tabNumber(room))) {
      kept.release();
      kept = null;
      clearSeatToken(room);
    }
    if (!kept) saved = null;
  }
  const id = saved?.id ?? randomId();
  const hold = kept ?? (await holdNew(seatName(id), options));
  const store = fairStoreFor(room);
  const nextNumber = numbering(seatName(id), () => tabNumber(room));
  /** 탭에 남은 것이 이 자리의 것이다 */
  let mine = saved !== null;
  /** 이 자리에 만들어 둔 작은 칸의 표시. `passNoted`는 게임이 바뀌며 칸을 비울 때 켜질 수 있다 */
  const marks: Pick<SavedSeat, "noted" | "passNoted"> = saved
    ? {
        ...(saved.noted ? { noted: true } : {}),
        ...(saved.passNoted ? { passNoted: true } : {}),
      }
    : { noted: true, passNoted: true };
  let released = false;
  /** 자리를 쥔 동안만 남긴다. 놓은 뒤에는 다른 탭이 쓸 수 있어 번호를 올리지 않는다 */
  const write = (put: () => void) => {
    if (hold.lost || !mine) return;
    put();
    if (released) return;
    const number = nextNumber();
    try {
      sessionStorage.setItem(seatNumberKey(room), JSON.stringify(number));
    } catch {
      // 이 탭의 번호를 못 올렸으면 모두가 보는 번호도 그대로 둔다. 새로고침한 제 자리를 잃지 않게 한다.
      return;
    }
    writeNumber(seatName(id), number.no);
  };
  return {
    hold,
    saved,
    inOtherTab,
    save(seat) {
      if (!mine && !hold.lost) {
        clearSeatToken(room);
        store.open();
        mine = true;
      }
      write(() => saveSeatToken(room, { ...seat, id, ...marks }));
    },
    fairStore: {
      load: () => (mine ? store.load() : null),
      save: (value) => write(() => store.save(value)),
      clear: () =>
        write(() => {
          store.clear();
          if (loadSeatToken(room)?.passNoted) marks.passNoted = true;
        }),
    },
    releaseWith(transport) {
      const leave = transport.leave.bind(transport);
      transport.leave = () => {
        leave();
        released = true;
        hold.release();
      };
    },
  };
}
