/**
 * UI パネルの DOM 構築
 *
 * createUIPanel が組み立てる DOM 要素 (ヘッダー / コンテンツ / アクションボタン) の
 * 構築関数群。すべて副作用は要素生成のみで、イベント登録は panel-listeners.ts 側で行う。
 */

import { CSS_CLASSES, SELECTORS, CONFIG } from '@/config';
import { getMessage } from '@/utils/locale';

/**
 * パネルヘッダー (タイトル + 最小化ボタン) を作成
 */
export function createPanelHeader(): HTMLElement {
  const header = document.createElement('div');
  header.className = CSS_CLASSES.HEADER;
  header.setAttribute('role', 'banner');

  const title = document.createElement('h3');
  title.textContent = getMessage('panelTitle');
  title.id = 'gcal-selector-title';
  header.appendChild(title);

  const minimizeBtn = document.createElement('button');
  minimizeBtn.id = SELECTORS.MINIMIZE_BTN.substring(1);
  minimizeBtn.className = CSS_CLASSES.BTN_ICON;
  minimizeBtn.textContent = '−';
  minimizeBtn.setAttribute('aria-label', 'Minimize panel');
  minimizeBtn.setAttribute('aria-expanded', 'true');
  header.appendChild(minimizeBtn);

  return header;
}

/**
 * パネルコンテンツ領域を作成 (イベントリスト + アクションボタン群を含む)
 */
export function createPanelContent(): HTMLElement {
  const content = document.createElement('div');
  content.className = CSS_CLASSES.CONTENT;

  const eventList = createEventListArea();
  content.appendChild(eventList);

  const actions = createActionButtons();
  content.appendChild(actions);

  return content;
}

/**
 * イベントリストエリア (選択済みスロットのリスト) を作成
 */
function createEventListArea(): HTMLElement {
  const eventList = document.createElement('div');
  eventList.id = SELECTORS.EVENT_LIST.substring(1);
  eventList.className = CSS_CLASSES.EVENT_LIST;
  eventList.setAttribute('role', 'list');
  eventList.setAttribute('aria-live', 'polite');
  eventList.setAttribute('aria-label', 'Selected time slots');

  const emptyMessage = document.createElement('p');
  emptyMessage.className = CSS_CLASSES.EMPTY_MESSAGE;
  emptyMessage.textContent = getMessage('emptyMessage');
  eventList.appendChild(emptyMessage);

  return eventList;
}

/**
 * アクションボタン群 (選択モードトグル / コピー / クリア) を作成
 */
function createActionButtons(): HTMLElement {
  const actions = document.createElement('div');
  actions.className = CSS_CLASSES.ACTIONS;

  // 選択モードトグルボタン
  const selectionModeBtn = document.createElement('button');
  selectionModeBtn.id = SELECTORS.SELECTION_MODE_BTN.substring(1);
  selectionModeBtn.className = `${CSS_CLASSES.BTN} ${CSS_CLASSES.SELECTION_MODE_BTN}`;
  selectionModeBtn.textContent = getMessage('selectionModeOff');
  selectionModeBtn.style.width = '100%';
  selectionModeBtn.style.marginBottom = `${CONFIG.PANEL_BUTTON_MARGIN_BOTTOM}px`;
  selectionModeBtn.setAttribute('aria-label', 'Toggle selection mode');
  selectionModeBtn.setAttribute('aria-pressed', 'false');
  actions.appendChild(selectionModeBtn);

  // ボタングループコンテナ (コピー + クリア)
  const buttonGroup = document.createElement('div');
  buttonGroup.style.display = 'flex';
  buttonGroup.style.gap = `${CONFIG.PANEL_DEFAULT_GAP}px`;
  buttonGroup.setAttribute('role', 'group');
  buttonGroup.setAttribute('aria-label', 'Slot actions');

  const copyBtn = document.createElement('button');
  copyBtn.id = SELECTORS.COPY_BTN.substring(1);
  copyBtn.className = `${CSS_CLASSES.BTN} ${CSS_CLASSES.BTN_PRIMARY}`;
  copyBtn.disabled = true;
  copyBtn.textContent = getMessage('copyButton');
  copyBtn.setAttribute('aria-label', 'Copy selected time slots to clipboard');
  buttonGroup.appendChild(copyBtn);

  const clearBtn = document.createElement('button');
  clearBtn.id = SELECTORS.CLEAR_BTN.substring(1);
  clearBtn.className = `${CSS_CLASSES.BTN} ${CSS_CLASSES.BTN_SECONDARY}`;
  clearBtn.disabled = true;
  clearBtn.textContent = getMessage('clearButton');
  clearBtn.setAttribute('aria-label', 'Clear all selected time slots');
  buttonGroup.appendChild(clearBtn);

  actions.appendChild(buttonGroup);

  return actions;
}
