// 지도 메모의 관찰 항목 (설계서 5.11): 학급 단위로 차시마다 다섯 항목을 네 단계로 적는다. 1.x와 같은 이름.
// 저장 키는 "L05:음 위치" 꼴(observationStore). 목차의 "관찰 n/5"와 메모 패널(N7-4)이 같이 쓴다.
export const OBSERVATION_ITEMS = ['음 위치', '손자리', '박과 쉼', '소리 시작', '편안한 자세'] as const;
export type ObservationItem = (typeof OBSERVATION_ITEMS)[number];
