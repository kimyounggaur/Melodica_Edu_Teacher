// 목차·설정 대화상자 자리 (설계서 5.9·5.10). 열고 닫는 틀만 있다 — 내용은 N7-2(목차)·N7-3(설정)에서 채우고, 그때 contents-dialog·settings-dialog 를 붙인다.
import { Dialog } from '../../ui/Dialog';
import { useLesson } from '../../state/lessonStore';

const COMING = '이 화면의 내용은 다음 단계에서 채워요. 닫기를 누르면 수업으로 돌아가요.';

export function LessonDialogs() {
  const dialog = useLesson((s) => s.dialog);
  const close = () => useLesson.getState().closeDialog();
  return (
    <>
      <Dialog open={dialog === 'contents'} onOpenChange={(open) => !open && close()} title="목차">
        <p>{COMING}</p>
      </Dialog>
      <Dialog open={dialog === 'settings'} onOpenChange={(open) => !open && close()} title="설정">
        <p>{COMING}</p>
      </Dialog>
    </>
  );
}
