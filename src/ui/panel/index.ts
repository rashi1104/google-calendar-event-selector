/**
 * UI パネル (公開エントリーポイント)
 *
 * パネルの作成と外部公開 API:
 * - createUIPanel: パネル DOM を組み立て + リスナー登録 + cleanup 関数を返す
 * - updateSlotList: SlotManager のスロット変更通知から呼ばれる差分更新関数
 * - PanelCleanup: cleanup 関数の型
 *
 * 内部実装は同階層の panel-dom.ts / panel-listeners.ts / slot-list.ts に分離。
 */

import { SELECTORS } from '@/config';
import type { PanelDragState } from '@/types';
import { SlotManager } from '@/core/slot-manager';
import { SelectionModeManager } from '@/core/selection-mode-manager';
import { createPanelHeader, createPanelContent } from './panel-dom';
import { setupPanelListeners, type PanelCleanup } from './panel-listeners';

export { updateSlotList } from './slot-list';
export type { PanelCleanup };

/**
 * UI パネルを作成
 *
 * @param panelDragState - パネルドラッグ状態
 * @param selectionModeManager - 選択モード管理
 * @param slotManager - スロット管理 (Phase B で DI 化、以前は window.__slotManager 経由)
 * @returns パネル要素と cleanup 関数のタプル
 */
export function createUIPanel(
  panelDragState: PanelDragState,
  selectionModeManager: SelectionModeManager,
  slotManager: SlotManager
): [HTMLElement, PanelCleanup] {
  const panel = document.createElement('div');
  panel.id = SELECTORS.PANEL.substring(1);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'gcal-selector-title');
  panel.setAttribute('aria-modal', 'false');

  const header = createPanelHeader();
  panel.appendChild(header);

  const content = createPanelContent();
  panel.appendChild(content);

  document.body.appendChild(panel);

  const cleanup = setupPanelListeners(panel, panelDragState, selectionModeManager, slotManager);

  return [panel, cleanup];
}
