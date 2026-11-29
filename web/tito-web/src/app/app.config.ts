import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { problemDetailsInterceptor } from './core/problem-details.interceptor';

// The app's DI registrations (like builder.Services.Add... in Program.cs).
// Keep this list lean: everything imported here lands in the first-load bundle of every page.
// (The calendar's date adapter is provided by the Checkin and Stats pages themselves.)
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([problemDetailsInterceptor])),
  ],
};
