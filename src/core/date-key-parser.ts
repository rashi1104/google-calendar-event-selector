/**
 * data-datekey 値の日付解析 (純粋関数群)
 *
 * Google Calendar の data-datekey 属性は UI バージョンによって以下の複数形式があります:
 * - YYYYMMDD (8 桁数字): 古い実装
 * - YYYY-MM-DD: ISO 形式
 * - 5 桁シリアル番号 (例: 28850): 2026 年現在の最新 Google Calendar UI で使用
 *
 * シリアル番号は単体では日付に変換できないため、同じ data-datekey 値を持つ別要素
 * (BUTTON など) の aria-label から日付情報を抽出する戦略を取ります。
 *
 * 本モジュールは GridAnalyzer から分離した純粋関数群 (DOM Read-only、副作用なし)。
 * unit test 可能な形にしてあります。
 *
 * デバッグログは CONFIG.DEBUG_MODE によって制御されます。
 */

import { Debug } from '@/utils/debug';

/**
 * 日付抽出結果。
 * hasYear が true の場合、年情報がソース (aria-label / textContent) に明示されていた。
 * false の場合は現在年で補完 (年末年始週またぎ時の誤動作リスクあり)。
 */
export interface DateExtractResult {
  date: Date;
  hasYear: boolean;
}

/**
 * data-datekey 属性から日付オブジェクトを生成
 *
 * 解析戦略:
 * 1. YYYYMMDD (8 桁数字) としてマッチを試みる (年あり)
 * 2. YYYY-MM-DD (ISO 形式) としてマッチを試みる (年あり)
 * 3. それ以外 (シリアル番号等): 同じ data-datekey を持つ別要素を全件チェックし、
 *    aria-label / textContent から日付を抽出
 *
 * 【Phase B 改善】3 の fallback では「年情報を含むラベル」を優先採用する。
 * 同じ dateKey の中に "2025年5月18日" と "5月18日" が混在する場合、前者を優先することで
 * 年末年始週またぎ時の誤動作 (現在年で補完されて 12月 → 1月 が逆転) を防ぐ。
 *
 * @param dateKey - data-datekey 属性の値
 * @param element - グリッド要素 (DOM 探索の起点)
 * @returns 解析された Date オブジェクト、失敗時 null
 */
export function parseDateKey(dateKey: string, element: HTMLElement): Date | null {
  try {
    Debug.log('GRID', `🔍 Parsing dateKey: "${dateKey}"`);

    // YYYYMMDD 形式 (8 桁)
    if (/^\d{8}$/.test(dateKey)) {
      const year = parseInt(dateKey.substring(0, 4), 10);
      const month = parseInt(dateKey.substring(4, 6), 10) - 1;
      const day = parseInt(dateKey.substring(6, 8), 10);
      Debug.log('GRID', `  ✅ Parsed as YYYYMMDD: ${year}-${month + 1}-${day}`);
      return new Date(year, month, day);
    }

    // YYYY-MM-DD 形式
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      const parts = dateKey.split('-');
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      Debug.log('GRID', `  ✅ Parsed as YYYY-MM-DD: ${year}-${month + 1}-${day}`);
      return new Date(year, month, day);
    }

    // それ以外 (シリアル番号など): 同じ datekey を持つ他要素から日付を探す
    Debug.log('GRID', `  🔍 data-datekey is non-standard (${dateKey}), searching for date info...`);
    const allElementsWithSameDateKey = document.querySelectorAll(`[data-datekey="${dateKey}"]`);
    Debug.log('GRID', `  📊 Found ${allElementsWithSameDateKey.length} elements with datekey="${dateKey}"`);

    // 年情報付き候補と年情報なし候補を分けて収集
    // 同じ要素群の中に "2025年5月18日" と "5月18日" が混在する可能性があるため
    let fallbackWithoutYear: Date | null = null;

    for (const el of Array.from(allElementsWithSameDateKey)) {
      const htmlEl = el as HTMLElement;

      const ariaLabel = htmlEl.getAttribute('aria-label');
      if (ariaLabel) {
        Debug.log('GRID', `  🔍 Checking aria-label: "${ariaLabel}"`);
        const result = extractDateFromAriaLabel(ariaLabel);
        if (result) {
          if (result.hasYear) {
            Debug.log('GRID', `  ✅ Extracted date from aria-label (with year):`, result.date);
            return result.date;
          }
          // 年情報なしは fallback として保留 (年あり候補が見つかれば置き換え)
          if (!fallbackWithoutYear) {
            fallbackWithoutYear = result.date;
          }
        }
      }

      const text = htmlEl.textContent?.trim();
      if (text) {
        Debug.log('GRID', `  🔍 Checking textContent: "${text.substring(0, 100)}"`);
        const result = extractDateFromText(text);
        if (result) {
          if (result.hasYear) {
            Debug.log('GRID', `  ✅ Extracted date from textContent (with year):`, result.date);
            return result.date;
          }
          if (!fallbackWithoutYear) {
            fallbackWithoutYear = result.date;
          }
        }
      }
    }

    // 親要素や子要素から日付情報を探す
    Debug.log('GRID', `  🔍 Searching in parent/child elements...`);
    const dateFromDOM = searchDateInDOM(element);
    if (dateFromDOM) {
      if (dateFromDOM.hasYear) {
        Debug.log('GRID', `  ✅ Found date in DOM (with year):`, dateFromDOM.date);
        return dateFromDOM.date;
      }
      if (!fallbackWithoutYear) {
        fallbackWithoutYear = dateFromDOM.date;
      }
    }

    // 最後の手段として年なし fallback を採用 (現在年で補完済み)
    if (fallbackWithoutYear) {
      Debug.warn('GRID', `  ⚠️  Using fallback date without year info (current year assumed):`, fallbackWithoutYear);
      return fallbackWithoutYear;
    }

    Debug.error('GRID', `  ❌ Failed to parse date from dateKey: "${dateKey}"`);
    return null;
  } catch (error) {
    Debug.error('GRID', 'Error parsing date key:', { dateKey, error });
    return null;
  }
}

