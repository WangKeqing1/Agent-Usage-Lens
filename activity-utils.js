(function initActivityUtils(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CodexActivity = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : window, function buildActivityUtils() {
  function formatDateKey(time) {
    const date = new Date(time);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function getAvailableDates(events) {
    return Array.from(new Set(events.map((event) => formatDateKey(event[0])))).sort();
  }

  function buildHourlyTokens(events, dateKey) {
    const hourlyTokens = new Array(24).fill(0);

    for (const event of events) {
      const [time, inputTokens, outputTokens] = event;
      if (dateKey !== 'all' && formatDateKey(time) !== dateKey) {
        continue;
      }

      const hour = new Date(time).getHours();
      hourlyTokens[hour] += (inputTokens || 0) + (outputTokens || 0);
    }

    return hourlyTokens;
  }

  function getAdjacentDate(dates, currentDate, direction) {
    if (currentDate === 'all' || dates.length === 0) {
      return currentDate;
    }

    const currentIndex = dates.indexOf(currentDate);
    if (currentIndex === -1) {
      return dates[0];
    }

    const nextIndex = Math.max(0, Math.min(dates.length - 1, currentIndex + direction));
    return dates[nextIndex];
  }

  function normalizeCompareDate(mainDate, compareDate) {
    if (!compareDate || compareDate === 'none' || mainDate === 'all' || mainDate === compareDate) {
      return 'none';
    }
    return compareDate;
  }

  return {
    buildHourlyTokens,
    formatDateKey,
    getAdjacentDate,
    getAvailableDates,
    normalizeCompareDate
  };
}));
