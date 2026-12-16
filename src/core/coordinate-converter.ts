/**
 * 座標 → 時刻 / 日付列の変換 (純粋関数群)
 *
 * GridAnalyzer から分離した座標変換ロジック。
 * grid キャッシュ情報を引数で受けることで純粋関数化し、unit test 可能にしています。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import type { GridColumn, TimeCoordinate } from '@/types';
import { snapToGrid, clampHour, clampMinute } from '@/utils/time';
import { Debug } from '@/utils/debug';

/**
 * Y 座標から時刻を計算 (15 分単位にスナップ)
 *
 * @param y - ビューポート内の Y 座標 (clientY)
 * @param columnElement - 対象の日付列要素
 * @param hourHeight - 1 時間あたりのピクセル高さ
 * @returns 時刻オブジェクト (hour, minute)
 *
 * Note: getBoundingClientRect() と clientY は両方ともビューポート相対座標なので
 * scrollY の調整は不要。
 */
export function getTimeFromY(
  y: number,
  columnElement: HTMLElement,
  hourHeight: number
): TimeCoordinate {
  if (!Number.isFinite(y)) {
    Debug.error('GRID', 'Invalid Y coordinate', { y });
    return { hour: 0, minute: 0 };
  }

  if (!columnElement) {
    Debug.error('GRID', 'Column element is null or undefined');
    return { hour: 0, minute: 0 };
  }

  try {
    const rect = columnElement.getBoundingClientRect();
    const relativeY = y - rect.top;

    if (hourHeight <= 0) {
      Debug.error('GRID', 'Invalid hour height', { hourHeight });
      return { hour: 0, minute: 0 };
    }

    const totalMinutes = (relativeY / hourHeight) * 60;

    if (!Number.isFinite(totalMinutes)) {
      Debug.error('GRID', 'Calculated totalMinutes is not finite', { relativeY, hourHeight });
      return { hour: 0, minute: 0 };
    }

    const snappedMinutes = snapToGrid(totalMinutes);
    const hour = Math.floor(snappedMinutes / 60);
    const minute = snappedMinutes % 60;

    return {
      hour: clampHour(hour),
      minute: clampMinute(minute),
    };
  } catch (error) {
    Debug.error('GRID', 'Error calculating time from Y coordinate:', error);
    return { hour: 0, minute: 0 };
  }
}

/**
 * X 座標から該当する日付列を取得
 *
 * 列数が 10 以下なら線形探索 (通常の週表示は 7 列、線形の方が速い)。
 * それ以上ならバイナリサーチ (将来の月表示拡張対応)。
 *
 * @param x - ページ内の X 座標
 * @param columns - 全日付列の配列 (left プロパティでソート済み)
 * @returns 日付列、見つからない場合 null
 */
export function getColumnFromX(x: number, columns: GridColumn[]): GridColumn | null {
  if (!Number.isFinite(x)) {
    Debug.error('GRID', 'Invalid X coordinate', { x });
    return null;
  }

  try {
    if (columns.length <= 10) {
      for (const column of columns) {
        if (x >= column.left && x <= column.right) {
          return column;
        }
      }
      return null;
    }

    let left = 0;
    let right = columns.length - 1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const column = columns[mid];

      if (x >= column.left && x <= column.right) {
        return column;
      } else if (x < column.left) {
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }

    return null;
  } catch (error) {
    Debug.error('GRID', 'Error finding column from X coordinate:', error);
    return null;
  }
}
