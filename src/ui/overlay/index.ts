/**
 * オーバーレイ管理 (公開エントリーポイント)
 *
 * 内部実装は同階層の selection-overlay.ts / grid-overlay.ts に分離:
 * - selection-overlay.ts: 一時オーバーレイ (ドラッグ中) + 確定オーバーレイ (ドラッグ完了後)
 * - grid-overlay.ts: グリッド全体を覆うインタラクティブオーバーレイ (Approach A)
 */

export {
  updateTempOverlay,
  removeTempOverlay,
  createSelectionOverlay,
} from './selection-overlay';

export {
  createGridOverlay,
  showGridOverlay,
  hideGridOverlay,
} from './grid-overlay';
