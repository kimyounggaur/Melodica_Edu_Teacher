// 수업 내용 형식 (설계서 7.1)
// 1.x 의 음·박·운지 데이터(Piece, NoteEvent, PositionCue)는 music/domain.ts 의 타입을 그대로 쓴다.
// 바뀌는 것은 차시·확인 문항의 겉모양뿐이다.
import type { Piece, Position } from '../music/domain';

export type Midi = number;
export type UnitId = 'U1' | 'U2' | 'U3' | 'U4' | 'U5' | 'U6';
export type LessonId =
  | 'L01' | 'L02' | 'L03' | 'L04' | 'L05' | 'L06'
  | 'L07' | 'L08' | 'L09' | 'L10' | 'L11' | 'L12';
export type QuestionId =
  | 'Q01' | 'Q02' | 'Q03' | 'Q04' | 'Q05' | 'Q06' | 'Q07' | 'Q08'
  | 'NQ01' | 'NQ02' | 'NQ03' | 'NQ04';
export type LessonKind = 'explore' | 'breath' | 'pairs' | 'shift' | 'piece' | 'review';
export type Control = 'octave' | 'position' | 'handAlone' | 'range' | 'pair' | 'steps';

export interface Unit {
  id: UnitId;
  title: string;
  description: string;
  lessons: LessonId[];
}

export interface PracticeItem {
  /** pieces 의 키 (1.x 와 같은 이름) */
  pieceId: string;
  /** 악보 카드 머리말의 짧은 이름 (예: '리듬 A') */
  label: string;
  /** 이 연습에서만 쓰는 수행 지시 (없으면 차시 지시) */
  instruction?: string;
}

export type CheckRef =
  | { kind: 'question'; id: QuestionId }
  /** 가리고 묻기: 이 음들의 계이름(names) 또는 손 번호(fingers)를 가리고 묻는다 */
  | { kind: 'conceal'; target: 'names' | 'fingers'; notes: Midi[] }
  /** 박 세기 (3차시): 이 연습들을 들려주고 몇 박인지 묻는다 */
  | { kind: 'count'; pieceIds: string[] };

export interface Lesson {
  id: LessonId;
  unitId: UnitId;
  number: number;
  title: string;
  shortTitle: string;
  objective: string;
  kind: LessonKind;
  position: Position;
  notes: Midi[];
  /** 학생용 수행 지시 (좁은 배치 2줄 안) */
  instruction: string;
  /** 지도 메모의 '쉽게 시작하기'·'한 걸음 더' */
  teacher: { easy: string; extension: string };
  /** 음 익히기는 비움(고른 음 2박 + 쉼 2박을 만들어 씀) */
  practice: PracticeItem[];
  controls: Control[];
  /** hand3d: 건반 칸을 3D 손·건반으로 그린다(6차시). 없거나 false 면 2D 건반 */
  display: { hand: boolean; groups: boolean; nameBand: 'auto'; hand3d?: boolean };
  checks: CheckRef[];
  sourcePages: number[];
}

export interface Question {
  id: QuestionId;
  prompt: string;
  answer: string;
  explanation: string;
  type: 'keyboard' | 'finger' | 'staff' | 'text' | 'oral';
  /** 선택형 */
  choices?: string[];
  correct?: number;
  /** Q01 */
  keyboard?: { low: Midi; high: Midi; answers: Midi[] };
  /** Q05 */
  staff?: { notes: Midi[] };
  finger?: { position: Position; target?: Midi; digit: 1 | 2 | 3 | 4 | 5 };
  visual?: { kind: 'board' | 'staff'; pieceId: string; hideNames: boolean };
}

export interface Content {
  version: '2.0.0';
  units: Unit[];
  lessons: Lesson[];
  pieces: Record<string, Piece>;
  questions: Question[];
}
