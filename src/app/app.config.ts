import { ApplicationConfig } from '@angular/core';
import { provideFastSVG } from '@push-based/ngx-fast-svg';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { tmdbContentTypeInterceptor } from './data-access/api/tmdbContentTypeInterceptor';
import { tmdbUserAccessInterceptor } from './auth/tmdb-http-interceptor.feature';
import { tmdbServerInterceptor } from './data-access/api/tmdb-server.interceptor';
import { provideTmdbImageLoader } from './data-access/images/image-loader';
import { provideRouter } from '@angular/router';
import { ROUTES } from './routes';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(
      withInterceptors([
        tmdbContentTypeInterceptor,
        tmdbUserAccessInterceptor,
        tmdbServerInterceptor,
      ]),
    ),
    provideTmdbImageLoader(),
    provideFastSVG({ url: (name: string) => `assets/svg-icons/${name}.svg` }),
    provideRouter(ROUTES),
    provideClientHydration(withEventReplay()),
  ],
};
