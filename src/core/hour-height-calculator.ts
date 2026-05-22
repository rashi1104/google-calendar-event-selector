/**
 * グリッドの 1 時間あたり高さ (px/h) の計算
 *
 * Google Calendar のグリッドは表示倍率によって 1 時間の高さが変わります。
 * 本モジュールは GridAnalyzer から分離した高さ計算ロジック (DOM Read-only)。
 *
 * 計算方法 (フォールバック付き):
 * 1. 時間マーカー要素から測定 (最も正確、ただし最新 UI では機能しない場合あり)
 * 2. グリッド全体の高さから計算 (totalHeight / 24)
 * 3. デフォルト値 (CONFIG.GCAL_HOUR_HEIGHT_PX = 48)
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import { CONFIG } from '@/config';
import { Debug } from '@/utils/debug';

/**
 * 1 時間あたりのピクセル高さを計算
 *
 * @param gridElement - 時間グリッド要素
 * @returns 1 時間あたりのピクセル高さ
 */
export function calculateHourHeight(gridElement: HTMLElement): number {
  Debug.log('GRID', '📏 Calculating hour height...');

  // 方法 1: 時間マーカー要素から測定
  const hourHeight = measureHourHeightFromTimeMarkers(gridElement);
  if (hourHeight > 0) {
    Debug.log('GRID', `✅ Hour height from time markers: ${hourHeight}px`);
    return hourHeight;
  }

  // 方法 2: グリッド全体の高さから計算
  const totalHeight = gridElement.offsetHeight;
  Debug.log('GRID', `📊 Grid total height: ${totalHeight}px`);

  // 高さが妥当な範囲内かチェック (24 時間 × 30 〜 100px/時 = 720 〜 2400px)
  const MIN_TOTAL_HEIGHT = CONFIG.HOURS_IN_DAY * CONFIG.MIN_HOUR_HEIGHT_PX;
  const MAX_TOTAL_HEIGHT = CONFIG.HOURS_IN_DAY * CONFIG.MAX_HOUR_HEIGHT_PX;

  if (totalHeight >= MIN_TOTAL_HEIGHT && totalHeight <= MAX_TOTAL_HEIGHT) {
    const calculatedHeight = totalHeight / CONFIG.HOURS_IN_DAY;
    Debug.log('GRID', `✅ Hour height from grid height: ${calculatedHeight}px (${totalHeight}px / 24)`);
    return calculatedHeight;
  }

  // 方法 3: デフォルト値を使用 (最後の手段)
  Debug.warn('GRID', `⚠️  Grid height ${totalHeight}px is outside expected range, using default: ${CONFIG.GCAL_HOUR_HEIGHT_PX}px`);
  return CONFIG.GCAL_HOUR_HEIGHT_PX;
}

/**
 * 時間マーカー要素から 1 時間の高さを測定
 *
 * Google Calendar の時間マーカー (aria-label に「時」または ":00" を含む) の
 * 連続する 2 つの間の距離から測定します。
 * 中央値を取ることで外れ値の影響を抑制します。
 *
 * 【注意】最新の Google Calendar UI ではこの SELECTOR が機能しない場合があります。
 * その場合は呼び出し元 (calculateHourHeight) のフォールバックに頼ります。
 *
 * @param gridElement - 時間グリッド要素
 * @returns 測定された 1 時間の高さ、測定失敗時は 0
 */
export function measureHourHeightFromTimeMarkers(gridElement: HTMLElement): number {
  try {
    const container = gridElement.parentElement?.parentElement;
    if (!container) {
      return 0;
    }

    const timeElements = Array.from(container.querySelectorAll('[aria-label*="時"], [aria-label*=":00"]'))
      .filter((el): el is HTMLElement => el instanceof HTMLElement);

    if (timeElements.length < 2) {
      Debug.log('GRID', '⚠️  Not enough time marker elements found');
      return 0;
    }

    const measurements: number[] = [];
    for (let i = 0; i < Math.min(timeElements.length - 1, 5); i++) {
      const current = timeElements[i].getBoundingClientRect();
      const next = timeElements[i + 1].getBoundingClientRect();
      const distance = next.top - current.top;

      if (distance >= CONFIG.MIN_HOUR_HEIGHT_PX && distance <= CONFIG.MAX_HOUR_HEIGHT_PX) {
        measurements.push(distance);
      }
    }

    if (measurements.length === 0) {
      return 0;
    }

    measurements.sort((a, b) => a - b);
    const median = measurements[Math.floor(measurements.length / 2)];

    Debug.log('GRID', `📏 Time marker measurements: [${measurements.join(', ')}]px, median: ${median}px`);

    return median;
  } catch (error) {
    Debug.warn('GRID', '⚠️  Failed to measure hour height from time markers:', error);
    return 0;
  }
}
