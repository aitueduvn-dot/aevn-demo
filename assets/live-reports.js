import { el, escape, number, date, button, actions, card, lead, tile, handle } from './core.js';

const summaryUrl = 'https://data-aevn-default-rtdb.firebaseio.com/aevnPublicSummary.json';

export async function loadLiveReports(refresh) {
  const response = await fetch(summaryUrl, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Không tải được số liệu tổng hợp của Firebase.');
  const data = await response.json();
  if (!data || !['members', 'events', 'registrations'].every(key =>
    Number.isSafeInteger(data[key]) && data[key] >= 0) || !Number.isFinite(Date.parse(data.capturedAt))) {
    throw new Error('Chưa có số liệu tổng hợp của Firebase.');
  }
  return root => {
    root.innerHTML = lead('Tổng quan quân đoàn', 'Số liệu tổng hợp từ Firebase Realtime Database.',
      button('Tải lại', 'id="refresh-live"', true)) + '<div class="stack">' +
      '<div class="metrics">' + tile('Thành viên', number.format(data.members), true) +
      tile('Sự kiện', number.format(data.events)) +
      tile('Lượt đăng ký', number.format(data.registrations)) + '</div>' +
      card('Thời điểm chốt số liệu', '<p>' + escape(date(data.capturedAt, true)) + ' (giờ Việt Nam)</p>' +
        actions('<p>Báo cáo hiển thị lần tổng hợp gần nhất được lưu trên Firebase.</p>')) + '</div>';
    handle(el('#refresh-live', root), 'click', refresh);
  };
}
