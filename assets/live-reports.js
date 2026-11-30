import { el, escape, number, date, button, actions, card, lead, tile, table, handle } from './core.js';

const database = 'https://data-aevn-default-rtdb.firebaseio.com';

async function readPublic(path) {
  const response = await fetch(database + path, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Không tải được dữ liệu công khai từ Firebase.');
  return response.json();
}

async function loadSummary() {
  const data = await readPublic('/aevnPublicSummary.json');
  if (!data || !['members', 'events', 'registrations'].every(key =>
    Number.isSafeInteger(data[key]) && data[key] >= 0) || !Number.isFinite(Date.parse(data.capturedAt))) {
    throw new Error('Chưa có số liệu tổng hợp của Firebase.');
  }
  return data;
}

function gameName(value) {
  const name = typeof value === 'string' ? value.trim().slice(0, 120) : '';
  const hasContact = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(name) ||
    /(?:\+?84|0)(?:[ .()-]?\d){9,10}(?!\d)/.test(name);
  return name && !hasContact ? name : 'Thành viên';
}

function points(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const score = Number(String(value).replace(',', '.'));
  return Number.isFinite(score) ? score : null;
}

async function readMember(id) {
  const path = '/players/' + encodeURIComponent(id);
  const [name, rawScore] = await Promise.all([
    readPublic(path + '/game_name.json'),
    readPublic(path + '/total_score.json')
  ]);
  return name === null && rawScore === null ? null : { id, name: gameName(name), score: points(rawScore) };
}

async function loadMembers() {
  const index = await readPublic('/players.json?shallow=true');
  const ids = index && typeof index === 'object' ? Object.keys(index).filter(id => /^[0-9]{1,24}$/.test(id)) : [];
  const rows = [];
  for (let start = 0; start < ids.length; start += 8) {
    const batch = await Promise.all(ids.slice(start, start + 8).map(readMember));
    rows.push(...batch.filter(Boolean));
  }
  return rows.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.id.localeCompare(b.id));
}

export async function loadLiveReports(refresh) {
  const [data, members] = await Promise.all([loadSummary(), loadMembers()]);
  return root => {
    root.innerHTML = lead('Tổng quan quân đoàn', 'Số liệu tổng hợp và điểm chiến lực từ Firebase.',
      button('Tải lại', 'id="refresh-live"', true)) + '<div class="stack">' +
      '<div class="metrics">' + tile('Thành viên', number.format(data.members), true) +
      tile('Sự kiện', number.format(data.events)) +
      tile('Lượt đăng ký', number.format(data.registrations)) + '</div>' +
      card('Bảng xếp hạng thành viên', table(['Hạng', 'Tên trong game', 'ID game', 'Tổng điểm'],
        members.map(({id, name, score}, index) => [
          index + 1, name, id, score === null ? '—' : number.format(score)
        ].map(escape))), 'Điểm đã lưu trên Firebase được lấy lại mỗi lần mở trang hoặc bấm Tải lại.') +
      card('Thời điểm chốt số liệu tổng hợp', '<p>' + escape(date(data.capturedAt, true)) + ' (giờ Việt Nam)</p>' +
        actions('<p>Ba số tổng ở đầu trang thuộc lần chốt gần nhất.</p>')) + '</div>';
    handle(el('#refresh-live', root), 'click', refresh);
  };
}
