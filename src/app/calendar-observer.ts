/**
 * カレンダー日付変更の監視
 *
 * Google Calendar の DOM 変更を MutationObserver で監視し、表示日付が変わったら
 * 「現在表示されている dateKeys」を比較して変化を検出する。
 *
 * 変化検出時の処理 (例: スロットの再フィルタ / オーバーレイ位置更新) は呼び出し側 (TimeSlotSelectorApp)
 * が onDateChanged コールバックで実装する。
 *
 * デバウンス済みで連続変更を 1 回にまとめる。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import { CONFIG } from '@/config';
import { GridAnalyzer } from '@/core/grid-analyzer';
import { SlotManager } from '@/core/slot-manager';
import { Debug } from '@/utils/debug';

/**
 * setupCalendarObserver の依存
 */
export interface CalendarObserverDeps {
  /** カレンダーコンテナ ([role="main"] 要素) */
  calendarContainer: Element;
  /** グリッド解析 (再解析と visibleDateKeys 取得用) */
  gridAnalyzer: GridAnalyzer;
  /** スロット管理 (表示範囲外スロットのフィルタリング用) */
  slotManager: SlotManager;
  /** 日付変更時の後処理コールバック (オーバーレイ位置更新など) */
  onDateChanged: () => void;
}

/**
 * カレンダーの日付変更を監視する MutationObserver を作成・開始
 *
 * @param deps - 監視に必要な依存
 * @returns 開始済みの MutationObserver (cleanup で disconnect する)
 */
export function setupCalendarObserver(deps: CalendarObserverDeps): MutationObserver {
  const { calendarContainer, gridAnalyzer, slotManager, onDateChanged } = deps;

  let updateTimeout: number | null = null;
  let previousDateKeys: Set<string> = new Set(gridAnalyzer.getVisibleDateKeys());

  const observer = new MutationObserver(() => {
    // 連続した変更をまとめて処理 (debounce)
    if (updateTimeout !== null) {
      clearTimeout(updateTimeout);
    }

    updateTimeout = window.setTimeout(() => {
      const analyzed = gridAnalyzer.analyze();
      if (!analyzed) {
        updateTimeout = null;
        return;
      }

      const visibleDateKeys = gridAnalyzer.getVisibleDateKeys();

      const dateKeysChanged =
        previousDateKeys.size !== visibleDateKeys.size ||
        ![...previousDateKeys].every(key => visibleDateKeys.has(key));

      if (dateKeysChanged) {
        Debug.log('APP', 'Calendar date changed, updating selections');

        slotManager.filterByVisibleDates(visibleDateKeys);
        onDateChanged();

        previousDateKeys = new Set(visibleDateKeys);
      }

      updateTimeout = null;
    }, CONFIG.CALENDAR_CHANGE_DEBOUNCE_MS);
  });

  // カレンダーコンテナの childList のみ監視 (attributes 監視は除外、ノイズ削減)
  observer.observe(calendarContainer, {
    childList: true,
    subtree: true,
  });

  Debug.log('APP', 'Calendar observer started');

  return observer;
}
