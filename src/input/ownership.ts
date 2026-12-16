// 같은 음 두 입력의 소유권 (설계서 6.5, 원 설계서 18.6-5). 1.x App.tsx 의 held·owner 규칙을 옮겼다.
//
// 마지막에 누른 입력이 그 음을 가진다.
// - 앞 입력을 놓아도 새 입력의 음이 끊기지 않고, 눌림 표시도 그대로다.
// - 새 입력을 놓아도 옛 입력의 음이 되살아나지 않는다(옛 입력이 아직 눌려 있어도 눌림 표시는 비운다).
//
// 소리를 실제로 끊는 쪽(엔진의 audition/release)도 같은 source 로 같은 규칙을 지킨다(계약 테스트).
// 여기는 눌림 표시와 "이 놓음이 무엇을 비우는가"만 맡는다.

export type ReleaseResult = {
  /** 이 입력이 정말 눌려 있었는가. false 면 아무 일도 없었던 것(pointerup 뒤에 오는 pointerleave 등). */
  held: boolean;
  /** 이 입력이 음의 주인이었는가. true 면 눌림 표시를 지운다. */
  clearsPressed: boolean;
};

export class KeyOwnership {
  readonly #held = new Map<string, number>();
  #owner: string | null = null;

  /** 입력 하나(source)가 음을 누른다. 같은 입력이 다시 누르면 음을 바꾼다. */
  press(source: string, midi: number): void {
    this.#held.set(source, midi);
    this.#owner = source;
  }

  /** 입력 하나가 놓인다. 주인이 아니면 눌림 표시를 건드리지 않는다. */
  release(source: string): ReleaseResult {
    const held = this.#held.delete(source);
    const clearsPressed = held && this.#owner === source;
    if (this.#owner === source) this.#owner = null;
    return { held, clearsPressed };
  }

  /** 지금 눌림으로 보일 음. 주인이 없으면 null. */
  get pressed(): number | null {
    return this.#owner === null ? null : (this.#held.get(this.#owner) ?? null);
  }

  /** 지금 눌려 있는 입력 이름들(눌린 순서). */
  get sources(): string[] {
    return [...this.#held.keys()];
  }

  /** 정지·화면 전환: 모두 뗀 것으로 한다. */
  clear(): void {
    this.#held.clear();
    this.#owner = null;
  }
}
