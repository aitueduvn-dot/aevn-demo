import { el, escape, number, money, date, dateKey, button, option, select, textInput,
  fields, lead, card, tile, table, handle, api } from './core.js';

let charts = [];
const colors = ['#853d30', '#a7823c', '#567b6d', '#645c8c', '#3f6e8e', '#a06851', '#768556'];

export function clearCharts() {
  charts.forEach(chart => chart.destroy());
  charts = [];
}

export function chart(selector, config) {
  const canvas = el(selector);
  if (!window.Chart) {
    canvas.replaceWith(Object.assign(document.createElement('p'), { textContent: 'Không tải được biểu đồ.' }));
    return;
  }
  charts = charts.filter(instance => {
    if (instance.canvas !== canvas) return true;
    instance.destroy();
    return false;
  });
  const { options = {}, ...rest } = config;
  charts.push(new Chart(canvas, {
    ...rest,
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, locale: 'vi-VN',
      ...options,
      plugins: {
        ...options.plugins,
        legend: {
          labels: { usePointStyle: true, color: '#50564e', padding: 15 },
          ...options.plugins?.legend
        }
      }
    }
  }));
}

export function chartCard(title, id, empty = false, height = null) {
  const content = empty ? '<p class="muted">Chưa có dữ liệu cho biểu đồ.</p>' :
    '<div class="chart"' + (height ? ' style="height:' + height + 'px"' : '') + '><canvas id="' + id +
    '" role="img" aria-label="' + escape(title) + '"></canvas></div>';
  return card(title, content);
}

export async function exportExcel(filename, sheets) {
  if (!window.ExcelJS) throw new Error('Không tải được công cụ xuất Excel.');
  const workbook = new ExcelJS.Workbook();
  for (const [name, headings, rows] of sheets) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.addRow(headings);
    sheet.addRows(rows);
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF783A2C' } };
    headings.forEach((heading, index) => { sheet.getColumn(index + 1).width = Math.min(34, Math.max(14, heading.length + 4)); });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headings.length } };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename + '.xlsx' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const within = (value, from, to) => (!from || value >= from) && (!to || (value && value <= to));
const chartOptions = { scales: { y: { beginAtZero: true, grid: { color: '#eeece6' } }, x: { grid: { display: false } } } };

