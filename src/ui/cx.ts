/** 클래스 이름 이어 붙이기: 거짓·빈 값은 건너뛴다 */
export const cx = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(' ');
