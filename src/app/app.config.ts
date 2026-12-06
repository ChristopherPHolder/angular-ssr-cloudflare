import { ApplicationConfig } from '@angular/core';
import { provideFastSVG } from '@push-based/ngx-fast-svg';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { tmdbContentTypeInterceptor } from './data-access/api/tmdbContentTypeInterceptor';
import { tmdbUserAccessInterceptor } from './auth/tmdb-http-interceptor.feature';
import { tmdbServerInterceptor } from './data-access/api/tmdb-server.interceptor';
import { provideTmdbImageLoader } from './data-access/images/image-loader';
import { provideRouter, TitleStrategy, withViewTransitions } from '@angular/router';
import { PageTitleStrategy } from './shared/router/page-title';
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
    // Cross-fades between pages; the animation is in `ui/token/_view-transitions.scss`.
    // The first navigation only hydrates the server-rendered page, so it isn't animated.
    provideRouter(ROUTES, withViewTransitions({ skipInitialTransition: true })),
    // Tab titles: "Fight Club · Movies" (see `shared/router/page-title.ts`).
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    provideClientHydration(withEventReplay()),
  ],
};
