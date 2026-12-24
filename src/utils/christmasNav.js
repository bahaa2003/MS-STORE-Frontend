/**
 * Maps each bottom-bar item to a digit of the year so the bar reads e.g. "20 🏠 27"
 * from left to right, whatever the page direction. Returns null when not shown.
 */
export const navYearDigits = (christmas, count, homeIndex, rtl) => {
  const year = String(christmas?.year || '');
  if (!christmas?.navYear || !/^\d{4}$/.test(year) || count !== 5 || homeIndex !== 2) return null;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const pos = rtl ? count - 1 - i : i; // visual position, left to right
    out.push(pos === 2 ? null : year[pos < 2 ? pos : pos - 1]);
  }
  return out;
};
