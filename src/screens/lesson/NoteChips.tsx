// 음 칩 줄 (설계서 5.6의 5행 · 5.7 음 익히기): 이 차시의 음을 칩으로 늘어놓는다.
// 칩은 음을 고르기만 한다 — 소리는 내지 않는다(건반을 누르거나 시범 듣기를 눌러야 소리가 난다). 고른 음은 차시별로 저장한다.
import { chooseNote } from '../../state/lessonChoice';
import { Chip } from '../../ui/Chip';
import { bigNameOf, type LessonView } from './lessonView';

export function NoteChips({ view }: { view: LessonView }) {
  const { lesson } = view;
  return (
    <div role="group" aria-label="음 고르기" className="lc-chips" data-testid="note-chips">
      {lesson.notes.map((midi, index) => (
        <Chip
          key={midi}
          label={bigNameOf(midi)}
          selected={index === view.noteIndex}
          data-testid={`note-chip-${midi}`}
          data-must-show
          onClick={() => chooseNote(lesson.id, index)}
        />
      ))}
    </div>
  );
}
