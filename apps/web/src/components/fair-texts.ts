/** 암호화방에서 연결이 끊긴 사람을 기다리는 알림. 글 하나로 두어야 이름이 바뀔 때 화면 읽기 도구가 이름만 읽지 않는다 */
export const offlineText = (names: readonly string[]) =>
  `${names.join(", ")}님 연결이 끊겼어요. 그 사람 카드는 그 사람만 열 수 있어 돌아오기를 기다려요.`;