export async function loadReports() {
  const data = await api('reports');
  return root => {
    const events = data.events.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    root.innerHTML = lead('Báo cáo quân đoàn', 'Theo dõi chiến lực và lượt tham gia theo sự kiện.',
      button('Xuất Excel', 'id="report-export"', true)) + '<div class="stack">' +
      card('', '<form id="report-filter">' + fields(
        select('Sự kiện', 'event', option('', 'Tất cả sự kiện') + events.map(e => option(e.id, e.name)).join('')) +
        textInput('Từ ngày', 'from', '', '', 'date') + textInput('Đến ngày', 'to', '', '', 'date')) + '</form>') +
      '<div id="report-results" class="stack"></div></div>';
    const form = el('#report-filter', root);
    const results = el('#report-results', root);
    const headings = ['Hạng', 'Tên trong game', 'ID game', 'Máu quân bị', 'Công quân bị', 'Tổng điểm'];
    let ranking = [];
    let attendance = [];
    let breakdown = [];
    const render = () => {
      clearCharts();
      const eventId = form.elements.event.value;
      const from = form.elements.from.value;
      const to = form.elements.to.value;
      if (from && to && from > to) {
        results.innerHTML = card('', '<p>Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.</p>');
        ranking = []; attendance = []; breakdown = [];
        return;
      }
      const scopedEvents = events.filter(event => !eventId || event.id === eventId);
      attendance = scopedEvents.map(e => ({ ...e, count: e.registrations.filter(reg =>
        within(dateKey(reg.submitted_at), from, to)).length }))
        .filter(e => e.count || within(dateKey(e.createdAt), from, to));
      const scope = eventId ? scopedEvents[0]?.registrations || [] : data.players;
      const players = scope.filter(player => within(dateKey(player.submitted_at), from, to))
        .sort((a, b) => b.total_score - a.total_score || a.game_id.localeCompare(b.game_id));
      ranking = players.map((p, index) => [index + 1, p.game_name, p.game_id, p.army_blood, p.army_attack, p.total_score]);
      const composition = Object.entries(data.metrics).map(([key, metric]) => [
        metric.label, players.reduce((sum, player) => sum + (
          eventId ? player.score_breakdown[key] ?? 0 : player[key] * metric.weight
        ), 0)
      ]).filter(([, total]) => total > 0).sort((a, b) => b[1] - a[1]);
      breakdown = composition.map(([label, total]) => [label, Math.round(total * 100) / 100]);
      const mean = players.length ? players.reduce((sum, p) => sum + p.total_score, 0) / players.length : 0;
      const graphEvents = [...attendance].reverse();
      const topComposition = composition.slice(0, 7);
      if (composition.length > 7) topComposition.push(['Các loại còn lại',
        composition.slice(7).reduce((sum, [, value]) => sum + value, 0)]);
      results.innerHTML = '<div class="metrics">' + tile(eventId ? 'Người đăng ký' : 'Thành viên', number.format(players.length), true) +
        tile('Điểm trung bình', number.format(mean)) + tile('Điểm cao nhất', players.length ? number.format(players[0].total_score) : '—') +
        tile('Lượt đăng ký', number.format(attendance.reduce((sum, e) => sum + e.count, 0))) + '</div>' +
        '<div class="chart-grid">' + chartCard('Lượt đăng ký theo sự kiện', 'event-chart', !graphEvents.length) +
        chartCard('Cơ cấu điểm chiến lực', 'score-chart', !topComposition.length) + '</div>' +
        card('Bảng xếp hạng', table(headings, ranking.map(row => row.map((value, index) =>
          escape(index >= 3 ? number.format(value) : value)))),
        eventId ? 'Điểm được ghi nhận trong sự kiện.' : 'Điểm được tính theo cấu hình hiện tại.');
      if (graphEvents.length) chart('#event-chart', {
        type: 'bar', data: { labels: graphEvents.map(e => e.name), datasets: [
          { label: 'Lượt đăng ký', data: graphEvents.map(e => e.count), backgroundColor: '#8a4638', borderRadius: 5, maxBarThickness: 72 }
        ] }, options: { ...chartOptions, scales: { ...chartOptions.scales, y: {
          ...chartOptions.scales.y, ticks: { precision: 0 }
        } }, plugins: { legend: { display: false } } }
      });
      if (topComposition.length) chart('#score-chart', {
        type: 'doughnut', data: { labels: topComposition.map(([label]) => label), datasets: [
          { data: topComposition.map(([, value]) => Math.round(value * 100) / 100),
            backgroundColor: [...colors, '#9c9d93'], borderWidth: 2 }
        ] }, options: { cutout: '59%', plugins: { legend: { position: 'bottom' } } }
      });
    };
    form.addEventListener('change', render);
    handle(el('#report-export', root), 'click', () => exportExcel('aevn-bao-cao', [
      ['Bảng xếp hạng', headings, ranking],
      ['Lượt đăng ký', ['Sự kiện', 'Ngày tạo', 'Lượt đăng ký'], attendance.map(e => [e.name, date(e.createdAt), e.count])],
      ['Cơ cấu điểm', ['Chỉ số', 'Điểm đóng góp'], breakdown]
    ]));
    render();
  };
}

export function drawFundChart(months) {
  chart('#fund-chart', {
    type: 'bar',
    data: { labels: months.map(([month]) => month.slice(5) + '/' + month.slice(0, 4)), datasets: [
      { label: 'Thu', data: months.map(([, value]) => value.income), backgroundColor: '#537963', borderRadius: 5, maxBarThickness: 48 },
      { label: 'Chi', data: months.map(([, value]) => value.expense), backgroundColor: '#a35343', borderRadius: 5, maxBarThickness: 48 }
    ] },
    options: { ...chartOptions, plugins: { tooltip: { callbacks: {
      label: item => item.dataset.label + ' · ' + money.format(item.raw)
    } } } }
  });
}

