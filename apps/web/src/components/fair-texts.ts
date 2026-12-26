/** 끝내기 투표에서 끝내기를 고르는 단추. 방장이 고르면 과반을 기다리지 않고 끝난다 */
export const endVoteLabel = (host: boolean) =>
  host ? "바로 끝내기" : "그만하기";

/** 방장과 연결이 끊겨 다시 잇는 중 */
export const HOST_AWAY_TEXT = "방장과 연결이 끊겼어요. 다시 연결하는 중…";

/** 연결이 끊긴 사람 */
export const awayText = (names: readonly string[]) =>
  `${names.join(", ")}님 연결이 끊겼어요.`;

/** 암호화방에서 연결이 끊긴 사람을 기다리는 알림. 글 하나로 두어야 이름이 바뀔 때 화면 읽기 도구가 이름만 읽지 않는다 */
export const offlineText = (names: readonly string[]) =>
  `${awayText(names)} 그 사람 카드는 그 사람만 열 수 있어 돌아오기를 기다려요.`;
