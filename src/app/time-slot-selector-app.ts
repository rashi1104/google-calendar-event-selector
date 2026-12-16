/**
 * Google Calendar Time Slot Selector アプリケーションクラス
 *
 * ## Approach A: シンプルなオーバーレイ戦略
 *
 * Google Calendar のイベントシステムと拡張機能のイベントシステムを
 * 物理的に分離することで、イベント競合を完全に回避する戦略。
 *
 * ### 初期化フロー (init):
 * 1. ロケール検出
 * 2. Google Calendar の読み込み待機
 * 3. グリッド解析 (日付列・高さ)
 * 4. UI パネル作成
 * 5. SlotManager のリスナーを UI パネルに接続 (Phase B で DI 化)
 * 6. グリッドオーバーレイ作成 (Approach A の核心)
 * 7. ドラッグハンドラーにオーバーレイをセット
 * 8. 選択モード変更時のオーバーレイ表示/非表示登録
 * 9. スクロール・リサイズ追従ハンドラ登録
 * 10. カレンダー日付変更監視
 */

import type { TimeSlot } from '@/types';
import { CONFIG, SELECTORS } from '@/config';
import { detectLocale, setLocale, getMessage } from '@/utils/locale';
import { GridAnalyzer } from '@/core/grid-analyzer';
import { DragHandler } from '@/core/drag-handler';
import { SlotManager } from '@/core/slot-manager';
import { SelectionModeManager } from '@/core/selection-mode-manager';
import { createUIPanel, updateSlotList } from '@/ui/panel';
import { showErrorNotification } from '@/ui/notification';
import { createGridOverlay, showGridOverlay, hideGridOverlay } from '@/ui/overlay';
import { Debug } from '@/utils/debug';
import { setupCalendarObserver } from './calendar-observer';

export class TimeSlotSelectorApp {
  private gridAnalyzer: GridAnalyzer;
  private slotManager: SlotManager;
  private selectionModeManager: SelectionModeManager;
  private dragHandler: DragHandler;
  private panel: HTMLElement | null = null;
  private gridOverlay: HTMLElement | null = null;
  private panelCleanup: (() => void) | null = null;
  private calendarObserver: MutationObserver | null = null;

  constructor() {
    this.gridAnalyzer = new GridAnalyzer();
    this.slotManager = new SlotManager();
    this.selectionModeManager = new SelectionModeManager();
    this.dragHandler = new DragHandler(this.gridAnalyzer, this.slotManager);
  }

  /**
   * 拡張機能の初期化
   */
  async init(): Promise<void> {
    Debug.log('APP', '🚀 ========== INITIALIZATION START ==========');

    const locale = detectLocale();
    setLocale(locale);
    Debug.log('APP', '  🌐 Locale detected:', locale);

    Debug.log('APP', '  ⏳ Waiting for Google Calendar to load...');
    const initialized = await this.waitForCalendar();

    if (!initialized) {
      Debug.error('APP', '  ❌ Calendar not found after timeout');
      Debug.warn('APP', getMessage('calendarNotFound'));
      return;
    }
    Debug.log('APP', '  ✅ Google Calendar found and ready');

    try {
      Debug.log('APP', '  📊 Step 1/7: Analyzing calendar grid...');
      const gridAnalyzed = this.gridAnalyzer.analyze();
      if (!gridAnalyzed) {
        throw new Error('Failed to analyze calendar grid');
      }
      Debug.log('APP', '  ✅ Grid analysis completed');

      Debug.log('APP', '  🎨 Step 2/7: Creating UI panel...');
      [this.panel, this.panelCleanup] = createUIPanel(
        this.dragHandler.getPanelDragState(),
        this.selectionModeManager,
        this.slotManager
      );
      Debug.log('APP', '  ✅ UI panel created:', {
        id: this.panel.id,
        isConnected: this.panel.isConnected
      });

      // SlotManager のスロット変更を UI パネルに通知 (Phase B で DI 化)
      // 以前は slot-manager.ts が直接 updateSlotList を呼んでいた (core → ui layer 違反)
      this.slotManager.addListener((slots: TimeSlot[]) => {
        updateSlotList(slots, this.slotManager);
      });

      Debug.log('APP', '  🎨 Step 3/7: Creating grid overlay (Approach A)...');
      this.gridOverlay = createGridOverlay(this.gridAnalyzer);

      if (!this.gridOverlay) {
        throw new Error('Failed to create grid overlay');
      }
      Debug.log('APP', '  ✅ Grid overlay created');

      Debug.log('APP', '  🎯 Step 4/7: Setting grid overlay for drag handler...');
      this.dragHandler.setGridOverlay(this.gridOverlay);

      Debug.log('APP', '  🔗 Step 5/7: Attaching event listeners...');
      this.dragHandler.attachListeners();

      // 選択モード変更時のオーバーレイ表示/非表示
      Debug.log('APP', '  📢 Step 6/7: Registering selection mode listener...');
      this.selectionModeManager.addListener((isActive) => {
        Debug.log('APP', `  Selection mode changed: ${isActive ? 'ON' : 'OFF'}`);

        if (!this.gridOverlay) {
          Debug.error('APP', '  ❌ Grid overlay is null in selection mode listener');
          return;
        }

        if (isActive) {
          showGridOverlay(this.gridOverlay, this.gridAnalyzer);
        } else {
          hideGridOverlay(this.gridOverlay, this.gridAnalyzer);
        }
      });
      Debug.log('APP', '  ✅ Selection mode listener registered');

      // スクロール・リサイズ時にグリッドを再解析
      Debug.log('APP', '  🔄 Step 7/7: Setting up scroll/resize handlers...');
      this.setupScrollResizeHandlers();

      // カレンダーの日付変更を監視
      Debug.log('APP', '  👁️  Setting up calendar observer...');
      this.attachCalendarObserver();

      // 初期化時に表示範囲外の選択を除外
      Debug.log('APP', '  🔄 Performing initial slot filtering...');
      const initialVisibleDateKeys = this.gridAnalyzer.getVisibleDateKeys();
      Debug.log('APP', '  📅 Currently visible date keys:', Array.from(initialVisibleDateKeys));
      Debug.log('APP', '  📝 Current slots before filtering:', this.slotManager.getSlots().length);
      this.slotManager.filterByVisibleDates(initialVisibleDateKeys);

      Debug.log('APP', '✅ ========== INITIALIZATION SUCCESS ==========');
      Debug.log('APP', getMessage('initSuccess'));
    } catch (error) {
      Debug.error('APP', '❌ ========== INITIALIZATION FAILED ==========');
      Debug.error('APP', 'Extension initialization failed:', error);
      showErrorNotification(getMessage('errorInitFailed'));
    }
  }