/**
 * aria-label 文字列から日付を抽出 (純粋関数)
 *
 * 対応形式:
 * - 日本語年あり: "2025年1月19日" → hasYear: true
 * - 日本語年なし: "11月 16日" / "11月16日" → 現在年で補完、hasYear: false
 * - 英語年あり: "January 19, 2025" / "19 January 2025" → hasYear: true
 * - 英語年なし: "January 19" / "19 January" → 現在年で補完、hasYear: false
 *
 * 【Phase B】hasYear フラグで「年情報を含むラベル」を区別。呼び出し側 (parseDateKey)
 * は hasYear: true を優先採用することで、年末年始週またぎバグを防ぐ。
 *
 * @param ariaLabel - aria-label の文字列
 * @returns 抽出結果、マッチしない場合 null
 */
export function extractDateFromAriaLabel(ariaLabel: string): DateExtractResult | null {
  try {
    Debug.log('GRID', `  🔍 Extracting date from aria-label: "${ariaLabel}"`);

    // 日本語形式 1: "2025年1月19日" (年あり)
    const jaMatchWithYear = ariaLabel.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
    if (jaMatchWithYear) {
      const year = parseInt(jaMatchWithYear[1], 10);
      const month = parseInt(jaMatchWithYear[2], 10) - 1;
      const day = parseInt(jaMatchWithYear[3], 10);
      Debug.log('GRID', `  ✅ Matched Japanese format with year: ${year}-${month + 1}-${day}`);
      return { date: new Date(year, month, day), hasYear: true };
    }

    // 英語形式 1a: "January 19, 2025" / "January 19 2025" (月 + 日 + 年)
    const enMatchMonthDayYear = ariaLabel.match(/(\w+)\s+(\d{1,2}),?\s+(\d{4})/);
    if (enMatchMonthDayYear) {
      const monthStr = enMatchMonthDayYear[1];
      const day = parseInt(enMatchMonthDayYear[2], 10);
      const year = parseInt(enMatchMonthDayYear[3], 10);
      const monthIndex = new Date(`${monthStr} 1, 2000`).getMonth();
      if (!isNaN(monthIndex)) {
        Debug.log('GRID', `  ✅ Matched English format (month day, year): ${year}-${monthIndex + 1}-${day}`);
        return { date: new Date(year, monthIndex, day), hasYear: true };
      }
    }

    // 英語形式 1b: "19 January 2025" (日 + 月 + 年)
    const enMatchDayMonthYear = ariaLabel.match(/(\d{1,2})\s+(\w+)\s+(\d{4})/);
    if (enMatchDayMonthYear) {
      const day = parseInt(enMatchDayMonthYear[1], 10);
      const monthStr = enMatchDayMonthYear[2];
      const year = parseInt(enMatchDayMonthYear[3], 10);
      const monthIndex = new Date(`${monthStr} 1, 2000`).getMonth();
      if (!isNaN(monthIndex)) {
        Debug.log('GRID', `  ✅ Matched English format (day month year): ${year}-${monthIndex + 1}-${day}`);
        return { date: new Date(year, monthIndex, day), hasYear: true };
      }
    }

    // 日本語形式 2: "11月 16日" / "11月16日" (年なし)
    const jaMatchNoYear = ariaLabel.match(/(\d{1,2})月\s*(\d{1,2})日/);
    if (jaMatchNoYear) {
      const month = parseInt(jaMatchNoYear[1], 10) - 1;
      const day = parseInt(jaMatchNoYear[2], 10);
      const currentYear = new Date().getFullYear();
      Debug.log('GRID', `  ✅ Matched Japanese format without year: ${currentYear}-${month + 1}-${day} (using current year)`);
      return { date: new Date(currentYear, month, day), hasYear: false };
    }

    // 英語形式 2: "January 19" / "19 January" (年なし)
    const enMatchNoYear = ariaLabel.match(/(\w+)\s+(\d{1,2})|(\d{1,2})\s+(\w+)/);
    if (enMatchNoYear) {
      const monthStr = enMatchNoYear[1] || enMatchNoYear[4];
      const day = parseInt(enMatchNoYear[2] || enMatchNoYear[3], 10);
      const currentYear = new Date().getFullYear();
      const monthIndex = new Date(`${monthStr} 1, 2000`).getMonth();
      Debug.log('GRID', `  ✅ Matched English format without year: ${currentYear}-${monthIndex + 1}-${day} (using current year)`);
      return { date: new Date(currentYear, monthIndex, day), hasYear: false };
    }

    Debug.log('GRID', `  ❌ No date pattern matched in aria-label`);
    return null;
  } catch (error) {
    Debug.error('GRID', `  ❌ Error extracting date:`, error);
    return null;
  }
}

