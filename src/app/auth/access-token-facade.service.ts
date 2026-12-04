import { inject, PLATFORM_ID, Service } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * The signed-in user's TMDB access token.
 *
 * Signed-out requests carry no token: the Worker signs them with the app's own
 * token, which stays on the server.
 */
@Service()
export class AccessTokenFacade {
  private readonly platformId = inject(PLATFORM_ID);

  private _accessToken: string | null = null;

  get accessToken(): string | null {
    return this._accessToken;
  }

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      // set accessToken if found in localStorage
      const accessToken = window.localStorage.getItem('accessToken');
      if (accessToken) {
        this.setUserAccessToken(accessToken);
      }
    }
  }

  setUserAccessToken(accessToken: string) {
    this._accessToken = accessToken;
  }

  clearUserAccessToken(): void {
    this._accessToken = null;
  }
}
