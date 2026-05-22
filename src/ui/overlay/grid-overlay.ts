/**
 * グリッドオーバーレイ (Approach A)
 *
 * 選択モード ON 時にカレンダーグリッド全体を覆う透明オーバーレイ。
 * Google Calendar 自身のイベントハンドラと拡張機能側の競合を物理的に分離するための実装。
 *
 * - createGridOverlay: position: fixed のオーバーレイを document.body に追加
 * - showGridOverlay: 選択モード ON → opacity 1 + pointer-events auto に切替、Google Calendar 側を無効化
 * - hideGridOverlay: 選択モード OFF → opacity 0 + pointer-events none に切替、Google Calendar 側を再有効化
 *
 * position: fixed を使用しているため親要素の DOM 変更に影響されない (堅牢)。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import { CSS_CLASSES, COLORS, Z_INDEX } from '@/config';
import { GridAnalyzer } from '@/core/grid-analyzer';
import { Debug } from '@/utils/debug';

/**
 * グリッド全体を覆うインタラクティブオーバーレイを作成
 *
 * position: fixed を使用することで親要素の変更に影響されない堅牢な実装。
 * 選択モード ON 時にグリッド領域全体を物理的にカバーし、すべてのマウスイベントをキャプチャする。
 *
 * @param gridAnalyzer - グリッド解析インスタンス
 * @returns 作成されたオーバーレイ要素
 */
export function createGridOverlay(gridAnalyzer: GridAnalyzer): HTMLElement {
  Debug.log('OVERLAY', '🎨 ========== Creating Grid Overlay ==========');

  const overlay = document.createElement('div');
  overlay.className = CSS_CLASSES.GRID_OVERLAY;
  overlay.setAttribute('data-gcal-overlay', 'true');
  Debug.log('OVERLAY', '  ✅ Created overlay element with class:', CSS_CLASSES.GRID_OVERLAY);

  const columns = gridAnalyzer.getColumns();
  Debug.log('OVERLAY', `  📊 Retrieved ${columns.length} grid columns`);

  if (columns.length === 0) {
    Debug.error('OVERLAY', '  ❌ No grid columns found for overlay creation');
    overlay.style.display = 'none';
    document.body.appendChild(overlay);
    Debug.warn('OVERLAY', '  ⚠️  Added hidden overlay to body as fallback');
    return overlay;
  }

  const firstColumn = columns[0];
  const lastColumn = columns[columns.length - 1];

  const gridBounds = {
    top: firstColumn.top,
    left: firstColumn.left,
    right: lastColumn.right,
    width: lastColumn.right - firstColumn.left,
    height: firstColumn.element.offsetHeight
  };

  Debug.log('OVERLAY', '  📐 Calculated grid bounds:', {
    top: `${gridBounds.top}px`,
    left: `${gridBounds.left}px`,
    right: `${gridBounds.right}px`,
    width: `${gridBounds.width}px`,
    height: `${gridBounds.height}px`,
    dateRange: `${firstColumn.dateKey} to ${lastColumn.dateKey}`
  });

  // position: fixed を使用して viewport 座標で配置 (親要素の変更に非依存)
  overlay.style.cssText = `
    position: fixed;
    top: ${gridBounds.top}px;
    left: ${gridBounds.left}px;
    width: ${gridBounds.width}px;
    height: ${gridBounds.height}px;
    background: transparent;
    pointer-events: none;
    z-index: ${Z_INDEX.CALENDAR_OVERLAY_ACTIVE};
    opacity: 0;
    box-sizing: border-box;
  `;

  Debug.log('OVERLAY', '  🎨 Applied styles:', {
    position: 'fixed',
    zIndex: Z_INDEX.CALENDAR_OVERLAY_ACTIVE,
    pointerEvents: 'none (initially)',
    opacity: '0 (initially hidden)'
  });

  document.body.appendChild(overlay);
  Debug.log('OVERLAY', '  ✅ Appended overlay to document.body');

  const addedOverlay = document.querySelector(`.${CSS_CLASSES.GRID_OVERLAY}`);
  if (addedOverlay) {
    const rect = addedOverlay.getBoundingClientRect();
    Debug.log('OVERLAY', '  ✅ Overlay verified in DOM:', {
      width: rect.width,
      height: rect.height,
      top: rect.top,
      left: rect.left
    });
  } else {
    Debug.error('OVERLAY', '  ❌ Overlay not found in DOM after appending!');
  }

  Debug.log('OVERLAY', '🎨 ========================================');
  return overlay;
}

