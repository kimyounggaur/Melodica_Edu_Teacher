// 지금 수업 저장소 (설계서 3.6). 저장하지 않는다 — 새로고침하면 사라지는 값만 둔다.
//  · 재생 상태 그림자(transport): 바꾸는 쪽은 엔진뿐이다. 화면은 엔진의 구독을 여기에 옮겨 적고, 읽는 쪽이 버튼 상태를 계산한다.
//  · 1초에 60번 바뀌는 지금 tick 은 여기에 두지 않는다(engine/playback 의 구독으로 받는다).
//  · 확인 문제 번호·공개 여부·표시한 답은 checkStore 가 이 저장소 옆에 둔다(차시를 열 때 enterLesson 이 처음으로 돌린다).
import { create } from 'zustand';
import { lessonById } from '../content';
import type { LessonId } from '../content/schema';
import { INITIAL_TRANSPORT, type Activity, type TransportSnapshot } from '../engine';
import type { ShiftStep } from '../music/shiftModel';
import { useCheck } from './checkStore';
import { useSession } from './sessionStore';

export type Screen = 'start' | 'lesson' | 'check';
export type DialogId = 'contents' | 'settings' | 'guide';
/** 위 줄 제목 자리의 알림 (4.9). 새 알림은 이전 알림을 바꾼다. 4초 뒤에 지우는 일은 위 줄이 한다 */
export type Notice = { id: number; text: string };

type LessonState = {
  /** 시작 화면이 아니라 수업 화면에 있는가 */
  inLesson: boolean;
  activity: Activity;
  transport: TransportSnapshot;
  memoOpen: boolean;
  dialog: DialogId | null;
  /** 아래 줄 빠르기 펼침이 열려 있음. 펼침이 열려 있으면 키보드 단축키는 쉰다(설계서 6.4) */
  tempoOpen: boolean;
  notice: Notice | null;
  /** 손·마우스·키보드로 눌려 있는 건반(MIDI). 없으면 null. 소리가 나든 안 나든 눌림 표시는 언제나 한다(6.3) */
  pressed: number | null;
  /** 범위 밖의 음을 눌러서 건반이 옮겨 간 곳의 낮은 도. null 이면 옥타브 설정의 범위를 보인다(keyRange.ts) */
  rangeLow: number | null;
  /** 2차시 "손 따로 보기": 건반 카드가 건반 대신 손 그림(손 1~5)을 보여 준다(5.7). 차시를 열면 꺼진다 */
  handAlone: boolean;
  /**
   * 9차시 손자리 이동의 단계(단계별 보기): null 은 처음(손이 출발 손자리), 0~3 은 떼기·들기·이동·준비, 4 는 완료(손이 도착 손자리).
   * 재생이 끝나면 멈추기 직전의 프레임으로 이 값을 다시 정한다(state/shiftHold.ts). 차시를 열면 처음으로 돌아간다
   */
  shiftStep: ShiftStep | null;
  /** 차시를 연다: 마지막 차시로 기록하고, 활동은 '보기'(12차시만 '확인'), 대화상자는 닫고, 눌림·옮겨 간 건반 범위·손 따로 보기·손자리 이동 단계·확인 문제 번호와 공개·표시한 답은 지운다. 재생을 멈추는 일은 화면이 엔진에 명령한다 */
  enterLesson: (id: LessonId) => void;
  goStart: () => void;
  setActivity: (activity: Activity) => void;
  setTransport: (transport: TransportSnapshot) => void;
  setMemoOpen: (open: boolean) => void;
  setTempoOpen: (open: boolean) => void;
  setPressed: (midi: number | null) => void;
  /** 건반 범위를 옮긴다. null 이면 옥타브 설정의 범위로 돌아간다 */
  showRange: (low: number | null) => void;
  setHandAlone: (on: boolean) => void;
  setShiftStep: (step: ShiftStep | null) => void;
  openDialog: (id: DialogId) => void;
  closeDialog: () => void;
  showNotice: (text: string) => void;
  /** id 를 주면 그 알림일 때만 지운다(늦게 온 타이머가 새 알림을 지우지 않게) */
  clearNotice: (id?: number) => void;
};

/** 차시를 열 때의 활동: 보기, 복습(12차시)만 확인 (설계서 6.1) */
export const defaultActivity = (id: LessonId): Activity => (lessonById(id).kind === 'review' ? 'check' : 'look');

/** 지금 화면: 시작 → 수업 ⇄ 확인. 확인 화면은 활동이 '확인'일 때다 */
export const selectScreen = (s: Pick<LessonState, 'inLesson' | 'activity'>): Screen =>
  !s.inLesson ? 'start' : s.activity === 'check' ? 'check' : 'lesson';

let noticeSeq = 0;

export const useLesson = create<LessonState>()((set) => ({
  inLesson: false,
  activity: 'look',
  transport: INITIAL_TRANSPORT,
  memoOpen: false,
  dialog: null,
  tempoOpen: false,
  notice: null,
  pressed: null,
  rangeLow: null,
  handAlone: false,
  shiftStep: null,
  enterLesson: (id) => {
    useSession.getState().setLesson(id);
    useCheck.getState().reset();
    set({ inLesson: true, activity: defaultActivity(id), dialog: null, pressed: null, rangeLow: null, handAlone: false, shiftStep: null });
  },
  goStart: () => set({ inLesson: false, dialog: null }),
  setActivity: (activity) => set({ activity }),
  setTransport: (transport) => set({ transport }),
  setMemoOpen: (memoOpen) => set({ memoOpen }),
  setTempoOpen: (tempoOpen) => set({ tempoOpen }),
  setPressed: (pressed) => set({ pressed }),
  showRange: (rangeLow) => set({ rangeLow }),
  setHandAlone: (handAlone) => set({ handAlone }),
  setShiftStep: (shiftStep) => set({ shiftStep }),
  openDialog: (dialog) => set({ dialog }),
  closeDialog: () => set({ dialog: null }),
  showNotice: (text) => set({ notice: { id: ++noticeSeq, text } }),
  clearNotice: (id) => set((s) => (id === undefined || s.notice?.id === id ? { notice: null } : s)),
}));
