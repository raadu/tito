import { Routes } from '@angular/router';
import {
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { provideCharts } from 'ng2-charts';

// Loaded lazily from app.routes.ts, so Chart.js is downloaded only when someone opens /stats.
// Registering just the pieces we use (instead of everything) keeps that download smaller.
export default [
  {
    path: '',
    title: 'TITO · Stats',
    providers: [
      provideCharts({
        registerables: [BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler, Legend, Tooltip],
      }),
    ],
    loadComponent: () => import('./stats').then((m) => m.Stats),
  },
] satisfies Routes;
