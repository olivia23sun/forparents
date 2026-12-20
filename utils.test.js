import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from './location-data.js';
import { escapeHtml, safeUrl, parseAddress, buildAddress, matchesSearch, parseCSV, csvToPlaces, mergeImportRow } from './utils.js';

test('escapeHtml 過濾標籤與引號', () => {
  assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.equal(escapeHtml(undefined), '');
});

test('safeUrl 只允許 http/https', () => {
  assert.equal(safeUrl('https://maps.app.goo.gl/abc'), 'https://maps.app.goo.gl/abc');
  for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'abc', '', null]) {
    assert.equal(safeUrl(bad), '');
  }
});

test('parseAddress：所有縣市與區都能正確還原', () => {
  for (const [city, districts] of Object.entries(CITIES)) {
    assert.deepEqual(parseAddress(city), { city, district: '' });
    for (const district of districts) {
      assert.deepEqual(parseAddress(city + district), { city, district });
      assert.deepEqual(parseAddress((city + district).replace(/臺/g, '台')), { city, district });
    }
  }
});

test('parseAddress：安南區不是南區，並可處理詳細地址', () => {
  assert.deepEqual(parseAddress('臺南市安南區'), { city: '臺南市', district: '安南區' });
  assert.deepEqual(parseAddress('709台南市 安南區某路1號'), { city: '臺南市', district: '安南區' });
  assert.deepEqual(parseAddress('某個地方'), { city: '', district: '' });
});

test('buildAddress：沒改就保留原文，改了才重組', () => {
  assert.equal(buildAddress('台南市東區某路1號', '臺南市', '東區'), '台南市東區某路1號');
  assert.equal(buildAddress('某個地方', '', ''), '某個地方');
  assert.equal(buildAddress('臺南市東區', '臺南市', '北區'), '臺南市北區');
  assert.equal(buildAddress('臺南市東區', '', ''), '');
  assert.equal(buildAddress('', '臺南市', ''), '臺南市');
});

test('matchesSearch：台臺互通、多關鍵字、比對標籤', () => {
  const item = { name: 'Happy 公園', address: '臺南市東區', tags: ['沙坑'] };
  assert.ok(matchesSearch(item, '台南 沙坑'));
  assert.ok(matchesSearch(item, 'happy'));
  assert.ok(matchesSearch(item, '  '));
  assert.ok(!matchesSearch(item, '台南 溜滑梯'));
});

test('parseCSV：BOM、引號、逗號、換行', () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\r\n"x,""y""","1\n2"\r\n\r\n'), [['a', 'b'], ['x,"y"', '1\n2']]);
  assert.throws(() => parseCSV('a\n"x'), /引號/);
});

test('csvToPlaces：標籤完整、縣市統一、異常提醒', () => {
  const rows = csvToPlaces([
    'name,city,district,image,mapsUrl,tags',
    '甲,台南市,安南區,,https://a.b/,"兒童座椅,環境安靜"',
    '乙,台南市,,,,沙坑,遮陽',
    '丙,台南市,不存在區,,,',
    '丁,火星,,,,',
    ',台南市,,,,',
  ].join('\n'));
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], {
    data: { name: '甲', address: '臺南市安南區', image: '', mapsUrl: 'https://a.b/', tags: ['兒童座椅', '環境安靜'] },
    warning: '',
  });
  assert.deepEqual(rows[1].data.tags, ['沙坑', '遮陽']);
  assert.equal(rows[2].warning, '無法辨識區');
  assert.equal(rows[2].data.address, '台南市不存在區');
  assert.equal(rows[3].warning, '無法辨識縣市');
  assert.throws(() => csvToPlaces('名稱,city\n甲,台南市'), /name/);
  assert.throws(() => csvToPlaces(''), /name/);
});

test('mergeImportRow：空白或較不完整的內容不覆蓋舊資料', () => {
  const blank = { name: '甲', address: '', image: '', mapsUrl: '', tags: [] };
  assert.deepEqual(mergeImportRow(blank, { address: '臺南市東區' }), { name: '甲' });
  const withAddress = (address, existing) => mergeImportRow({ ...blank, address }, { address: existing }).address;
  assert.equal(withAddress('臺南市', '臺南市東區'), undefined);
  assert.equal(withAddress('臺南市東區', '台南市東區某路1號'), undefined);
  assert.equal(withAddress('臺南市北區', '臺南市東區'), '臺南市北區');
  assert.equal(withAddress('臺南市北區', ''), '臺南市北區');
});
