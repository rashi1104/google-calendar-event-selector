/**
 * タイムスロット管理
 *
 * 選択された時間スロットを管理し、リスナー (UI 等) に状態変更を通知します。
 * 主な責務：
 * - スロットの追加・削除・取得
 * - スロットの重複チェック
 * - 日時順のソート
 * - 表示範囲外のスロットのフィルタリング
 * - オブザーバーパターンによる状態変更通知
 *
 * 【Why core 層は ui 層を直接 import しない (Phase B での変更)】
 * かつては core/slot-manager.ts から `@/ui/panel` の updateSlotList を直接呼んでいたが、
 * core → ui の依存方向は layer 違反 (テスト性低下 / 循環依存リスク)。
 * SelectionModeManager と同じ observer pattern で、UI 側がリスナーを登録する形に統一した。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import type { TimeSlot } from '@/types';
import { Debug } from '@/utils/debug';

/**
 * SlotManager のリスナー関数型
 * スロット配列の変更時に呼ばれる
 */
export type SlotChangeListener = (slots: TimeSlot[]) => void;

export class SlotManager {
  /** 選択された時間スロットの配列（日時順にソートされている） */
  private slots: TimeSlot[] = [];

  /** スロット変更を監視するリスナー関数のセット */
  private listeners: Set<SlotChangeListener> = new Set();

  /**
   * スロットを追加
   *
   * 新しい時間スロットをリストに追加し、日時順にソートした後、UIを更新します。
   * 重複チェックは呼び出し側（DragHandler）で行われることを想定しています。
   *
   * @param slot - 追加する時間スロット
   *
   * @example
   * ```typescript
   * const newSlot: TimeSlot = {
   *   date: new Date(2025, 0, 15),
   *   startHour: 10,
   *   startMin: 0,
   *   endHour: 11,
   *   endMin: 0,
   *   overlay: overlayElement,
   *   column: gridColumn
   * };
   * slotManager.addSlot(newSlot);
   * ```
   */
  addSlot(slot: TimeSlot): void {
    Debug.log('SLOT', '➕ Adding slot:', {
      date: slot.date.toISOString().split('T')[0],
      dateKey: slot.column.dateKey,
      time: `${slot.startHour}:${String(slot.startMin).padStart(2, '0')}-${slot.endHour}:${String(slot.endMin).padStart(2, '0')}`
    });
    this.slots.push(slot);
    this.sortSlots();
    this.notifyListeners();
  }

  /**
   * スロットを削除
   *
   * 指定された時間スロットをリストから削除し、UIを更新します。
   * スロットに関連付けられたオーバーレイ要素もDOMから削除されます。
   *
   * @param slot - 削除する時間スロット
   *
   * @example
   * ```typescript
   * // ユーザーがUIパネルの削除ボタンをクリックした場合
   * slotManager.removeSlot(targetSlot);
   * ```
   */
  removeSlot(slot: TimeSlot): void {
    if (slot.overlay) {
      slot.overlay.remove();
    }
    this.slots = this.slots.filter(s => s !== slot);
    this.notifyListeners();
  }

  /**
   * すべてのスロットをクリア
   *
   * 選択されているすべての時間スロットを削除し、UIをリセットします。
   * 各スロットに関連付けられたオーバーレイ要素もDOMから削除されます。
   * クリアボタンがクリックされた時や、拡張機能のクリーンアップ時に呼ばれます。
   *
   * @example
   * ```typescript
   * // ユーザーがクリアボタンをクリックした場合
   * slotManager.clearAll();
   * ```
   */
  clearAll(): void {
    this.slots.forEach(slot => {
      if (slot.overlay) {
        slot.overlay.remove();
      }
    });
    this.slots = [];
    this.notifyListeners();
  }

  /**
   * スロット配列を取得
   *
   * 現在選択されているすべての時間スロットを日時順のソート済み配列で返します。
   * この配列はコピー不可の参照なので、変更する場合は他のメソッドを使用してください。
   *
   * @returns 時間スロットの配列（日時順にソート済み）
   *
   * @example
   * ```typescript
   * const slots = slotManager.getSlots();
   * Debug.log('SLOT', `Total slots: ${slots.length}`);
   * ```
   */
  getSlots(): TimeSlot[] {
    return this.slots;
  }

  /**
   * 表示範囲外のスロットを除外
   *
   * カレンダーの表示日付が変更された場合（週の移動など）、
   * 表示範囲外の日付に関連するスロットを自動的に削除します。
   * これにより、ユーザーが見えない日付の選択がリストに残り続けることを防ぎます。
   *
   * 処理フロー：
   * 1. 現在のスロット数を記録
   * 2. 表示範囲外のスロットを特定
   * 3. それらのスロットのオーバーレイをDOMから削除
   * 4. スロットリストから除外
   * 5. 変更があればUIを更新
   *
   * @param visibleDateKeys - 現在表示されている日付のdatekeyのセット
   *
   * @example
   * ```typescript
   * // カレンダーが次の週に移動した場合
   * const visibleDateKeys = gridAnalyzer.getVisibleDateKeys();
   * slotManager.filterByVisibleDates(visibleDateKeys);
   * ```
   */
  filterByVisibleDates(visibleDateKeys: Set<string>): void {
    const initialCount = this.slots.length;

    Debug.log('SLOT', '🔍 Filtering slots:', {
      totalSlots: initialCount,
      visibleDateKeys: Array.from(visibleDateKeys),
      slotDateKeys: this.slots.map(s => s.column.dateKey)
    });

    // 表示範囲外のスロットを削除
    const slotsToRemove = this.slots.filter(slot => {
      const dateKey = slot.column.dateKey;
      const shouldRemove = !visibleDateKeys.has(dateKey);
      if (shouldRemove) {
        Debug.log('SLOT', `  ❌ Removing slot with dateKey: ${dateKey} (not in visible range)`);
      }
      return shouldRemove;
    });

    slotsToRemove.forEach(slot => {
      if (slot.overlay) {
        slot.overlay.remove();
      }
    });

    this.slots = this.slots.filter(slot => visibleDateKeys.has(slot.column.dateKey));

    // 変更があった場合のみUIを更新
    if (initialCount !== this.slots.length) {
      Debug.log('SLOT', `✅ Removed ${initialCount - this.slots.length} out-of-view selections`);
      this.notifyListeners();
    } else {
      Debug.log('SLOT', 'ℹ️ No slots removed (all are in visible range)');
    }
  }

