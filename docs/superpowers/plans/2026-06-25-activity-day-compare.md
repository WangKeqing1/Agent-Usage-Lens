# Activity Day Compare Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add previous/next day navigation and same-chart day comparison to the 24-hour activity panel.

**Architecture:** Add a pure `activity-utils.js` helper that works in Node tests and the browser. Update `report.html` to load that helper, move activity controls into the panel, and render an optional second polar bar series.

**Tech Stack:** Node built-in test runner, static HTML/CSS/JavaScript, ECharts polar bar chart.

---

## File Structure

- Create `activity-utils.js`: reusable date navigation and hourly aggregation functions.
- Create `test/activity-utils.test.js`: tests for dates, hourly buckets, adjacent date navigation, and comparison normalization.
- Modify `report.html`: activity panel controls, helper script include, comparison state, chart overlay rendering.

---

### Task 1: Activity Utility Tests

**Files:**
- Create: `test/activity-utils.test.js`
- Create later: `activity-utils.js`

- [ ] Write failing tests for:
  - sorting unique available dates
  - aggregating hourly tokens for a single day
  - aggregating all-time hourly tokens
  - previous/next date navigation
  - clearing comparison for `all` or same-day comparison

- [ ] Run `node --test test/activity-utils.test.js`.

Expected: fails because `activity-utils.js` does not exist.

---

### Task 2: Activity Utility Implementation

**Files:**
- Create: `activity-utils.js`
- Test: `test/activity-utils.test.js`

- [ ] Implement the pure functions.
- [ ] Run `node --test test/activity-utils.test.js`.
- [ ] Run `node --test`.

Expected: all tests pass.

---

### Task 3: Dashboard Wiring

**Files:**
- Modify: `report.html`

- [ ] Load `activity-utils.js` before `report-data.js`.
- [ ] Remove activity date from the global controls grid.
- [ ] Add previous/next buttons, main date select, and compare date select to the activity panel header.
- [ ] Replace local date/hour aggregation with `window.CodexActivity` helpers.
- [ ] Render the compare day as a second polar bar series when selected.
- [ ] Disable compare controls for `All time`.

---

### Task 4: Verification

**Files:**
- Verify all changed files.

- [ ] Run `node --test`.
- [ ] Run HTML inline script syntax check.
- [ ] Use the in-app browser to reload `report.html`.
- [ ] Verify next/previous buttons and compare selector visually.

---

## Self-Review

This plan covers the requested arrows and same-chart two-day comparison. It preserves the static local file workflow and does not change `report-data.js` generation.
