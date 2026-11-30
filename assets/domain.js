export const METRICS = Object.fromEntries([
  ['gold_limited', 'Lỗ vàng giới hạn', 'lỗ', 5],
  ['purple_limited', 'Lỗ tím giới hạn', 'lỗ', 2],
  ['gold_regular', 'Lỗ vàng thường', 'lỗ', 3],
  ['purple_regular', 'Lỗ tím thường', 'lỗ', 1],
  ['army_blood', 'Máu quân bị', 'HP', 0.001],
  ['army_attack', 'Công quân bị', 'ATK', 0.01],
  ['resist_shu', 'Kháng Thục', 'điểm', 0.1],
  ['resist_wu', 'Kháng Ngô', 'điểm', 0.1],
  ['resist_wei', 'Kháng Ngụy', 'điểm', 0.1],
  ['resist_qun', 'Kháng Quần', 'điểm', 0.1],
  ['destroy_shu', 'Diệt Thục', 'điểm', 0.1],
  ['destroy_wu', 'Diệt Ngô', 'điểm', 0.1],
  ['destroy_wei', 'Diệt Ngụy', 'điểm', 0.1],
  ['destroy_qun', 'Diệt Quần', 'điểm', 0.1]
].map(([key, label, unit, weight]) => [key, { label, unit, weight }]));

export function numeric(value) {
  const number = Number(String(value ?? 0).replace(',', '.'));
  return Number.isFinite(number) ? number : 0;
}

export function score(profile, metrics) {
  const total = Object.entries(metrics).reduce((sum, [key, { weight }]) =>
    sum + numeric(profile[key]) * weight, 0);
  return Math.round(total * 100) / 100;
}

export function eventInfo(id, event) {
  return {
    id, name: event.name || id, createdAt: event.createdAt || '',
    open: event.open !== false, deadline: event.deadline || '',
    capacity: event.capacity || 0,
    count: Object.keys(event.registrations || {}).length
  };
}

export function canRegister(event, now, alreadyRegistered = false) {
  return event.open && (!event.deadline || Date.parse(event.deadline) > now) &&
    (alreadyRegistered || !event.capacity || event.count < event.capacity);
}

