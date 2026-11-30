export { api } from './demo-api.js';

export const labels = {
  reports: 'Báo cáo', members: 'Thành viên', events: 'Sự kiện',
  scores: 'Cài đặt điểm', fund: 'Quản lý quỹ', accounts: 'Tài khoản và quyền'
};

export const el = (selector, parent = document) => parent.querySelector(selector);
export const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
export const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
export const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

export function date(value, includeTime = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return (includeTime ? timeFormat : dateFormat).format(new Date(value));
}

export function localTimestamp(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16);
}

export function dateKey(value) {
  return localTimestamp(value).slice(0, 10);
}

export function textInput(label, name, value = '', attrs = '', type = 'text') {
  return '<label class="field">' + escape(label) + '<input type="' + type +
    '" name="' + name + '" value="' + escape(value) + '" ' + attrs + '></label>';
}

export function textarea(label, name, value = '', attrs = '') {
  return '<label class="field">' + escape(label) + '<textarea rows="2" name="' + name + '" ' + attrs +
    '>' + escape(value) + '</textarea></label>';
}

export function option(value, label, selected = false) {
  return '<option value="' + escape(value) + '"' + (selected ? ' selected' : '') + '>' + escape(label) + '</option>';
}

export function select(label, name, options) {
  return '<label class="field">' + escape(label) + '<select name="' + name + '">' + options + '</select></label>';
}

export function check(label, name, checked) {
  return '<label class="check"><input type="checkbox" name="' + name + '"' +
    (checked ? ' checked' : '') + '>' + escape(label) + '</label>';
}

export const button = (text, attrs = '', secondary = false) =>
  '<button class="button' + (secondary ? ' secondary' : '') + '" ' + attrs + '>' + escape(text) + '</button>';
export const fields = content => '<div class="form-grid">' + content + '</div>';
export const actions = content => '<div class="row actions">' + content + '</div>';
export const lead = (title, detail = '', action = '') => '<div class="page-lead"><div><h1>' +
  escape(title) + '</h1>' + (detail ? '<p>' + escape(detail) + '</p>' : '') + '</div>' + action + '</div>';
export const card = (title, content, detail = '') => '<section class="card">' +
  (title ? '<div class="section-head"><h2>' + escape(title) + '</h2>' +
    (detail ? '<p>' + escape(detail) + '</p>' : '') + '</div>' : '') + content + '</section>';
export const tile = (label, value, primary = false) => '<div class="metric' + (primary ? ' primary' : '') +
  '"><span>' + escape(label) + '</span><strong>' + escape(value) + '</strong></div>';

export function table(headers, rows, empty = 'Chưa có dữ liệu.') {
  const headings = headers.map(text => '<th scope="col">' + escape(text) + '</th>').join('');
  const body = rows.length ? rows.map(row => '<tr>' +
    row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') :
    '<tr><td colspan="' + headers.length + '">' + escape(empty) + '</td></tr>';
  return '<div class="table-scroll" tabindex="0"><table><thead><tr>' + headings +
    '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

export const values = form => Object.fromEntries(new FormData(form));
export const operationId = () => [...crypto.getRandomValues(new Uint8Array(16))]
  .map(value => value.toString(16).padStart(2, '0')).join('');

export function notify(message = '', error = false) {
  const notice = el('#notice');
  notice.className = message ? 'notice' + (error ? ' error' : '') : '';
  notice.textContent = message;
}

export function handle(target, type, run) {
  target.addEventListener(type, async event => {
    event.preventDefault();
    if (target.dataset.busy) return;
    const buttons = target.matches('button') ? [target] : all('button', target);
    const previous = buttons.map(button => button.disabled);
    target.dataset.busy = 'true';
    buttons.forEach(button => { button.disabled = true; });
    notify();
    try {
      await run(event);
    } catch (error) {
      notify(error.message || 'Có lỗi xảy ra.', true);
    } finally {
      delete target.dataset.busy;
      buttons.forEach((button, index) => { button.disabled = previous[index]; });
    }
  });
}

export function profileForm(metrics, player = {}) {
  const metricInputs = Object.entries(metrics).map(([key, metric]) => textInput(
    metric.label + (metric.unit ? ' (' + metric.unit + ')' : ''), key, player[key] ?? 0,
    'required min="0" max="1000000000" step="1"', 'number')).join('');
  return textInput('Tên trong game', 'game_name', player.game_name, 'required maxlength="100"') +
    '<fieldset><legend>Chỉ số chiến lực</legend>' + fields(metricInputs) + '</fieldset>' +
    '<output class="score-preview" aria-live="polite"></output>';
}

export function scorePreview(form, metrics) {
  const update = () => {
    const sum = Object.entries(metrics).reduce((total, [key, metric]) =>
      total + (Number(form.elements[key].value) || 0) * metric.weight, 0);
    el('output', form).textContent = 'Điểm chiến lực dự kiến · ' + number.format(sum);
  };
  form.addEventListener('input', update);
  update();
}

export function eventStatus(event) {
  if (!event.open) return 'Đã đóng';
  if (event.deadline && Date.parse(event.deadline) <= Date.now()) return 'Hết hạn';
  if (event.capacity && event.count >= event.capacity) return 'Đã đủ chỗ';
  return 'Đang mở';
}
export function statusPill(event) {
  const value = eventStatus(event);
  return '<span class="pill' + (value === 'Đang mở' ? '' : ' closed') + '">' + value + '</span>';
}

