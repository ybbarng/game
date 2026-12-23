/**
 * 게임을 중간에 끝냈을 때(「그만하기」, 온라인 방 끝내기, 끝내기 투표) 모든 게임이 쓰는 글.
 * 이긴 사람이 없으니 승패나 이긴 소리와 함께 쓰지 않는다
 */
const QUIT = {
  title: "게임을 중간에 끝냈어요",
};

/** 결과 상자 제목 */
export const QUIT_TITLE = QUIT.title;

/** 상태 줄에 쓰는 문장 */
export const QUIT_STATUS = `${QUIT_TITLE}.`;
