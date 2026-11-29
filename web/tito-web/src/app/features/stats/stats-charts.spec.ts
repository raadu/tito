import { makeReport } from '../../../testing/stats-fixture';
import { COLORS, arrivalsChart, attendanceChart, chartDays, hoursChart } from './stats-charts';

describe('stats charts', () => {
  const report = makeReport();

  it('drops empty weekend days', () => {
    expect(chartDays(report.daily).map((d) => d.date)).toEqual([
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
    ]);
  });

  it('stacks present and absent per day with a legend', () => {
    const chart = attendanceChart(report.daily);

    expect(chart.data.labels).toEqual(['16 Nov', '17 Nov', '18 Nov', '19 Nov', '20 Nov']);
    expect(chart.data.datasets.map((d) => d.label)).toEqual(['Present', 'Absent']);
    expect(chart.data.datasets[1].data).toEqual([0, 0, 1, 1, 1]);
    expect(chart.options?.scales?.['y']?.stacked).toBe(true);
    expect(chart.options?.plugins?.legend?.display).toBe(true);
  });

  it('plots average hours with gaps for days without finished records', () => {
    const chart = hoursChart(report.daily);

    expect(chart.data.datasets[0].data).toEqual([8, 8, 8.5, 7.5, null]);
    expect(chart.options?.plugins?.legend?.display).toBe(false); // single series: no legend box
  });

  it('splits arrival slots into on-time and late series', () => {
    const chart = arrivalsChart(report.arrivals);

    expect(chart.data.labels).toEqual(['08:30', '09:00']);
    expect(chart.data.datasets[0]).toMatchObject({ label: 'On time', data: [4, 0], backgroundColor: COLORS.present });
    expect(chart.data.datasets[1]).toMatchObject({ label: 'Late', data: [0, 1], backgroundColor: COLORS.late });
  });
});
