export function christmas(now = new Date()) {
  const y = now.getFullYear(),
    holiday = now.getMonth() === 11 && now.getDate() === 25;
  const target = new Date(y + (now.getMonth() === 11 && now.getDate() > 25 ? 1 : 0), 11, 25);
  const t = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    holiday,
    values: [Math.floor(t / 86400), Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60],
  };
}