/**
 * DOM 要素内から日付情報を探す
 *
 * @param element - 探索起点の要素
 * @returns 抽出結果、見つからない場合 null
 */
export function searchDateInDOM(element: HTMLElement): DateExtractResult | null {
  // data-date 属性 (例: "2026-05-18") は年情報あり
  const dataDate = element.getAttribute('data-date');
  if (dataDate && /^\d{4}-\d{2}-\d{2}$/.test(dataDate)) {
    const parts = dataDate.split('-');
    return {
      date: new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])),
      hasYear: true,
    };
  }

  // テキストコンテンツから日付を探す
  const textContent = element.textContent || '';
  return extractDateFromText(textContent);
}

/**
 * テキストから日付を抽出 (純粋関数)
 *
 * 対応形式:
 * - YYYY-MM-DD / YYYY/MM/DD → hasYear: true
 * - 日本語: "1月15日" / "1月 15日" → hasYear: false (現在年で補完)
 * - 英語: "Jan 15" / "January 15" → hasYear: false (現在年で補完)
 *
 * @param text - 解析対象テキスト
 * @returns 抽出結果、マッチしない場合 null
 */
export function extractDateFromText(text: string): DateExtractResult | null {
  if (!text) return null;

  // YYYY-MM-DD / YYYY/MM/DD 形式 (年情報あり)
  const isoMatch = text.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return {
      date: new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3])),
      hasYear: true,
    };
  }

  // 日本語形式: "1月15日" / "1月 15日" (年なし)
  const jaMatch = text.match(/(\d{1,2})月\s*(\d{1,2})日/);
  if (jaMatch) {
    const month = parseInt(jaMatch[1]) - 1;
    const day = parseInt(jaMatch[2]);
    const currentYear = new Date().getFullYear();
    return { date: new Date(currentYear, month, day), hasYear: false };
  }

  // 英語形式: "Jan 15" / "January 15" (年なし)
  const enMatch = text.match(/(\w{3,})\s+(\d{1,2})/);
  if (enMatch) {
    const monthStr = enMatch[1];
    const day = parseInt(enMatch[2]);
    const currentYear = new Date().getFullYear();

    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june',
                       'july', 'august', 'september', 'october', 'november', 'december'];
    const monthIndex = monthNames.findIndex(m => m.startsWith(monthStr.toLowerCase()));

    if (monthIndex >= 0) {
      return { date: new Date(currentYear, monthIndex, day), hasYear: false };
    }
  }

  return null;
}
