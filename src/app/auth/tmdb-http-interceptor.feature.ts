import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AccessTokenFacade } from './access-token-facade.service';

/** Signs requests with the signed-in user's token, when there is one. */
export const tmdbUserAccessInterceptor: HttpInterceptorFn = (req, next) => {
  const { accessToken } = inject(AccessTokenFacade);

  if (!accessToken) {
    return next(req);
  }

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } }));
};