  /**
   * カレンダー日付変更監視を開始
   * (内部で setup を委譲。コールバックで overlay 位置更新を行う)
   */
  private attachCalendarObserver(): void {
    const calendarContainer = document.querySelector(SELECTORS.CALENDAR_MAIN);
    if (!calendarContainer) {
      Debug.warn('APP', 'Calendar container not found for observer');
      return;
    }

    this.calendarObserver = setupCalendarObserver({
      calendarContainer,
      gridAnalyzer: this.gridAnalyzer,
      slotManager: this.slotManager,
      onDateChanged: () => {
        // 選択モードがONの時のみオーバーレイ位置を更新
        if (this.selectionModeManager.isSelectionModeActive() && this.gridOverlay) {
          this.updateGridOverlayPosition();
        }
      },
    });
  }

  /**
   * スクロール・リサイズハンドラーを設定
   *
   * 選択モード ON 時のみグリッド再解析 + オーバーレイ位置更新を行う。
   * デバウンスにより連続イベントは 1 回にまとめる。
   */
  private setupScrollResizeHandlers(): void {
    let updateTimeout: number | null = null;

    const handleUpdate = () => {
      if (updateTimeout !== null) {
        clearTimeout(updateTimeout);
      }

      updateTimeout = window.setTimeout(() => {
        if (!this.selectionModeManager.isSelectionModeActive()) {
          updateTimeout = null;
          return;
        }

        this.gridAnalyzer.analyze();

        if (this.gridOverlay) {
          this.updateGridOverlayPosition();
        }

        updateTimeout = null;
      }, CONFIG.SCROLL_RESIZE_DEBOUNCE_MS);
    };

    window.addEventListener('scroll', handleUpdate, true);
    window.addEventListener('resize', handleUpdate);

    Debug.log('APP', 'Scroll/resize handlers attached');
  }

  /**
   * グリッドオーバーレイの位置を更新 (列移動・スクロール・リサイズ時に呼ばれる)
   */
  private updateGridOverlayPosition(): void {
    if (!this.gridOverlay) {
      return;
    }

    const columns = this.gridAnalyzer.getColumns();
    if (columns.length === 0) {
      return;
    }

    const first = columns[0];
    const last = columns[columns.length - 1];

    const newTop = first.top;
    const newLeft = first.left;
    const newWidth = last.right - first.left;
    const newHeight = first.element.offsetHeight;

    this.gridOverlay.style.top = `${newTop}px`;
    this.gridOverlay.style.left = `${newLeft}px`;
    this.gridOverlay.style.width = `${newWidth}px`;
    this.gridOverlay.style.height = `${newHeight}px`;

    Debug.log('APP', '📐 Overlay position updated:', {
      top: newTop,
      left: newLeft,
      width: newWidth,
      height: newHeight,
      dateRange: `${first.dateKey} to ${last.dateKey}`
    });
  }

  /**
   * カレンダーが読み込まれるまで待機 (タイムアウトあり)
   */
  private waitForCalendar(): Promise<boolean> {
    return new Promise((resolve) => {
      let elapsed = 0;

      const checkInterval = setInterval(() => {
        const calendarContainer = document.querySelector(SELECTORS.CALENDAR_MAIN);

        if (calendarContainer) {
          clearInterval(checkInterval);
          resolve(true);
          return;
        }

        elapsed += CONFIG.INIT_CHECK_INTERVAL_MS;
        if (elapsed >= CONFIG.INIT_TIMEOUT_MS) {
          clearInterval(checkInterval);
          resolve(false);
        }
      }, CONFIG.INIT_CHECK_INTERVAL_MS);
    });
  }

  /**
   * クリーンアップ (ページ遷移時 / 再起動時)
   */
  cleanup(): void {
    this.slotManager.clearAll();
    this.dragHandler.detachListeners();

    if (this.calendarObserver) {
      this.calendarObserver.disconnect();
      this.calendarObserver = null;
    }

    if (this.panelCleanup) {
      this.panelCleanup();
      this.panelCleanup = null;
    }

    if (this.panel) {
      this.panel.remove();
      this.panel = null;
    }

    if (this.gridOverlay) {
      this.gridOverlay.remove();
      this.gridOverlay = null;
    }

    Debug.log('APP', 'Google Calendar Time Slot Selector cleaned up');
  }
}
