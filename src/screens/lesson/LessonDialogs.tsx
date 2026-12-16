// 수업 화면과 시작 화면이 같이 쓰는 대화상자: 목차(N7-2, 5.9)와 설정(N7-3, 5.10).
import { ContentsDialog } from '../dialogs/ContentsDialog';
import { SettingsDialog } from '../dialogs/SettingsDialog';

export function LessonDialogs() {
  return (
    <>
      <ContentsDialog />
      <SettingsDialog />
    </>
  );
}
