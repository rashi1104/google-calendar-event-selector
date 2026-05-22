/**
 * Vitest 設定
 *
 * 純粋関数のみを対象とする最小構成。DOM 依存テスト (createSelectionOverlay 等) は
 * 現スコープ外 (Phase C で jsdom 採用判断)。
 */

import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
    silent: true, // Debug.log のノイズを抑制
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
