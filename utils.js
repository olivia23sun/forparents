// 不依賴 Firebase／DOM 的共用純函式（測試見 utils.test.js）
import { CITIES } from './location-data.js';

// ── 輸出安全 ──
const HTML_ESCAPES = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };

/** 任何放進 innerHTML 的資料都要先經過這裡 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
}

/** 只接受 http/https 連結，其他（例如 javascript:）回傳空字串 */
export function safeUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

// ── 地址 ──
/** 「台」「臺」視為相同（不改變字數，可安全用於位置計算） */
export function normalizeTai(text) {
  return String(text ?? '').replace(/台/g, '臺');
}

/** 從地址找出選單上的縣市與區；找不到的部分為空字串 */
export function parseAddress(address) {
  const text = normalizeTai(address);
  const city = Object.keys(CITIES).find(c => text.includes(normalizeTai(c))) || '';
  if (!city) return { city: '', district: '' };
  // 區名必須緊接在縣市後面，避免「安南區」被當成「南區」
  const rest = text.slice(text.indexOf(normalizeTai(city)) + city.length).trimStart();
  const district = CITIES[city].find(d => rest.startsWith(normalizeTai(d))) || '';
  return { city, district };
}

/** 編輯後的地址：選單沒有變動時保留原文，避免清掉無法辨識或較詳細的地址 */
export function buildAddress(original, city, district) {
  const before = parseAddress(original);
  if (original && before.city === city && before.district === district) return original;
  return city + district;
}

// ── 搜尋 ──
/** 以空白分隔的每個關鍵字都要出現在名稱、地址或標籤中 */
export function matchesSearch(item, keyword) {
  const terms = normalizeTai(keyword).toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = normalizeTai([item.name, item.address, ...(item.tags || [])].join('\n')).toLowerCase();
  return terms.every(t => text.includes(t));
}

// ── CSV 匯入 ──
/** 解析 CSV 為二維陣列，支援引號內的逗號、換行與 "" */
export function parseCSV(text) {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (quoted) throw new Error('CSV 有未結束的引號，請檢查檔案內容');
  row.push(cell.trim());
  rows.push(row);
  return rows.filter(r => r.some(Boolean));
}

/** CSV 文字 → [{ data: 要寫入的欄位, warning: 提醒文字 }] */
export function csvToPlaces(text) {
  const [head, ...lines] = parseCSV(text);
  const header = (head || []).map(h => h.toLowerCase());
  if (!header.includes('name')) throw new Error('找不到 name 欄位，請確認第一列是欄位標題');

  return lines.map(cols => {
    const get = key => cols[header.indexOf(key)] || '';
    // tags 在最後一欄又沒加引號時，多出來的欄位也是標籤
    const tagIdx = header.indexOf('tags');
    const tagText = tagIdx === header.length - 1 ? cols.slice(tagIdx).join(',') : get('tags');

    const rawAddress = get('city') + get('district');
    const { city, district } = parseAddress(rawAddress);
    let warning = '';
    if (rawAddress && !city) warning = '無法辨識縣市';
    else if (get('district') && !district) warning = '無法辨識區';

    return {
      data: {
        name: get('name'),
        address: warning ? rawAddress : city + district,
        image: get('image'),
        mapsUrl: get('mapsurl'),
        tags: [...new Set(tagText.split(/[,，]/).map(t => t.trim()).filter(Boolean))],
      },
      warning,
    };
  }).filter(r => r.data.name);
}

/** 更新同名地點時要寫入的欄位：CSV 留空或較不完整的內容不覆蓋舊資料 */
export function mergeImportRow(data, existing) {
  const result = Object.fromEntries(
    Object.entries(data).filter(([, v]) => (Array.isArray(v) ? v.length : v))
  );
  if (result.address && existing.address) {
    const next = parseAddress(result.address);
    const prev = parseAddress(existing.address);
    const lessDetailed = !next.city || (next.city === prev.city && (!next.district || next.district === prev.district));
    if (lessDetailed) delete result.address;
  }
  return result;
}
