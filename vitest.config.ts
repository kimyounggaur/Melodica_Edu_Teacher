import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/contract/**/*.test.ts'],
    environment: 'node',
    // 계약 테스트가 들어오는 N0-2에서 지운다.
    passWithNoTests: true,
  },
});
