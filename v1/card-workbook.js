(function () {
  'use strict';
  const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationship = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const elements = (element, name) => [...element.getElementsByTagNameNS(spreadsheet, name)];
  const xmlText = element => elements(element, 't').map(node => node.textContent).join('');
  const normalized = value => value.trim().toLocaleLowerCase('vi').normalize('NFC');
  const maxXml = 4 * 1024 * 1024;

  async function openWorkbook(file) {
    if (!/\.xlsx$/i.test(file.name) || file.size > maxXml) throw Error('Chọn tệp .xlsx tối đa 4 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const u32 = offset => view.getUint32(offset, true);
    const u16 = offset => view.getUint16(offset, true);
    let end = bytes.length - 22;
    while (end >= Math.max(0, bytes.length - 65557) && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u32(end) !== 0x06054b50) throw Error('Tệp Excel không hợp lệ.');
    const utf8 = new TextDecoder();
    const entries = new Map();
    let position = u32(end + 16);
    for (let index = 0; index < u16(end + 10); index++) {
      if (u32(position) !== 0x02014b50) throw Error('Tệp Excel không hợp lệ.');
      const nameLength = u16(position + 28);
      const name = utf8.decode(bytes.subarray(position + 46, position + 46 + nameLength));
      entries.set(name, {
        method: u16(position + 10), size: u32(position + 20),
        expanded: u32(position + 24), offset: u32(position + 42)
      });
      position += 46 + nameLength + u16(position + 30) + u16(position + 32);
    }
    return async name => {
      const entry = entries.get(name);
      if (!entry) return null;
      const { method, size, expanded, offset } = entry;
      if (expanded > maxXml || u32(offset) !== 0x04034b50) throw Error('Trang tính vượt giới hạn đọc hoặc không hợp lệ.');
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
      if (start + size > bytes.length || ![0, 8].includes(method)) throw Error('Tệp Excel không hợp lệ.');
      let contents = bytes.subarray(start, start + size);
      if (method === 8) {
        const reader = new Blob([contents]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = new Uint8Array(expanded);
        let written = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (written + value.length > chunks.length) throw Error('Kích thước trang tính không hợp lệ.');
            chunks.set(value, written);
            written += value.length;
          }
        } finally { await reader.cancel().catch(() => {}); }
        contents = chunks.subarray(0, written);
      }
      const source = utf8.decode(contents);
      if (contents.length !== expanded || /<!DOCTYPE/i.test(source)) throw Error('Nội dung Excel không hợp lệ.');
      const document = new DOMParser().parseFromString(source, 'application/xml');
      if (document.getElementsByTagName('parsererror').length) throw Error('Không đọc được trang tính.');
      return document;
    };
  }

  function expiryDate(value, date1904) {
    if (/^\d{1,5}$/.test(value)) {
      const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      value = new Date(epoch + Number(value) * 86400000).toISOString().slice(0, 10);
    }
    const vietnamese = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (vietnamese) value = vietnamese[3] + '-' + vietnamese[2].padStart(2, '0') + '-' + vietnamese[1].padStart(2, '0');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const day = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== value) return null;
    return new Date(+day + 17 * 3600000);
  }

  async function read(file) {
    const load = await openWorkbook(file);
    const [book, refs, strings] = await Promise.all([
      load('xl/workbook.xml'), load('xl/_rels/workbook.xml.rels'), load('xl/sharedStrings.xml')
    ]);
    if (!book || !refs) throw Error('Không đọc được cấu trúc tệp Excel.');
    const relations = [...refs.getElementsByTagNameNS('*', 'Relationship')];
    const texts = strings ? elements(strings, 'si').map(xmlText) : [];
    const date1904 = ['1', 'true'].includes(elements(book, 'workbookPr')[0]?.getAttribute('date1904'));
    async function sheet(name) {
      const tab = elements(book, 'sheet').find(node => normalized(node.getAttribute('name')) === name);
      if (!tab) return [];
      const relation = relations.find(node => node.getAttribute('Id') === tab.getAttributeNS(relationship, 'id'));
      const target = relation?.getAttribute('Target');
      const safePath = target && new URL(target, 'https://workbook.invalid/xl/workbook.xml');
      if (!safePath || safePath.origin !== 'https://workbook.invalid' || !safePath.pathname.startsWith('/xl/worksheets/')) throw Error('Không nhận dạng được trang tính ' + name + '.');
      const xml = await load(safePath.pathname.slice(1));
      if (!xml) throw Error('Không mở được trang tính ' + name + '.');
      return elements(xml, 'row').map(row => ({
        line: Number(row.getAttribute('r')),
        cells: new Map(elements(row, 'c').map(cell => {
          const value = elements(cell, 'v')[0]?.textContent ?? '';
          const type = cell.getAttribute('t');
          const text = type === 's' ? texts[Number(value)] : type === 'inlineStr' ? xmlText(cell) : value;
          return [cell.getAttribute('r').replace(/\d/g, ''), (text ?? '').trim()];
        }))
      }));
    }
    const [cardRows, codeRows] = await Promise.all([sheet('thẻ'), sheet('code')]);
    const cards = [], codes = [];
    const usedCodes = new Set(), usedSerials = new Set();
    if (cardRows.length) {
      const keys = ['mã code', 'số serial', 'mệnh giá', 'hạn sử dụng'];
      const start = cardRows.findIndex(row => keys.every(key => [...row.cells.values()].some(value => normalized(value) === key)));
      if (start < 0) throw Error('Trang Thẻ cần các cột Mã Code, Số Serial, Mệnh giá và Hạn sử dụng.');
      const columns = new Map([...cardRows[start].cells].map(([column, value]) => [normalized(value), column]));
      for (const row of cardRows.slice(start + 1)) {
        const [code, serial, amount, expiry] = keys.map(key => row.cells.get(columns.get(key)) || '');
        if (![code, serial, amount, expiry].some(Boolean)) continue;
        const value = /^(?:\d+|\d{1,3}(?:[., ]\d{3})+)$/.test(amount) ? Number(amount.replace(/[., ]/g, '')) : 0;
        const expiresAt = expiryDate(expiry, date1904);
        if (!code || !serial || code.length > 100 || serial.length > 100 || !(value > 0 && value <= 1000000000) || !expiresAt) {
          throw Error('Dòng ' + row.line + ' trong trang Thẻ có dữ liệu thiếu hoặc sai định dạng.');
        }
        if (usedCodes.has(code) || usedSerials.has(serial.toUpperCase())) throw Error('Dòng ' + row.line + ' trong trang Thẻ bị trùng Code hoặc Serial.');
        usedCodes.add(code);
        usedSerials.add(serial.toUpperCase());
        cards.push({ code, serial, value, expiresAt });
      }
    }
    for (const row of codeRows) {
      const code = row.cells.get('A');
      if (!code || ['code', 'mã code'].includes(normalized(code))) continue;
      if (code.length > 150) throw Error('Dòng ' + row.line + ' trong trang Code vượt 150 ký tự.');
      if (!codes.includes(code)) codes.push(code);
    }
    if (!cards.length && !codes.length) throw Error('Tệp không có dữ liệu trong trang Thẻ hoặc Code.');
    if (cards.length > 1000 || codes.length > 1000) throw Error('Mỗi lần nhập tối đa 1.000 thẻ và 1.000 code.');
    return { cards, codes };
  }

  window.AEVNCardWorkbook = { read };
})();
