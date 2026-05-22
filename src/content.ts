/**
 * Google Calendar Time Slot Selector Extension
 * エントリーポイント (bootstrap)
 *
 * ## Approach A: シンプルなオーバーレイ戦略
 * Google Calendar のイベントシステムと拡張機能のイベントシステムを物理的に分離し
 * イベント競合を回避する戦略。詳細は app/time-slot-selector-app.ts を参照。
 *
 * @author rasshii
 * @version 2.0.0
 * @license MIT
 */

import { TimeSlotSelectorApp } from './app/time-slot-selector-app';

let app: TimeSlotSelectorApp | null = null;

/**
 * アプリケーション起動 (再実行されたら既存インスタンスを cleanup)
 */
function startApp(): void {
  if (app) {
    app.cleanup();
  }

  app = new TimeSlotSelectorApp();
  app.init();
}

// ページ読み込み完了後に起動
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}

// ページ遷移時のクリーンアップ
window.addEventListener('beforeunload', () => {
  if (app) {
    app.cleanup();
  }
});
