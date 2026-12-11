import type { LucideIcon } from 'lucide-react';

/** 부품 안의 아이콘 모양: 목업과 같은 선 굵기(2.2), 화면 읽기 프로그램에는 숨긴다(이름은 언제나 옆의 글자). */
export function PartIcon({ icon: Icon, size = 24, className }: { icon: LucideIcon; size?: number; className?: string }) {
  return <Icon size={size} strokeWidth={2.2} aria-hidden="true" className={className} />;
}
