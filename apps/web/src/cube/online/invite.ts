import {
  createHostIdentity,
  type HostIdentity,
  restoreHostIdentity,
} from "@/net/identity";
import { inviteUrl } from "@/net/session";
import { HOST_PROOF_VERSION } from "./host-proof";
import type { CubeRoom, CubeRoomInit } from "./room";

/**
 * 방장 방 열쇠(ECDSA P-256, `net/identity.ts`). 방을 열 때 만들어 개인 열쇠를 이 탭(sessionStorage)에 남기고, 새로 고치면
 * 같은 열쇠로 되살린다. 지문은 초대 링크(`f`)에 실려, 손님이 이 열쇠로 서명한 증명으로 방장을 확인한다(docs/47 9-11).
 * 열쇠를 만들지 못하면 없이 연다(링크의 방장 연결로만 들어온다)
 */
const HOST_KEY_PREFIX = "cube.online.key.";

export async function roomKey(
  room: string,
): Promise<Pick<CubeRoomInit, "hostKey" | "hostKeyKept">> {
  try {
    const saved = sessionStorage.getItem(HOST_KEY_PREFIX + room);
    if (saved)
      return {
        hostKey: await restoreHostIdentity(JSON.parse(saved)),
        hostKeyKept: true,
      };
  } catch {
    // 남긴 열쇠를 못 읽으면 새로 만든다
  }
  let hostKey: HostIdentity;
  try {
    hostKey = await createHostIdentity();
  } catch {
    return {};
  }
  try {
    sessionStorage.setItem(
      HOST_KEY_PREFIX + room,
      JSON.stringify(await hostKey.exportPrivate()),
    );
    return { hostKey, hostKeyKept: true };
  } catch {
    // 남기지 못하면 새로 고친 뒤에는 열쇠가 달라져, 새로 들어오는 사람은 새 링크가 있어야 한다
    return { hostKey };
  }
}

/**
 * 초대 링크: 방 코드 + 방장 연결 아이디(`k`) + 방 열쇠 지문(`f`) + 연결마다 증명한다는 표시(`p`). 방 열쇠를 남기지 못한
 * 방장은 새로 고치면 같은 열쇠로 증명할 수 없어 `p`를 싣지 않는다
 */
export function cubeInviteUrl(
  code: string,
  room: Pick<CubeRoom, "device" | "hostKeyFingerprint" | "hostKeyKept">,
): string {
  const url = new URL(inviteUrl(code, room.device));
  if (room.hostKeyFingerprint) {
    url.searchParams.set("f", room.hostKeyFingerprint);
    if (room.hostKeyKept) url.searchParams.set("p", String(HOST_PROOF_VERSION));
  }
  return url.toString();
}

/** 초대 링크에 실린 방장. 예전 링크에는 없는 칸이 있다 */
export function invitedHost(
  search: string,
): Pick<CubeRoomInit, "hostId" | "hostFingerprint" | "hostProves"> {
  const params = new URLSearchParams(search);
  const hostId = params.get("k");
  const hostFingerprint = params.get("f");
  return {
    ...(hostId ? { hostId } : {}),
    ...(hostFingerprint ? { hostFingerprint } : {}),
    ...(params.get("p") === String(HOST_PROOF_VERSION)
      ? { hostProves: true }
      : {}),
  };
}
