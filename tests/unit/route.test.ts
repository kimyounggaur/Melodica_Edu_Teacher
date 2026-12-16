// 주소로 정하는 화면 (N4-2): ?gallery · ?lesson=Lxx · 그 밖
import { describe, expect, test } from 'vitest';
import { routeOf } from '../../src/app/route';

describe('routeOf', () => {
  test('주소에 아무것도 없으면 시작 화면 자리', () => {
    expect(routeOf('')).toEqual({ kind: 'start' });
    expect(routeOf('?')).toEqual({ kind: 'start' });
    expect(routeOf('?foo=bar')).toEqual({ kind: 'start' });
  });

  test('?gallery 는 부품 모음 (값이 있든 없든)', () => {
    expect(routeOf('?gallery')).toEqual({ kind: 'gallery' });
    expect(routeOf('?gallery=1')).toEqual({ kind: 'gallery' });
  });

  test.each(['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09', 'L10', 'L11', 'L12'])('?lesson=%s 는 그 차시', (id) => {
    expect(routeOf(`?lesson=${id}`)).toEqual({ kind: 'lesson', id });
  });

  test('모르는 차시 번호·소문자·빈 값·13차시는 무시하고 시작 화면 자리', () => {
    for (const search of ['?lesson=L13', '?lesson=L00', '?lesson=l05', '?lesson=5', '?lesson=', '?lesson=L05x', '?lesson=%20L05']) {
      expect(routeOf(search), search).toEqual({ kind: 'start' });
    }
  });

  test('둘이 함께 있으면 부품 모음이 앞선다', () => {
    expect(routeOf('?lesson=L05&gallery')).toEqual({ kind: 'gallery' });
    expect(routeOf('?gallery&lesson=L05')).toEqual({ kind: 'gallery' });
  });

  test('다른 값이 곁들여도 차시를 읽는다', () => {
    expect(routeOf('?utm=x&lesson=L07&z=1')).toEqual({ kind: 'lesson', id: 'L07' });
  });
});