  /**
   * 重複チェック
   *
   * 既存のスロットと同じ日付・時刻範囲のスロットが存在するかをチェックします。
   * 重複は以下の条件がすべて一致する場合に判定されます：
   * - 日付が同じ
   * - 開始時刻（時・分）が同じ
   * - 終了時刻（時・分）が同じ
   *
   * エラーハンドリング：
   * - スロットが無効な場合は重複扱いにして追加を防ぎます
   * - 日付が無効な場合も重複扱いにします
   *
   * @param newSlot - チェック対象の新しいスロット
   * @returns 重複がある場合true、ない場合false
   *
   * @example
   * ```typescript
   * if (!slotManager.isDuplicate(newSlot)) {
   *   slotManager.addSlot(newSlot);
   * } else {
   *   Debug.log('SLOT', 'Duplicate slot detected, skipping');
   * }
   * ```
   */
  isDuplicate(newSlot: TimeSlot): boolean {
    try {
      if (!newSlot || !newSlot.date) {
        Debug.error('SLOT', 'Invalid slot for duplicate check');
        return true; // エラー時は重複扱いにして追加を防ぐ
      }

      // 日付が有効かチェック
      if (isNaN(newSlot.date.getTime())) {
        Debug.error('SLOT', 'Invalid date in slot');
        return true;
      }

      return this.slots.some(
        s =>
          s.date.getTime() === newSlot.date.getTime() &&
          s.startHour === newSlot.startHour &&
          s.startMin === newSlot.startMin &&
          s.endHour === newSlot.endHour &&
          s.endMin === newSlot.endMin
      );
    } catch (error) {
      Debug.error('SLOT', 'Error checking for duplicate slot:', error);
      return true; // エラー時は重複扱いにして追加を防ぐ
    }
  }

  /**
   * スロット変更リスナーを登録
   *
   * スロットが追加・削除・クリア・フィルタリングされたときに呼び出される
   * コールバック関数を登録します。リスナーは現在のスロット配列を引数として受け取ります。
   *
   * 典型的な使用例：
   * - UI パネルのスロットリスト更新
   * - 外部システムへの状態同期
   *
   * @param listener - スロット変更時に呼ばれるコールバック関数
   *
   * @example
   * ```typescript
   * slotManager.addListener((slots) => {
   *   updateSlotList(slots, slotManager);
   * });
   * ```
   */
  addListener(listener: SlotChangeListener): void {
    this.listeners.add(listener);
  }

  /**
   * リスナーを削除
   *
   * 登録済みのリスナーを削除します。
   * クリーンアップ時やコンポーネントのアンマウント時に使用します。
   *
   * @param listener - 削除するリスナー関数
   */
  removeListener(listener: SlotChangeListener): void {
    this.listeners.delete(listener);
  }

  /**
   * すべてのリスナーに通知
   *
   * 登録されているすべてのリスナー関数を呼び出し、現在のスロット配列を通知します。
   * 各リスナーは個別に try-catch で保護されており、1 つのリスナーがエラーを起こしても
   * 他のリスナーへの通知は継続されます (SelectionModeManager と同じパターン)。
   *
   * @private
   */
  private notifyListeners(): void {
    Debug.log('SLOT', `📢 Notifying ${this.listeners.size} listener(s): slots=${this.slots.length}`);
    let listenerIndex = 0;
    this.listeners.forEach(listener => {
      try {
        listenerIndex++;
        listener(this.slots);
      } catch (error) {
        Debug.error('SLOT', `❌ Listener #${listenerIndex} failed:`, error);
      }
    });
  }

  /**
   * スロットを日時順にソート
   *
   * スロット配列を以下の優先順位でソートします：
   * 1. 日付の昇順（古い日付が先）
   * 2. 同じ日付内では開始時刻の昇順（早い時刻が先）
   *
   * このメソッドはaddSlot()内で自動的に呼ばれるため、
   * 外部から直接呼ぶ必要はありません。
   *
   * ソート後、UIパネルには日付と時刻順に整列されたリストが表示されます。
   *
   * @private
   */
  private sortSlots(): void {
    this.slots.sort((a, b) => {
      // まず日付で比較
      if (a.date.getTime() !== b.date.getTime()) {
        return a.date.getTime() - b.date.getTime();
      }
      // 同じ日付の場合は開始時刻で比較（分単位に変換）
      const aStart = a.startHour * 60 + a.startMin;
      const bStart = b.startHour * 60 + b.startMin;
      return aStart - bStart;
    });
  }
}
