import type { ChartConfiguration, ChartOptions } from 'chart.js';
import { ArrivalBucket, DailyStats } from '../../api/api-client';
import { formatMinutes, parseDateOnly } from '../../core/worked-time';

/**
 * Chart colors come from the COLORS block in src/styles.scss (--tito-chart-*), so all colors
 * live in one file. Chart.js draws on a <canvas>, which can't use CSS variables, so we read their
 * values once when this file loads (the /stats page). The fallbacks are used in unit tests.
 * Series pairs were checked with a colorblind-safety validator.
 */
function cssColor(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export const COLORS = {
  present: cssColor('--tito-chart-present', '#12805c'),
  absent: cssColor('--tito-chart-absent', '#06b6d4'),
  late: cssColor('--tito-chart-late', '#c2410c'),
  hours: cssColor('--tito-chart-hours', '#2d9966'),
  surface: '#ffffff', // card background: used for gaps between marks and rings around points
  grid: cssColor('--tito-chart-grid', '#e6e9e7'),
  axis: cssColor('--tito-chart-axis', '#bec9c8'),
  text: cssColor('--tito-chart-text', '#3f4948'),
  tooltip: cssColor('--tito-chart-tooltip', '#102a30'),
};

/** "#2d9966" -> "#2d99661a" (10% opacity). Other formats are returned unchanged. */
function faint(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? `${color}1a` : color;
}

const FONT = { family: 'Roboto, sans-serif', size: 12 };
const BAR = { maxBarThickness: 24, borderRadius: 4, borderSkipped: 'start' as const }; // square at the baseline

/** Only workdays, plus weekend days someone actually worked. Keeps charts free of empty weekends. */
export function chartDays(daily: DailyStats[]): DailyStats[] {
  return daily.filter((d) => d.isWorkday || d.present > 0);
}

function dayLabel(isoDate: string): string {
  return parseDateOnly(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ---- Shared option pieces (each chart assembles its own typed options from these) ----
const COMMON = {
  responsive: true,
  maintainAspectRatio: false, // fill the container's CSS height
  animation: { duration: 250 },
  interaction: { mode: 'index' as const, intersect: false }, // hover anywhere in a column
};

function legend(display: boolean) {
  return {
    display,
    position: 'top' as const,
    align: 'start' as const,
    labels: { color: COLORS.text, font: FONT, usePointStyle: true, pointStyle: 'rectRounded' as const, boxWidth: 10, boxHeight: 10 },
  };
}

const TOOLTIP = {
  backgroundColor: COLORS.tooltip,
  titleFont: { ...FONT, weight: 'bold' as const },
  bodyFont: FONT,
  padding: 10,
  cornerRadius: 8,
  boxPadding: 4,
  usePointStyle: true,
};

/** Recessive axes: no vertical grid, hairline horizontal grid, muted labels. */
function axes(options: { stacked: boolean; yLabel?: (value: number | string) => string }) {
  return {
    x: {
      stacked: options.stacked,
      grid: { display: false },
      border: { color: COLORS.axis },
      ticks: { color: COLORS.text, font: FONT, maxRotation: 0, autoSkipPadding: 12 },
    },
    y: {
      stacked: options.stacked,
      beginAtZero: true,
      grid: { color: COLORS.grid, lineWidth: 1 },
      border: { display: false },
      ticks: { color: COLORS.text, font: FONT, precision: 0, ...(options.yLabel ? { callback: options.yLabel } : {}) },
    },
  };
}

/** Stacked columns: present vs absent people per day. */
export function attendanceChart(daily: DailyStats[]): ChartConfiguration<'bar'> {
  const days = chartDays(daily);
  const options: ChartOptions<'bar'> = {
    ...COMMON,
    plugins: { legend: legend(true), tooltip: TOOLTIP },
    scales: axes({ stacked: true }),
  };

  return {
    type: 'bar',
    data: {
      labels: days.map((d) => dayLabel(d.date)),
      datasets: [
        // borderWidth top + surface color = the 2px gap between the stacked segments
        { label: 'Present', data: days.map((d) => d.present), backgroundColor: COLORS.present, borderColor: COLORS.surface, borderWidth: { top: 2 }, ...BAR },
        { label: 'Absent', data: days.map((d) => d.absent), backgroundColor: COLORS.absent, ...BAR },
      ],
    },
    options,
  };
}

/** Line: average hours per finished day. Days without finished records leave a gap. */
export function hoursChart(daily: DailyStats[]): ChartConfiguration<'line'> {
  const days = chartDays(daily);
  const options: ChartOptions<'line'> = {
    ...COMMON,
    plugins: {
      legend: legend(false), // one series: the card title names it
      tooltip: {
        ...TOOLTIP,
        callbacks: { label: (item) => ` ${formatMinutes(Math.round((item.parsed.y ?? 0) * 60))} on average` },
      },
    },
    scales: axes({ stacked: false, yLabel: (value) => `${value}h` }),
  };

  return {
    type: 'line',
    data: {
      labels: days.map((d) => dayLabel(d.date)),
      datasets: [
        {
          label: 'Average hours',
          data: days.map((d) => (d.averageWorkedMinutes === null ? null : Math.round((d.averageWorkedMinutes / 60) * 100) / 100)),
          borderColor: COLORS.hours,
          backgroundColor: faint(COLORS.hours), // ~10% wash under the line
          fill: 'origin',
          borderWidth: 2,
          tension: 0.3,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: COLORS.hours,
          pointBorderColor: COLORS.surface, // 2px surface ring
          pointBorderWidth: 2,
          spanGaps: false,
        },
      ],
    },
    options,
  };
}

/** Columns: arrivals per 30-minute slot, on-time vs late. */
export function arrivalsChart(buckets: ArrivalBucket[]): ChartConfiguration<'bar'> {
  const options: ChartOptions<'bar'> = {
    ...COMMON,
    plugins: {
      legend: legend(true),
      tooltip: {
        ...TOOLTIP,
        filter: (item) => (item.parsed.y ?? 0) > 0, // show only the series that has arrivals in this slot
        callbacks: { title: (items) => `Arrived ${items[0]?.label ?? ''}–${slotEnd(items[0]?.label ?? '')}` },
      },
    },
    // Stacked: each slot has only one of the two series, so this keeps one centered column per slot.
    scales: axes({ stacked: true }),
  };

  return {
    type: 'bar',
    data: {
      labels: buckets.map((b) => b.from.slice(0, 5)),
      datasets: [
        { label: 'On time', data: buckets.map((b) => (b.isLate ? 0 : b.count)), backgroundColor: COLORS.present, ...BAR },
        { label: 'Late', data: buckets.map((b) => (b.isLate ? b.count : 0)), backgroundColor: COLORS.late, ...BAR },
      ],
    },
    options,
  };
}

/** "08:30" -> "08:59". */
function slotEnd(start: string): string {
  const [h, m] = start.split(':').map(Number);
  const end = h * 60 + m + 29;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}
