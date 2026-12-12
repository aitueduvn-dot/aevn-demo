(function () {
  'use strict';
  const root = service => service.db.collection('aevnV1Shared').doc('v1');
  const server = { source: 'server' };
  const promoStatus = { available: 'Chưa sử dụng', used: 'Đã sử dụng', expired: 'Code quá hạn' };
  const amount = value => value.toLocaleString('vi-VN') + ' ₫';
  const expiry = stamp => stamp == null ? 'Chưa nhập' : new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
  }).format(new Date(stamp.toMillis() - 1));

  const cardTypes = { voin: 'Voin', scoin: 'Scoin' };
  const denominations = [50000, 100000, 200000, 500000];
  const typeSelect = required => '<label class="field">Loại thẻ<select name="cardType"'+(required?' required':'')+
    '><option value="">Chọn loại thẻ</option><option value="voin">Voin</option><option value="scoin">Scoin</option></select></label>';
  const isExpired = (stamp, now) => stamp != null && stamp.toMillis() <= now;

  function parsePastedCard(text) {
    const code = text.match(/^\s*(?:mã thẻ|mã code)\s*:\s*([a-z0-9-]{1,100})[ \t]*\\?[ \t]*$/gim);
    const serial = text.match(/^\s*(?:số\s+)?serial\s*:\s*([a-z0-9-]{1,100})[ \t]*\\?[ \t]*$/gim);
    if (code?.length !== 1 || serial?.length !== 1) {
      throw Error('Dán đúng một thẻ với hai dòng Mã thẻ và Serial.');
    }
    return {
      code: code[0].split(':')[1].trim().replace(/\\$/, '').trim(),
      serial: serial[0].split(':')[1].trim().replace(/\\$/, '').trim()
    };
  }

  const dayInVietnam = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const issuedTimeInVietnam = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const username = email => email.replace(/@data-aevn[.]firebaseapp[.]com$/i, '');
  const statusLabels = { used: 'Đã sử dụng', stock: 'Tồn kho', expired: 'Hết hạn' };

  function listStatus(record, now) {
    if (record.status === 'issued') return 'used';
    if (record.status === 'expired' || isExpired(record.expiresAt, now)) return 'expired';
    return 'stock';
  }

  async function fingerprint(value) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function importCard(service, record) {
    const base = root(service);
    const id = String(record.value);
    const stock = base.collection('cardStock').doc(id);
    const card = base.collection('cards').doc();
    const keys = await Promise.all([
      fingerprint('card:' + record.code),
      fingerprint('serial:' + record.serial.toUpperCase())
    ]);
    const refs = keys.map(key => base.collection('cardKeys').doc(key));
    return service.db.runTransaction(async tx => {
      const [inventory, ...known] = await Promise.all([stock, ...refs].map(ref => tx.get(ref)));
      if (known.some(snapshot => snapshot.exists)) return false;
      const queue = inventory.data()?.queue ?? [];
      if (queue.length >= 2000) throw Error('Kho mệnh giá ' + amount(record.value) + ' đã đạt 2.000 thẻ chờ xử lý.');
      const expiresAt = record.expiresAt ? service.timestamp.fromDate(record.expiresAt) : null;
      tx.set(card, { ...record, expiresAt, stock: id, status: 'pending', importedAt: service.value.serverTimestamp() });
      refs.forEach(ref => tx.set(ref, { cardId: card.id }));
      tx.set(stock, { value: record.value, queue: [...queue, { id: card.id, expiresAt }] });
      return true;
    });
  }

  async function importCode(service, code) {
    const ref = root(service).collection('promoCodes').doc(await fingerprint(code));
    return service.db.runTransaction(async tx => {
      if ((await tx.get(ref)).exists) return false;
      tx.set(ref, { code, importedAt: service.value.serverTimestamp() });
      return true;
    });
  }

  async function issueCard(service, uid, stockId) {
    const base = root(service);
    const stock = base.collection('cardStock').doc(stockId);
    const latest = base.collection('latestCards').doc(uid);
    let result;
    do {
      result = await service.db.runTransaction(async tx => {
        const queue = (await tx.get(stock)).data()?.queue ?? [];
        if (!queue.length) return 'empty';
        const [head, ...remaining] = queue;
        const card = base.collection('cards').doc(head.id);
        const expired = isExpired(head.expiresAt, Date.now());
        tx.update(stock, { queue: remaining });
        if (expired) {
          tx.update(card, { status: 'expired' });
          return 'expired';
        }
        tx.update(card, { status: 'issued', issuedBy: uid, issuedAt: service.value.serverTimestamp() });
        tx.set(latest, { cardId: card.id });
        return 'issued';
      });
    } while (result === 'expired');
    return result === 'issued';
  }

  async function loadVault(service, uid, level) {
    const base = root(service);
    const cardsRef = base.collection('cards');
    const cardQuery = level === 1 ? cardsRef.orderBy('importedAt') :
      cardsRef.where('issuedBy', '==', uid).where('status', '==', 'issued');
    const [stock, codes, latest, cards, owners] = await Promise.all([
      base.collection('cardStock').get(server),
      base.collection('promoCodes').orderBy('importedAt').get(server),
      base.collection('latestCards').doc(uid).get(server),
      cardQuery.get(server),
      level === 1 ? service.owners.get(server) : null
    ]);
    const issuerNames = new Map();
    for (const owner of owners?.docs ?? []) {
      const email = owner.data().email;
      if (typeof email === 'string' && email) issuerNames.set(owner.id, username(email));
    }
    const currentEmail = service.auth.currentUser?.email;
    if (service.auth.currentUser?.uid === uid && currentEmail) issuerNames.set(uid, username(currentEmail));
    const lastId = latest.data()?.cardId;
    const last = lastId ? (await base.collection('cards').doc(lastId).get(server)).data() : null;
    return {
      stock: stock.docs.map(doc => ({ id: doc.id, ...doc.data() })).sort((a, b) => a.value - b.value),
      cards: cards.docs.map(doc => doc.data()),
      codes: codes.docs.map(doc => ({ ref: doc.ref, status: 'available', ...doc.data() })),
      last, issuerNames
    };
  }

  window.AEVNCardVault = function ({ service, uid, level, data, view, heading, card, table, escape,
    input, btn, link, actions, confirmAction, notice, route }) {
    const { stock, cards, codes, last, issuerNames } = data;
    const issuedAt = record => record.issuedAt?.toMillis();
    const issuedTime = record => Number.isFinite(issuedAt(record))
      ? issuedTimeInVietnam.format(issuedAt(record)) : '—';
    const issuedUser = record => escape(issuerNames.get(record.issuedBy) || record.issuedBy || '—');
    const issuedByValue = new Map();
    for (const record of cards) {
      if (record.status === 'issued') issuedByValue.set(record.value, (issuedByValue.get(record.value) || 0) + 1);
    }
    const now = Date.now();
    const report = stock.map(row => ({ ...row, remaining: row.queue.filter(entry => !isExpired(entry.expiresAt, now)).length }));
    const options = report.filter(row => row.remaining > 0).map(row =>
      '<option value="' + escape(row.id) + '">' + amount(row.value) + ' · ' + row.remaining + ' thẻ</option>').join('');
    const cardText = record => 'Mã Code: ' + record.code + '\nSố Serial: ' + record.serial;
    const ownHistory = level === 2
      ? [...cards].sort((a, b) => (issuedAt(b) ?? 0) - (issuedAt(a) ?? 0))
      : [];
    const reportRows = report.map(row => [amount(row.value), row.remaining,
      ...(level === 1 ? [issuedByValue.get(row.value) || 0] : [])]);
    view.innerHTML = heading('Quản lý thẻ và code', '', link('Về Cài đặt', '#settings', 'alt')) + '<div class="stack">' +
      card('Báo cáo theo mệnh giá', table(['Mệnh giá', 'Tồn có thể xuất', ...(level === 1 ? ['Đã xuất'] : [])], reportRows, 'Chưa có thẻ trong kho.')) +
      card('Xuất thẻ', (options ? '<form id="issue-card"><label class="field">Mệnh giá<select name="stock">' +
        options + '</select></label>' + actions(btn('Xuất 1 thẻ')) + '</form>' : '<p class="empty">Chưa có thẻ để xuất.</p>') +
        (last ? '<div class="actions"><strong>Thẻ vừa xuất của bạn</strong><p>' + escape(amount(last.value)) +
          ' · ' + escape(cardTypes[last.cardType] || 'Chưa rõ loại') + ' · Hạn ' + escape(expiry(last.expiresAt)) + '</p><p><code>' + escape(last.code) + '</code><br><code>' +
          escape(last.serial) + '</code></p>' + btn('Copy Mã Code và Số Serial', 'type="button" id="copy-latest-card"', 'alt') + '</div>' : '')) +
      (level === 1 ? card('Cập nhật từ Excel', '<form id="import-card-file">' +
        input('Tệp Excel có trang Thẻ hoặc Code', 'file', '', 'required accept=".xlsx"', 'file') +
        typeSelect(false) + actions(btn('Kiểm tra và nhập')) + '</form>',
        'Loại thẻ áp dụng cho toàn bộ thẻ trong lần nhập. Code hoặc Serial đã nhập được bỏ qua.') +
        card('Nhập thẻ bằng cách dán', '<form id="paste-card-form">'+
          '<label class="field">Nội dung thẻ<textarea name="pasted" rows="3" required maxlength="500" '+
          'placeholder="Mã thẻ: …&#10;Serial: …"></textarea></label>'+
          btn('Dán code','type="button" id="paste-card-text"','alt')+
          typeSelect(true)+'<label class="field">Mệnh giá<select name="denomination" required><option value="">Chọn mệnh giá</option>'+
          denominations.map(value=>'<option value="'+value+'">'+amount(value)+'</option>').join('')+'</select></label>'+
          input('Hạn sử dụng (tùy chọn)','expiry','','','date')+
          actions(btn('Lưu thẻ'))+'</form>') +
        card('Danh sách thẻ', '<div class="fields" id="card-list-filters">'+
          '<label class="field">Tình trạng<select name="status"><option value="all">Tất cả</option>'+
          '<option value="used">Đã sử dụng</option><option value="stock">Tồn kho</option></select></label>'+
          input('Nhập từ ngày','from','','','date')+
          input('Nhập đến ngày','to','','','date')+
          '</div><div id="filtered-cards" class="actions"></div>',
          'Bộ lọc tính theo ngày nhập kho. “Đã sử dụng” là thẻ đã xuất khỏi kho.') :
        card('Thẻ bạn đã xuất', table(['STT', 'Mã Code', 'Số Serial', 'Loại thẻ', 'Mệnh giá', 'Hạn sử dụng', 'Người xuất', 'Thời gian xuất', 'Sao chép'],
          ownHistory.map((record, index) => [index + 1, escape(record.code), escape(record.serial), cardTypes[record.cardType] || '—',
            amount(record.value), expiry(record.expiresAt), issuedUser(record), issuedTime(record),
            btn('Copy Code và Serial', 'type="button" data-copy-issued="' + index + '"', 'alt small')]),
          'Bạn chưa xuất thẻ nào.'))) +
      card('Danh sách Code', table(['STT', 'Mã Code', 'Tình trạng', 'Sao chép'], codes.map((record, index) =>
        [index + 1, escape(record.code), promoStatus[record.status], record.status === 'available'
          ? btn('Copy mã', 'type="button" data-copy-promo="' + index + '"', 'alt small')
          : '—']), 'Chưa có Code.')) + '</div>' +
      '<dialog id="promo-confirm" aria-labelledby="promo-confirm-title"><form method="dialog">' +
      '<h2 id="promo-confirm-title">Cập nhật tình trạng code</h2><p id="promo-confirm-text">Chọn tình trạng của mã này.</p>' +
      '<div class="row actions"><button class="btn alt" value="cancel" autofocus>Đóng</button>' +
      '<button class="btn" value="used">Đã sử dụng</button>' +
      '<button class="btn alt" value="expired">Code quá hạn</button></div></form></dialog>';

    const filterPanel = view.querySelector('#card-list-filters');
    if (filterPanel) {
      const status = filterPanel.querySelector('[name="status"]');
      const from = filterPanel.querySelector('[name="from"]');
      const to = filterPanel.querySelector('[name="to"]');
      const results = view.querySelector('#filtered-cards');
      const entries = cards.map(record => ({
        record, day: dayInVietnam.format(record.importedAt.toMillis()), status: listStatus(record, now)
      }));
      const today = dayInVietnam.format(now);
      from.value = entries.find(entry=>entry.status === 'stock')?.day ?? entries[0]?.day ?? today;
      to.value = today;

      function showMatchingCards() {
        const invalidRange = from.value && to.value && from.value > to.value;
        const matches = invalidRange ? [] : entries.filter(entry =>
          (status.value === 'all' || entry.status === status.value) &&
          (!from.value || entry.day >= from.value) &&
          (!to.value || entry.day <= to.value)
        );
        results.innerHTML = table(['STT', 'Mã Code', 'Số Serial', 'Loại thẻ', 'Mệnh giá', 'Ngày nhập', 'Hạn sử dụng', 'Tình trạng', 'Người xuất', 'Thời gian xuất'],
          matches.map(({record, day, status}, index) => [
            index + 1, escape(record.code), escape(record.serial), cardTypes[record.cardType] || '—',
            amount(record.value), day.split('-').reverse().join('/'), expiry(record.expiresAt), statusLabels[status],
            issuedUser(record), issuedTime(record)
          ]),
          invalidRange ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.' : 'Không có thẻ phù hợp với bộ lọc.');
      }
      filterPanel.addEventListener('input', showMatchingCards);
      showMatchingCards();
    }

    async function copy(value) {
      try {
        await navigator.clipboard.writeText(value);
        notice('Đã sao chép.');
        return true;
      } catch {
        notice('Trình duyệt chưa cho phép sao chép. Có thể chọn và sao chép nội dung đang hiển thị.', true);
        return false;
      }
    }
    view.querySelector('#copy-latest-card')?.addEventListener('click', () => copy(cardText(last)));
    for (const button of view.querySelectorAll('[data-copy-issued]')) {
      button.onclick = () => copy(cardText(ownHistory[Number(button.dataset.copyIssued)]));
    }
    const promoDialog = view.querySelector('#promo-confirm');
    const promoMessage = promoDialog.querySelector('#promo-confirm-text');
    for (const button of view.querySelectorAll('[data-copy-promo]')) {
      button.onclick = async () => {
        const record = codes[Number(button.dataset.copyPromo)];
        const copied = copy(record.code);
        promoDialog.returnValue = 'cancel';
        promoMessage.textContent = 'Chọn tình trạng của mã này.';
        promoDialog.showModal();
        const status = await new Promise(resolve => {
          promoDialog.addEventListener('close', () => resolve(promoDialog.returnValue), { once: true });
          void copied.then(success => {
            if (promoDialog.open && !success) promoMessage.textContent = 'Chưa sao chép được mã. Bạn vẫn có thể cập nhật tình trạng.';
          });
        });
        if (!['used', 'expired'].includes(status)) return;
        button.disabled = true;
        try {
          const saved = await service.db.runTransaction(async tx => {
            const snapshot = await tx.get(record.ref);
            if (!snapshot.exists || (snapshot.data().status ?? 'available') !== 'available') return false;
            tx.update(record.ref, { status, updatedAt: service.value.serverTimestamp(), updatedBy: uid });
            return true;
          });
          if (button.isConnected) {
            route();
            notice(saved ? 'Đã cập nhật mã thành “' + promoStatus[status] + '”.' : 'Mã đã được cập nhật ở thiết bị khác.');
          }
        } catch {
          if (button.isConnected) notice('Chưa lưu được tình trạng mã. Vui lòng thử lại.', true);
        } finally { button.disabled = false; }
      };
    }
    const issue = view.querySelector('#issue-card');
    issue?.addEventListener('submit', async event => {
      event.preventDefault();
      const stockId = new FormData(issue).get('stock');
      const selected = report.find(row => row.id === stockId);
      const button = issue.querySelector('button');
      button.disabled = true;
      try {
        if (!selected || !await confirmAction('Xuất thẻ?', 'Xuất 1 thẻ mệnh giá ' + amount(selected.value) + ' theo thứ tự nhập kho.', 'Xuất thẻ', true)) return;
        const issued = await issueCard(service, uid, stockId);
        if (issue.isConnected) { route(); notice(issued ? 'Đã xuất 1 thẻ.' : 'Mệnh giá này đã hết thẻ.'); }
      } catch { if (issue.isConnected) notice('Chưa hoàn tất xuất thẻ. Mở lại màn hình để kiểm tra thẻ vừa xuất.', true); }
      finally { button.disabled = false; }
    });
    const pasteForm = view.querySelector('#paste-card-form');
    pasteForm?.querySelector('#paste-card-text').addEventListener('click', async () => {
      const box = pasteForm.elements.pasted;
      try {
        if (typeof navigator.clipboard?.readText !== 'function') throw Error();
        const text = await navigator.clipboard.readText();
        if (!text.trim()) throw Error();
        if (box.isConnected) { box.value = text; box.focus(); }
      } catch {
        if (box.isConnected) {
          box.focus();
          notice('Hãy dán nội dung đã sao chép vào ô Nội dung thẻ.');
        }
      }
    });
    pasteForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(pasteForm);
      const button = pasteForm.querySelector('button:not([type="button"])');
      button.disabled = true;
      try {
        const record = parsePastedCard(String(data.get('pasted')).normalize('NFC'));
        const cardType = data.get('cardType'), value = Number(data.get('denomination'));
        if (!Object.hasOwn(cardTypes, cardType) || !denominations.includes(value)) throw Error('Chọn loại thẻ và mệnh giá.');
        const day = String(data.get('expiry'));
        const expiresAt = day ? new Date(day + 'T17:00:00Z') : null;
        if (expiresAt && !Number.isFinite(+expiresAt)) throw Error('Hạn sử dụng chưa hợp lệ.');
        const saved = await importCard(service, { ...record, cardType, value, expiresAt });
        if (pasteForm.isConnected) {
          if (saved) route();
          notice(saved ? 'Đã lưu thẻ '+cardTypes[cardType]+' vào kho.' : 'Mã thẻ hoặc Serial đã có trong kho.', !saved);
        }
      } catch (error) {
        if (pasteForm.isConnected) notice(error.message, true);
      } finally { button.disabled = false; }
    });

    const importer = view.querySelector('#import-card-file');
    importer?.addEventListener('submit', async event => {
      event.preventDefault();
      const button = importer.querySelector('button');
      button.disabled = true;
      let addedCards = 0, addedCodes = 0, duplicates = 0;
      try {
        const data = new FormData(importer);
        const source = await window.AEVNCardWorkbook.read(data.get('file'));
        const cardType = data.get('cardType');
        if (source.cards.length && !Object.hasOwn(cardTypes, cardType)) throw Error('Chọn Voin hoặc Scoin trước khi nhập thẻ từ Excel.');
        if (!importer.isConnected || !await confirmAction('Nhập kho từ Excel?',
          'Tìm thấy ' + source.cards.length + ' thẻ và ' + source.codes.length + ' code trong tệp.', 'Nhập vào kho', true)) return;
        button.textContent = 'Đang nhập…';
        for (const entry of source.cards) {
          if (await importCard(service, { ...entry, cardType })) addedCards++;
          else duplicates++;
        }
        for (const code of source.codes) {
          if (await importCode(service, code)) addedCodes++;
          else duplicates++;
        }
        if (importer.isConnected) {
          route();
          notice('Đã nhập ' + addedCards + ' thẻ và ' + addedCodes + ' code. Bỏ qua ' + duplicates + ' mục trùng.');
        }
      } catch (error) {
        if (importer.isConnected) {
          if (addedCards || addedCodes) route();
          const progress = addedCards || addedCodes ? 'Đã lưu ' + addedCards + ' thẻ và ' + addedCodes + ' code. Có thể nhập lại tệp. ' : '';
          notice(progress + error.message, true);
        }
      } finally { button.disabled = false; button.textContent = 'Kiểm tra và nhập'; }
    });
  };

  window.AEVNCardVault.load = loadVault;
})();
