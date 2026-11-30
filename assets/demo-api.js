import { METRICS, score, eventInfo, canRegister } from './domain.js';

let pending;
const records = value => Object.entries(value || {});
const load = () => pending ||= fetch(new URL('../data/firebase.sample.json', import.meta.url)).then(response => {
  if (!response.ok) throw new Error('Không tải được dữ liệu mẫu.');
  return response.json();
}).catch(error => {
  pending = undefined;
  throw error;
});

function reportPlayer(player) {
  return {
    ...player,
    score_breakdown: Object.fromEntries(Object.entries(METRICS).map(([key, { weight }]) =>
      [key, player[key] * weight]))
  };
}

export async function api(action, { gameId, profile, eventId } = {}) {
  const state = await load();
  if (action === 'home') {
    return { metrics: METRICS, events: records(state.events).map(([id, event]) => eventInfo(id, event)) };
  }
  if (action === 'reports') {
    return {
      metrics: METRICS, players: Object.values(state.players).map(reportPlayer),
      events: records(state.events).map(([id, event]) => ({
        ...eventInfo(id, event),
        registrations: Object.values(event.registrations || {}).map(reportPlayer)
      }))
    };
  }
  if (!/^[0-9]{1,24}$/.test(gameId || '')) throw new Error('ID game không hợp lệ.');
  if (action === 'lookup') return { player: state.players[gameId] || null };
  if (action !== 'submit') throw new Error('Chức năng không có trong bản dùng thử.');
  if (!profile.game_name?.trim()) throw new Error('Vui lòng nhập tên trong game.');
  const event = eventId ? state.events[eventId] : null;
  if (eventId && (!event || !canRegister(eventInfo(eventId, event), Date.now(), Boolean(event.registrations?.[gameId])))) {
    throw new Error('Sự kiện đã đóng hoặc hết chỗ.');
  }
  if (!event && !state.players[gameId]) throw new Error('Chọn sự kiện để đăng ký ID game mới.');
  const player = {
    game_id: gameId, game_name: profile.game_name.trim().slice(0, 100),
    ...Object.fromEntries(Object.keys(METRICS).map(key => [key, Number(profile[key]) || 0])),
    submitted_at: new Date().toISOString()
  };
  player.total_score = score(player, METRICS);
  state.players[gameId] = player;
  if (event) {
    event.registrations ||= {};
    event.registrations[gameId] = player;
  }
  return { registered: Boolean(event) };
}

