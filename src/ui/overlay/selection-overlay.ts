/**
 * 選択範囲オーバーレイ (一時 / 確定)
 *
 * ユーザーがドラッグ中に表示される一時オーバーレイと、ドラッグ確定後の選択範囲オーバーレイ。
 * どちらも「選択された時間範囲を視覚化する」という同じ責務 (状態違いのみ) のため統合。
 *
 * - updateTempOverlay: ドラッグ中、マウス Y 座標に応じて高さを更新
 * - removeTempOverlay: ドラッグキャンセル時の削除
 * - createSelectionOverlay: ドラッグ確定後、TimeSlot の hour/min から座標を計算して描画
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import type { TimeSlot, GridColumn } from '@/types';
import { CSS_CLASSES, COLORS, Z_INDEX, CONFIG } from '@/config';
import { GridAnalyzer } from '@/core/grid-analyzer';
import { Debug } from '@/utils/debug';

/**
 * 一時的な選択オーバーレイを作成・更新 (ドラッグ中)
 *
 * 座標の妥当性を厳格にチェックし、グリッド境界内に収まるように制限する。
 *
 * @param column - 対象の日付列
 * @param startY - ドラッグ開始の Y 座標 (viewport)
 * @param endY - 現在のマウス Y 座標 (viewport)
 * @param existingOverlay - 既存のオーバーレイ要素 (なければ null)
 * @returns 更新済みオーバーレイ要素
 */
export function updateTempOverlay(
  column: GridColumn,
  startY: number,
  endY: number,
  existingOverlay: HTMLElement | null
): HTMLElement {
  try {
    if (!column || !column.element) {
      throw new Error('Invalid column parameter');
    }

    if (!Number.isFinite(startY) || !Number.isFinite(endY)) {
      throw new Error(`Invalid Y coordinates: startY=${startY}, endY=${endY}`);
    }

    const rect = column.element.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0) {
      throw new Error(`Grid element has zero dimensions: width=${rect.width}, height=${rect.height}`);
    }

    const top = Math.min(startY, endY);
    const bottom = Math.max(startY, endY);
    const height = bottom - top;

    if (height < 0) {
      throw new Error(`Negative height calculated: ${height}px`);
    }

    if (height === 0) {
      Debug.warn('OVERLAY', '⚠️  Overlay height is 0, setting minimum height');
    }

    // グリッド要素の境界内に収まるように制限
    const relativeTop = Math.max(0, top - rect.top);
    const maxHeight = rect.height - relativeTop;
    const clampedHeight = Math.min(height, maxHeight);

    if (clampedHeight !== height) {
      Debug.warn('OVERLAY', `⚠️  Overlay height clamped: ${height}px -> ${clampedHeight}px`);
    }

    let overlay = existingOverlay;

    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = CSS_CLASSES.TEMP_OVERLAY;
      overlay.style.cssText = `
        position: absolute;
        background: ${COLORS.OVERLAY.TEMP_BG};
        border: 2px solid ${COLORS.OVERLAY.BORDER};
        pointer-events: none;
        z-index: ${Z_INDEX.TEMP_OVERLAY};
        border-radius: 4px;
      `;
      column.element.appendChild(overlay);
    }

    overlay.style.left = '0';
    overlay.style.top = `${relativeTop}px`;
    overlay.style.width = '100%';
    overlay.style.height = `${clampedHeight}px`;

    return overlay;
  } catch (error) {
    Debug.error('OVERLAY', '❌ Error updating temp overlay:', error, {
      column: column ? {
        dateKey: column.dateKey,
        elementHeight: column.element?.offsetHeight,
        elementTag: column.element?.tagName
      } : null,
      startY,
      endY
    });

    if (existingOverlay) {
      return existingOverlay;
    }

    // フォールバック: 非表示の dummy 要素
    const fallbackOverlay = document.createElement('div');
    fallbackOverlay.style.display = 'none';
    return fallbackOverlay;
  }
}

/**
 * 一時的なオーバーレイを削除
 */
export function removeTempOverlay(overlay: HTMLElement | null): void {
  if (overlay) {
    overlay.remove();
  }
}

