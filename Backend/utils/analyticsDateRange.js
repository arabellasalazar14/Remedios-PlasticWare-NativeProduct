export const parseDatePart = (value, fallback) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return fallback;
    if (!/^\d+$/.test(trimmed)) return NaN;
    return Number(trimmed);
  }
  if (typeof value === 'number') return value;
  return NaN;
};

/** Resolve optional year/month query params (defaulting to current month) into SQL date bounds. */
export const getMonthRange = (year, month) => {
  const now = new Date();
  const y = parseDatePart(year, now.getFullYear());
  const m = parseDatePart(month, now.getMonth() + 1);

  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    const error = new Error('Year must be valid.');
    error.statusCode = 400;
    throw error;
  }

  // month === 0 means full-year mode
  if (m === 0) {
    const from     = `${y}-01-01`;
    const to       = `${y + 1}-01-01`;
    const prevFrom = `${y - 1}-01-01`;
    return { year: y, month: 0, from, to, previousFrom: prevFrom };
  }

  if (!Number.isInteger(m) || m < 1 || m > 12) {
    const error = new Error('Month must be between 1 and 12, or 0 for the full year.');
    error.statusCode = 400;
    throw error;
  }

  const start    = new Date(Date.UTC(y, m - 1, 1));
  const end      = new Date(Date.UTC(y, m, 1));
  const previous = new Date(Date.UTC(y, m - 2, 1));
  const sqlDate  = (date) => date.toISOString().slice(0, 10);
  return { year: y, month: m, from: sqlDate(start), to: sqlDate(end), previousFrom: sqlDate(previous) };
};
