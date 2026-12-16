// 목차·설정 대화상자 (설계서 5.9·5.10). 목차는 N7-2에서 채웠고, 설정은 아직 자리만 있다(N7-3에서 채우며 settings-dialog 를 붙인다).
import { Dialog } from '../../ui/Dialog';
import { ContentsDialog } from '../dialogs/ContentsDialog';
import { useLesson } from '../../state/lessonStore';

const COMING = '이 화면의 내용은 다음 단계에서 채워요. 닫기를 누르면 수업으로 돌아가요.';

export function LessonDialogs() {
  const dialog = useLesson((s) => s.dialog);
  const close = () => useLesson.getState().closeDialog();
  return (
    <>
      <ContentsDialog />
      <Dialog open={dialog === 'settings'} onOpenChange={(open) => !open && close()} title="설정">
        <p>{COMING}</p>
      </Dialog>
    </>
  );
}
