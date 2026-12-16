/**
 * カレンダーグリッド解析
 *
 * Google Calendar のグリッド構造を解析し、日付列・グリッド高さをキャッシュします。
 *
 * 【Phase B での責務分離】
 * - date-key-parser.ts: data-datekey 値の日付解析 (純粋関数)
 * - hour-height-calculator.ts: 1 時間あたり高さの計算 (純粋関数)
 * - coordinate-converter.ts: 座標 → 時刻 / 日付列の変換 (純粋関数)
 * 本クラスは analyze() でグリッドキャッシュを構築し、getter API で公開する役割のみ。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import type { GridCache, GridColumn, TimeCoordinate } from '@/types';
import { CONFIG } from '@/config';
import { Debug } from '@/utils/debug';
import { parseDateKey } from './date-key-parser';
import { calculateHourHeight } from './hour-height-calculator';
import { getTimeFromY, getColumnFromX } from './coordinate-converter';

export class GridAnalyzer {
  private gridCache: GridCache = {
    hourHeight: CONFIG.GCAL_HOUR_HEIGHT_PX,
    startHour: CONFIG.GCAL_START_HOUR,
    gridTop: 0,
    columns: [],
  };

  /**
   * カレンダーグリッドを解析してキャッシュに保存
   *
   * 処理フロー:
   * 1. data-datekey を持つ全要素を取得
   * 2. 時間グリッド本体 (高さ > 1000px) のみフィルタ
   * 3. 各列の dateKey から日付を解析 (date-key-parser.ts)
   * 4. 1 時間あたり高さを計算 (hour-height-calculator.ts)
   * 5. グリッドキャッシュを構築
   *
   * @returns 解析に成功した場合 true
   */
  analyze(): boolean {
    try {
      Debug.log('GRID', '🔍 ========== ANALYZING CALENDAR GRID ==========');

      const allDateKeyElements = document.querySelectorAll<HTMLElement>('[data-datekey]');
      Debug.log('GRID', `📋 Found ${allDateKeyElements.length} elements with [data-datekey]`);

      if (allDateKeyElements.length === 0) {
        Debug.error('GRID', '❌ No elements with [data-datekey] found');
        return false;
      }

      // 時間グリッド本体のみフィルタ (週表示の時間グリッドは通常 1000px 以上の高さ)
      const timeGrids = Array.from(allDateKeyElements).filter(el => {
        const height = el.offsetHeight;
        const hasValidDimensions = height > CONFIG.MIN_GRID_HEIGHT_PX && el.offsetWidth > 0;

        if (height > 0) {
          Debug.log('GRID', `  📊 Element height: ${height}px, width: ${el.offsetWidth}px, dateKey: ${el.getAttribute('data-datekey')} ${hasValidDimensions ? '✅' : '❌'}`);
        }

        return hasValidDimensions;
      });

      Debug.log('GRID', `✅ Filtered to ${timeGrids.length} valid time grid elements (height > ${CONFIG.MIN_GRID_HEIGHT_PX}px)`);

      if (timeGrids.length === 0) {
        Debug.error('GRID', '❌ No valid time grid elements found. Are you in week view?');
        return false;
      }

      const firstGrid = timeGrids[0];
      Debug.log('GRID', '📝 First grid details:', {
        tagName: firstGrid.tagName,
        className: firstGrid.className,
        offsetHeight: firstGrid.offsetHeight,
        offsetWidth: firstGrid.offsetWidth,
        dateKey: firstGrid.getAttribute('data-datekey'),
        ariaLabel: firstGrid.getAttribute('aria-label')
      });

      this.gridCache.columns = [];

      timeGrids.forEach((grid, index) => {
        const dateKey = grid.getAttribute('data-datekey');
        if (!dateKey) {
          Debug.warn('GRID', `⚠️  Grid ${index} missing data-datekey attribute`);
          return;
        }

        const rect = grid.getBoundingClientRect();

        if (rect.width === 0 || rect.height === 0) {
          return;
        }

        const date = parseDateKey(dateKey, grid);

        if (!date || isNaN(date.getTime())) {
          Debug.warn('GRID', `⚠️  Invalid date for dateKey: ${dateKey}`);
          return;
        }

        this.gridCache.columns.push({
          element: grid,
          date: date,
          dateKey: dateKey,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          top: rect.top,
        });
      });

      if (this.gridCache.columns.length === 0) {
        Debug.error('GRID', '❌ No valid columns created');
        return false;
      }

      this.gridCache.columns.sort((a, b) => a.left - b.left);
      Debug.log('GRID', `📊 Created ${this.gridCache.columns.length} grid columns`);

      this.gridCache.hourHeight = calculateHourHeight(this.gridCache.columns[0].element);

      if (this.gridCache.hourHeight <= 0) {
        Debug.error('GRID', '❌ Failed to calculate valid hour height');
        return false;
      }

      this.gridCache.gridTop = this.gridCache.columns[0].top + window.scrollY;

      Debug.log('GRID', '✅ Grid analysis complete:', {
        columns: this.gridCache.columns.length,
        hourHeight: this.gridCache.hourHeight,
        gridTop: this.gridCache.gridTop
      });
      Debug.log('GRID', '🔍 ==========================================');

      return true;
    } catch (error) {
      Debug.error('GRID', '❌ Failed to analyze calendar grid:', error);
      return false;
    }
  }

  /**
   * Y 座標から時刻を計算 (15 分単位にスナップ)
   *
   * 内部で純粋関数 coordinate-converter.getTimeFromY に委譲。
   *
   * @param y - ビューポート内の Y 座標 (clientY)
   * @param columnElement - 対象の日付列要素
   * @returns 時刻オブジェクト
   */
  getTimeFromY(y: number, columnElement: HTMLElement): TimeCoordinate {
    return getTimeFromY(y, columnElement, this.gridCache.hourHeight);
  }

  /**
   * X 座標から該当する日付列を取得
   *
   * 内部で純粋関数 coordinate-converter.getColumnFromX に委譲。
   *
   * @param x - ページ内の X 座標
   * @returns 日付列、見つからない場合 null
   */
  getColumnFromX(x: number): GridColumn | null {
    return getColumnFromX(x, this.gridCache.columns);
  }

  /**
   * 1 時間あたりのピクセル高さを取得
   *
   * @returns 1 時間あたりのピクセル高さ
   */
  getHourHeight(): number {
    return this.gridCache.hourHeight;
  }

  /**
   * カレンダーグリッドの全日付列を取得
   *
   * @returns 日付列の配列
   */
  getColumns(): GridColumn[] {
    return this.gridCache.columns;
  }

  /**
   * 現在表示されているカレンダーの日付範囲を取得
   *
   * @returns {minDate: Date, maxDate: Date} 最小日付と最大日付、列がない場合 null
   */
  getDateRange(): { minDate: Date; maxDate: Date } | null {
    const columns = this.gridCache.columns;
    if (columns.length === 0) {
      return null;
    }

    return {
      minDate: columns[0].date,
      maxDate: columns[columns.length - 1].date,
    };
  }

  /**
   * 現在表示されている日付の datekey セットを取得
   *
   * @returns 現在表示されている日付の datekey の Set
   */
  getVisibleDateKeys(): Set<string> {
    return new Set(this.gridCache.columns.map(col => col.dateKey));
  }
}
