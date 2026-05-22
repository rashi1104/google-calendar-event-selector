/**
 * UI パネルのイベントリスナー設定
 *
 * パネル DOM (panel-dom.ts で生成) に対して以下のリスナーを登録する:
 * - 最小化/最大化トグル
 * - ヘッダーでのパネル全体ドラッグ移動
 * - 選択モードボタン (SelectionModeManager との同期)
 * - コピーボタン (クリップボード書き込み)
 * - クリアボタン (SlotManager.clearAll)
 *
 * すべてのリスナーは setupPanelListeners が返す cleanup 関数で removeEventListener される。
 */

import { CSS_CLASSES, SELECTORS, CONFIG, COLORS } from '@/config';
import type { PanelDragState } from '@/types';
import { getMessage } from '@/utils/locale';
import { formatSlot } from '@/utils/formatter';
import { SlotManager } from '@/core/slot-manager';
import { SelectionModeManager } from '@/core/selection-mode-manager';
import { showErrorNotification } from '../notification';
import { Debug } from '@/utils/debug';

/**
 * パネルのクリーンアップ関数型
 */
export type PanelCleanup = () => void;

/**
 * パネル全体のイベントリスナーを設定
 *
 * @param panel - パネル要素
 * @param panelDragState - パネルドラッグ状態
 * @param selectionModeManager - 選択モード管理
 * @param slotManager - スロット管理 (DI、以前は window.__slotManager で参照していた)
 * @returns 全リスナーを解除する cleanup 関数
 */
export function setupPanelListeners(
  panel: HTMLElement,
  panelDragState: PanelDragState,
  selectionModeManager: SelectionModeManager,
  slotManager: SlotManager
): PanelCleanup {
  const header = panel.querySelector(SELECTORS.PANEL_HEADER) as HTMLElement;
  const minimizeBtn = panel.querySelector(SELECTORS.MINIMIZE_BTN) as HTMLElement;
  const content = panel.querySelector(SELECTORS.PANEL_CONTENT) as HTMLElement;
  const selectionModeBtn = panel.querySelector(SELECTORS.SELECTION_MODE_BTN) as HTMLElement;
  const copyBtn = panel.querySelector(SELECTORS.COPY_BTN) as HTMLElement;
  const clearBtn = panel.querySelector(SELECTORS.CLEAR_BTN) as HTMLElement;

  // 最小化/最大化
  const handleMinimize = (e: Event): void => {
    e.stopPropagation();
    const isMinimized = content.style.display === 'none';
    content.style.display = isMinimized ? 'block' : 'none';
    minimizeBtn.textContent = isMinimized ? '−' : '+';
    minimizeBtn.setAttribute('aria-expanded', isMinimized ? 'true' : 'false');
    minimizeBtn.setAttribute('aria-label', isMinimized ? 'Minimize panel' : 'Expand panel');
  };
  minimizeBtn.addEventListener('click', handleMinimize);

  // ドラッグ機能
  const dragCleanup = setupPanelDragFunctionality(panel, header, minimizeBtn, panelDragState);

  // 選択モードトグル
  const modeCleanup = setupSelectionModeButton(selectionModeBtn, selectionModeManager);

  // コピー・クリアボタン (slotManager は引数で受け取る DI 化済み)
  const handleCopy = (): void => copySelectedSlots(slotManager);
  const handleClear = (): void => slotManager.clearAll();
  copyBtn.addEventListener('click', handleCopy);
  clearBtn.addEventListener('click', handleClear);

  return () => {
    minimizeBtn.removeEventListener('click', handleMinimize);
    copyBtn.removeEventListener('click', handleCopy);
    clearBtn.removeEventListener('click', handleClear);
    dragCleanup();
    modeCleanup();
  };
}

/**
 * パネルのドラッグ機能 (ヘッダー mousedown で開始) を設定
 *
 * @returns ドラッグリスナーを解除する cleanup 関数
 */
function setupPanelDragFunctionality(
  panel: HTMLElement,
  header: HTMLElement,
  excludeElement: HTMLElement,
  panelDragState: PanelDragState
): () => void {
  const handleMouseDown = (e: MouseEvent): void => {
    if (e.target === excludeElement) return;

    panelDragState.isDragging = true;
    const rect = panel.getBoundingClientRect();
    panelDragState.offsetX = e.clientX - rect.left;
    panelDragState.offsetY = e.clientY - rect.top;
    header.style.cursor = 'grabbing';
  };

  const handleMouseMove = (e: MouseEvent): void => {
    if (!panelDragState.isDragging) return;

    const x = e.clientX - panelDragState.offsetX;
    const y = e.clientY - panelDragState.offsetY;

    const maxX = window.innerWidth - panel.offsetWidth;
    const maxY = window.innerHeight - panel.offsetHeight;

    panel.style.left = `${Math.max(0, Math.min(x, maxX))}px`;
    panel.style.top = `${Math.max(0, Math.min(y, maxY))}px`;
    panel.style.right = 'auto';
  };

  const handleMouseUp = (): void => {
    if (panelDragState.isDragging) {
      panelDragState.isDragging = false;
      header.style.cursor = 'move';
    }
  };

  header.addEventListener('mousedown', handleMouseDown);
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup', handleMouseUp);

  return () => {
    header.removeEventListener('mousedown', handleMouseDown);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };
}

/**
 * 選択モードボタンの動作 (SelectionModeManager との同期) を設定
 *
 * @returns リスナーを解除する cleanup 関数
 */
function setupSelectionModeButton(
  button: HTMLElement,
  selectionModeManager: SelectionModeManager
): () => void {
  const handleClick = (): void => {
    selectionModeManager.toggle();
  };

  const handleModeChange = (isActive: boolean): void => {
    if (isActive) {
      button.textContent = getMessage('selectionModeOn');
      button.classList.add(CSS_CLASSES.SELECTION_MODE_ACTIVE);
      button.setAttribute('aria-pressed', 'true');
    } else {
      button.textContent = getMessage('selectionModeOff');
      button.classList.remove(CSS_CLASSES.SELECTION_MODE_ACTIVE);
      button.setAttribute('aria-pressed', 'false');
    }
  };

  button.addEventListener('click', handleClick);
  selectionModeManager.addListener(handleModeChange);

  return () => {
    button.removeEventListener('click', handleClick);
    selectionModeManager.removeListener(handleModeChange);
  };
}

/**
 * 選択されたスロットをクリップボードにコピー
 *
 * @param slotManager - スロット管理 (DI)
 */
function copySelectedSlots(slotManager: SlotManager): void {
  const slots = slotManager.getSlots();
  if (slots.length === 0) return;

  const text = slots.map(slot => formatSlot(slot)).join('\n');

  navigator.clipboard.writeText(text).then(() => {
    const copyBtn = document.querySelector(SELECTORS.COPY_BTN) as HTMLButtonElement;
    if (!copyBtn) return;

    const originalText = copyBtn.textContent || '';
    copyBtn.textContent = getMessage('copiedSuccess');
    // 既存 COLORS.NOTIFICATION.SUCCESS_BG を共有 (architect Minor-1 反映、重複キーを作らない)
    copyBtn.style.backgroundColor = COLORS.NOTIFICATION.SUCCESS_BG;

    setTimeout(() => {
      copyBtn.textContent = originalText;
      copyBtn.style.backgroundColor = '';
    }, CONFIG.COPY_SUCCESS_DISPLAY_MS);
  }).catch((err: Error) => {
    Debug.error('APP', 'コピーに失敗:', err.message, err.stack);
    showErrorNotification(getMessage('errorCopyFailed'));
  });
}
