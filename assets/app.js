import { el, all, escape, api, notify, handle, lead, card, textInput, button,
  actions, values, profileForm, scorePreview, select, option, date, eventStatus, statusPill, table } from './core.js';
import { clearCharts, loadReports } from './reports.js';
import { loadLiveReports } from './live-reports.js';

const view = el('#view');
const gameInputAttrs = 'required inputmode="numeric" pattern="[0-9]{1,24}" maxlength="24" placeholder="100001"';
let navigationId = 0;

async function navigate() {
  const run = ++navigationId;
  const hash = location.hash.slice(1);
  const name = ['register', 'reports'].includes(hash) ? hash : 'live';
  el('#demo-notice').hidden = name === 'live';
  notify();
  all('[data-view]').forEach(link => {
    if (link.dataset.view === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  clearCharts();
  view.innerHTML = card('', '<p>Đang tải…</p>');
  try {
    const routes = { live: () => loadLiveReports(navigate), register: loadRegistration, reports: loadReports };
    const render = await routes[name]();
    if (run === navigationId) render(view);
  } catch (error) {
    if (run !== navigationId) return;
    view.innerHTML = card('', '<p>' + escape(error.message) + '</p>' +
      actions(button('Thử lại', 'id="retry"', true)));
    handle(el('#retry'), 'click', navigate);
  }
}

async function loadRegistration() {
  const { events, metrics } = await api('home');
  events.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const options = () => option('', 'Chỉ cập nhật hồ sơ mẫu') + events.filter(event =>
    ['Đang mở', 'Đã đủ chỗ'].includes(eventStatus(event))).map(event => option(event.id, event.name)).join('');
  const headers = ['Sự kiện', 'Trạng thái', 'Ngày tạo', 'Đã đăng ký'];
  const rows = items => table(headers, items.map(event => [
    escape(event.name), statusPill(event), escape(date(event.createdAt)),
    escape(event.count + (event.capacity ? ' / ' + event.capacity : ''))
  ]));
  return root => {
    root.innerHTML = lead('Đăng ký sự kiện', 'Dùng ID mẫu 100001 hoặc nhập ID mới để thử thao tác đăng ký.') +
      '<div class="stack">' + card('Tra cứu ID game', '<form id="lookup" class="row end"><div class="grow">' +
      textInput('ID game', 'gameId', '', gameInputAttrs) + '</div>' + button('Tiếp tục') + '</form>') +
      '<div id="registration-form" hidden></div>' +
      card('Sự kiện mẫu', '<div id="event-rows">' + rows(events) + '</div>') + '</div>';
    const lookup = el('#lookup', root);
    const container = el('#registration-form', root);
    lookup.elements.gameId.addEventListener('input', () => { container.hidden = true; });
    handle(lookup, 'submit', async () => {
      const gameId = lookup.elements.gameId.value.trim();
      const { player } = await api('lookup', { gameId });
      if (lookup.elements.gameId.value.trim() !== gameId) return;
      container.hidden = false;
      container.innerHTML = card('Hồ sơ ID ' + gameId, '<form class="stack">' +
        select('Sự kiện', 'eventId', options()) + profileForm(metrics, player || {}) +
        '<div>' + button('Lưu thử') + '</div></form>');
      const form = el('form', container);
      if (!player && form.elements.eventId.options.length > 1) form.elements.eventId.selectedIndex = 1;
      scorePreview(form, metrics);
      handle(form, 'submit', async () => {
        const { eventId, ...profile } = values(form);
        const result = await api('submit', { gameId, eventId, profile });
        const { events: current } = await api('home');
        const byId = new Map(current.map(event => [event.id, event]));
        events.forEach(event => Object.assign(event, byId.get(event.id)));
        el('#event-rows', root).innerHTML = rows(events);
        container.hidden = true;
        notify(result.registered ? 'Đã ghi nhận đăng ký thử trong phiên này.' : 'Đã cập nhật hồ sơ mẫu trong phiên này.');
      });
      form.elements.game_name.focus();
    });
  };
}

window.addEventListener('hashchange', navigate);
navigate();