/**
 * 確定した選択範囲のオーバーレイを作成 (ドラッグ確定後)
 *
 * hourHeight の妥当性とグリッド要素の高さを検証してから描画する。
 *
 * @param slot - 描画する時間スロット
 * @param column - 対象の日付列
 * @param gridAnalyzer - グリッド解析インスタンス (hourHeight 取得用)
 * @returns 作成されたオーバーレイ要素
 */
export function createSelectionOverlay(
  slot: TimeSlot,
  column: GridColumn,
  gridAnalyzer: GridAnalyzer
): HTMLElement {
  try {
    if (!slot || !column || !column.element || !gridAnalyzer) {
      throw new Error('Invalid parameters for createSelectionOverlay');
    }

    const startMinutes = slot.startHour * 60 + slot.startMin;
    const endMinutes = slot.endHour * 60 + slot.endMin;

    if (startMinutes < 0 || endMinutes < 0 || startMinutes >= endMinutes) {
      throw new Error(`Invalid time slot range: ${startMinutes} to ${endMinutes} minutes`);
    }

    const hourHeight = gridAnalyzer.getHourHeight();

    if (hourHeight <= 0 || !Number.isFinite(hourHeight)) {
      throw new Error(`Invalid hour height: ${hourHeight}px`);
    }

    if (hourHeight < CONFIG.MIN_HOUR_HEIGHT_PX || hourHeight > CONFIG.MAX_HOUR_HEIGHT_PX) {
      Debug.warn('OVERLAY', `⚠️  Hour height ${hourHeight}px is outside expected range (${CONFIG.MIN_HOUR_HEIGHT_PX}-${CONFIG.MAX_HOUR_HEIGHT_PX}px)`);
    }

    const gridHeight = column.element.offsetHeight;
    const expectedMinHeight = CONFIG.HOURS_IN_DAY * CONFIG.MIN_HOUR_HEIGHT_PX;

    if (gridHeight < expectedMinHeight) {
      Debug.warn('OVERLAY', `⚠️  Grid element height ${gridHeight}px seems too small (expected >= ${expectedMinHeight}px)`);
      Debug.warn('OVERLAY', '    This may indicate that the wrong element was selected as the time grid');
    }

    const top = (startMinutes / 60) * hourHeight;
    const height = ((endMinutes - startMinutes) / 60) * hourHeight;

    if (!Number.isFinite(top) || !Number.isFinite(height)) {
      throw new Error(`Invalid overlay dimensions: top=${top}, height=${height}`);
    }

    if (height < 0) {
      throw new Error(`Negative overlay height: ${height}px`);
    }

    if (top < 0 || top + height > gridHeight) {
      Debug.warn('OVERLAY', `⚠️  Overlay extends beyond grid bounds: top=${top}, height=${height}, gridHeight=${gridHeight}`);
    }

    Debug.log('OVERLAY', '📍 Creating selection overlay:', {
      time: `${slot.startHour}:${String(slot.startMin).padStart(2, '0')} - ${slot.endHour}:${String(slot.endMin).padStart(2, '0')}`,
      hourHeight: `${hourHeight}px`,
      gridHeight: `${gridHeight}px`,
      overlay: { top: `${top}px`, height: `${height}px` }
    });

    const overlay = document.createElement('div');
    overlay.className = CSS_CLASSES.SELECTION_OVERLAY;
    overlay.style.cssText = `
      position: absolute;
      left: 0;
      top: ${top}px;
      width: 100%;
      height: ${height}px;
      background: ${COLORS.OVERLAY.SELECTION_BG};
      border: 2px solid ${COLORS.OVERLAY.BORDER};
      pointer-events: none;
      z-index: ${Z_INDEX.SELECTION_OVERLAY};
      border-radius: 4px;
      box-sizing: border-box;
    `;

    column.element.appendChild(overlay);
    return overlay;
  } catch (error) {
    Debug.error('OVERLAY', '❌ Error creating selection overlay:', error, {
      slot,
      column: column ? {
        dateKey: column.dateKey,
        elementHeight: column.element?.offsetHeight,
        elementTag: column.element?.tagName
      } : null
    });

    const fallbackOverlay = document.createElement('div');
    fallbackOverlay.style.display = 'none';
    return fallbackOverlay;
  }
}
