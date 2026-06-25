# Activity Day Compare Design

Date: 2026-06-25

## Goal

Improve the 24-hour coding activity panel so a user can move between recorded days with previous/next buttons and compare two days in the same polar bar chart.

## Behavior

- Move the activity date control out of the global filter bar and into the 24-hour activity panel.
- Add previous-day and next-day icon buttons beside the main activity date selector.
- Previous/next navigation moves only across dates that have usage data.
- Keep an `All time` option for the main date selector.
- Disable comparison when the main date is `All time`.
- Add a compare date selector with `No comparison` plus every recorded date.
- If the compare date equals the main date, clear comparison.
- Render the main date as cyan bars and the compare date as translucent purple bars on the same polar coordinate chart.
- Show both selected dates in the chart legend.

## Implementation Shape

Add a small browser/CommonJS utility module, `activity-utils.js`, with pure functions:

- `getAvailableDates(events)`
- `formatDateKey(time)`
- `buildHourlyTokens(events, dateKey)`
- `getAdjacentDate(dates, currentDate, direction)`
- `normalizeCompareDate(mainDate, compareDate)`

Use Node tests for the pure logic. Update `report.html` to load the module before the inline dashboard script and wire the panel controls to ECharts.

## Verification

- `node --test`
- HTML inline script syntax check
- Load `report.html` in the in-app browser and verify:
  - previous/next buttons update the main activity date
  - compare date overlays a second bar series
  - comparison disables for `All time`
  - the rest of the dashboard still renders
