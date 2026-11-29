import { bootstrapApplication } from '@angular/platform-browser';
import { API_BASE_URL } from './app/api/api-client';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { loadRuntimeConfig } from './app/core/runtime-config';

// Read /config.json first, then start Angular with the API address it contains.
loadRuntimeConfig()
  .then((config) =>
    bootstrapApplication(App, {
      ...appConfig,
      providers: [...appConfig.providers, { provide: API_BASE_URL, useValue: config.apiBaseUrl }],
    }),
  )
  .catch((err) => console.error(err));
