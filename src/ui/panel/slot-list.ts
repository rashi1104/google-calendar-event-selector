/**
 * スロットリストの差分更新
 *
 * SlotManager の状態変更通知を受けて、パネル内のスロットリスト DOM を更新する。
 * 全再構築を避けて差分更新を行うことで、不要な再描画を削減する。
 */

import type { TimeSlot } from '@/types';
import { CSS_CLASSES, SELECTORS } from '@/config';
import { getMessage } from '@/utils/locale';
import { formatSlot } from '@/utils/formatter';
import { SlotManager } from '@/core/slot-manager';
import { Debug } from '@/utils/debug';

/**
 * 選択されたスロットリスト UI を更新 (差分更新)
 *
 * 処理フロー:
 * 1. スロット 0 件の場合 → 空メッセージ表示
 * 2. スロット数が変わった場合 → 全再構築
 * 3. スロット数が同じ場合 → 各アイテムのテキストのみ更新
 *
 * @param slots - 表示するスロット配列
 * @param slotManager - 削除ボタンから呼ぶための SlotManager 参照
 */
export function updateSlotList(slots: TimeSlot[], slotManager: SlotManager): void {
  const eventListContainer = document.querySelector(SELECTORS.EVENT_LIST);
  const copyBtn = document.querySelector(SELECTORS.COPY_BTN) as HTMLButtonElement;
  const clearBtn = document.querySelector(SELECTORS.CLEAR_BTN) as HTMLButtonElement;

  if (!eventListContainer || !copyBtn || !clearBtn) {
    Debug.error('APP', 'UI要素が見つかりません:', {
      eventListContainer: !!eventListContainer,
      copyBtn: !!copyBtn,
      clearBtn: !!clearBtn
    });
    return;
  }

  // ボタンの有効/無効状態を更新
  const hasSlots = slots.length > 0;
  copyBtn.disabled = !hasSlots;
  clearBtn.disabled = !hasSlots;

  // スロット 0 件: 空メッセージを表示 (既存メッセージがあれば再生成不要)
  if (!hasSlots) {
    const existingMessage = eventListContainer.querySelector(`.${CSS_CLASSES.EMPTY_MESSAGE}`);
    if (!existingMessage) {
      while (eventListContainer.firstChild) {
        eventListContainer.removeChild(eventListContainer.firstChild);
      }

      const emptyMessage = document.createElement('p');
      emptyMessage.className = CSS_CLASSES.EMPTY_MESSAGE;
      emptyMessage.textContent = getMessage('emptyMessage');
      eventListContainer.appendChild(emptyMessage);
    }
    return;
  }

  // 空メッセージが残っていれば削除
  const existingMessage = eventListContainer.querySelector(`.${CSS_CLASSES.EMPTY_MESSAGE}`);
  if (existingMessage) {
    existingMessage.remove();
  }

  const existingItems = Array.from(
    eventListContainer.querySelectorAll<HTMLElement>(`.${CSS_CLASSES.EVENT_ITEM}`)
  );

  // スロット数が変わった場合は全再構築
  if (existingItems.length !== slots.length) {
    while (eventListContainer.firstChild) {
      eventListContainer.removeChild(eventListContainer.firstChild);
    }

    slots.forEach((slot, index) => {
      const slotItem = createSlotItem(slot, index + 1, slotManager);
      eventListContainer.appendChild(slotItem);
    });
    return;
  }

  // スロット数が同じ → 各アイテムのテキストだけ差分更新
  slots.forEach((slot, index) => {
    const existingItem = existingItems[index];
    const textSpan = existingItem?.querySelector(`.${CSS_CLASSES.EVENT_TEXT}`);

    if (textSpan) {
      const expectedText = formatSlot(slot);
      if (textSpan.textContent !== expectedText) {
        textSpan.textContent = expectedText;
      }

      const numberSpan = existingItem.querySelector(`.${CSS_CLASSES.EVENT_NUMBER}`);
      if (numberSpan) {
        const expectedNumber = `${index + 1}.`;
        if (numberSpan.textContent !== expectedNumber) {
          numberSpan.textContent = expectedNumber;
        }
      }
    }
  });
}

/**
 * スロットアイテムの DOM 要素を作成
 *
 * @param slot - 表示するスロット
 * @param index - 表示順 (1-based)
 * @param slotManager - 削除ボタンで呼ぶための SlotManager 参照
 */
function createSlotItem(slot: TimeSlot, index: number, slotManager: SlotManager): HTMLElement {
  const slotItem = document.createElement('div');
  slotItem.className = CSS_CLASSES.EVENT_ITEM;
  slotItem.setAttribute('role', 'listitem');

  const numberSpan = document.createElement('span');
  numberSpan.className = CSS_CLASSES.EVENT_NUMBER;
  numberSpan.textContent = `${index}.`;
  numberSpan.setAttribute('aria-label', `Slot ${index}`);
  slotItem.appendChild(numberSpan);

  const textSpan = document.createElement('span');
  textSpan.className = CSS_CLASSES.EVENT_TEXT;
  textSpan.textContent = formatSlot(slot);
  slotItem.appendChild(textSpan);

  const removeBtn = document.createElement('button');
  removeBtn.className = CSS_CLASSES.REMOVE_BTN;
  removeBtn.textContent = '×';
  removeBtn.setAttribute('aria-label', `Remove time slot ${formatSlot(slot)}`);
  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    slotManager.removeSlot(slot);
  });
  slotItem.appendChild(removeBtn);

  return slotItem;
}