/**
 * グリッドオーバーレイを表示 (選択モード ON)
 *
 * オーバーレイ表示 + Google Calendar グリッド側の pointer-events: none で無効化。
 * これによりすべてのマウスイベントをこの拡張機能側で受け取る (Approach A)。
 */
export function showGridOverlay(overlay: HTMLElement, gridAnalyzer: GridAnalyzer): void {
  Debug.log('OVERLAY', '🟢 ========== Showing Grid Overlay ==========');

  Debug.log('OVERLAY', '  📊 Before change:', {
    opacity: overlay.style.opacity,
    pointerEvents: overlay.style.pointerEvents,
    background: overlay.style.background,
    display: overlay.style.display,
    zIndex: overlay.style.zIndex
  });

  overlay.style.opacity = '1';
  overlay.style.pointerEvents = 'auto';
  overlay.style.background = COLORS.OVERLAY.CALENDAR_BG;
  overlay.style.cursor = 'crosshair';

  Debug.log('OVERLAY', '  ✅ Overlay styles updated:', {
    opacity: '1',
    pointerEvents: 'auto',
    background: COLORS.OVERLAY.CALENDAR_BG,
    cursor: 'crosshair'
  });

  const computedStyle = window.getComputedStyle(overlay);
  Debug.log('OVERLAY', '  🔍 Computed styles:', {
    opacity: computedStyle.opacity,
    pointerEvents: computedStyle.pointerEvents,
    display: computedStyle.display,
    width: computedStyle.width,
    height: computedStyle.height,
    zIndex: computedStyle.zIndex
  });

  const columns = gridAnalyzer.getColumns();
  Debug.log('OVERLAY', `  🔒 Disabling ${columns.length} Google Calendar grid columns...`);

  columns.forEach((column, index) => {
    const prevPointerEvents = column.element.style.pointerEvents;
    column.element.style.pointerEvents = 'none';
    Debug.log('OVERLAY', `    ├─ Column ${index + 1} (${column.dateKey}): "${prevPointerEvents}" → "none"`);
  });

  Debug.log('OVERLAY', '  ✅ Selection mode ON: overlay visible, grid columns disabled');
  Debug.log('OVERLAY', '🟢 ==========================================');
}

/**
 * グリッドオーバーレイを非表示 (選択モード OFF)
 *
 * オーバーレイ非表示 + Google Calendar グリッド側の pointer-events を元に戻す。
 */
export function hideGridOverlay(overlay: HTMLElement, gridAnalyzer: GridAnalyzer): void {
  Debug.log('OVERLAY', '🔴 ========== Hiding Grid Overlay ==========');

  Debug.log('OVERLAY', '  📊 Before change:', {
    opacity: overlay.style.opacity,
    pointerEvents: overlay.style.pointerEvents,
    background: overlay.style.background
  });

  overlay.style.opacity = '0';
  overlay.style.pointerEvents = 'none';
  overlay.style.background = 'transparent';
  overlay.style.cursor = '';

  Debug.log('OVERLAY', '  ✅ Overlay styles updated:', {
    opacity: '0',
    pointerEvents: 'none',
    background: 'transparent',
    cursor: '(removed)'
  });

  const columns = gridAnalyzer.getColumns();
  Debug.log('OVERLAY', `  🔓 Re-enabling ${columns.length} Google Calendar grid columns...`);

  columns.forEach((column, index) => {
    const prevPointerEvents = column.element.style.pointerEvents;
    column.element.style.pointerEvents = '';
    Debug.log('OVERLAY', `    ├─ Column ${index + 1} (${column.dateKey}): "${prevPointerEvents}" → "" (default)`);
  });

  Debug.log('OVERLAY', '  ✅ Selection mode OFF: overlay hidden, grid columns re-enabled');
  Debug.log('OVERLAY', '🔴 ==========================================');
}
