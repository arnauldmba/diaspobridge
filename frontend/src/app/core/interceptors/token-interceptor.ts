import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';


export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  //const excluded = ['/api/auth/login', '/api/auth/register', '/api/auth/verifyEmail'];
  const excluded = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/verifyEmail',
    '/api/auth/forgot-password',
    '/api/auth/reset-password'
  ];
  if (excluded.some(path => req.url.includes(path))) {
    return next(req);
  }

  const token = authService.getToken();
  const reqWithToken = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(reqWithToken).pipe(
    catchError((err: HttpErrorResponse) => {
      const isDisabled = err.status === 403 &&
        (err.error?.errorCause === 'disabled' || err.error?.error === 'disabled');

      if (err.status === 401 || isDisabled) {
        authService.clearAuthState();
        sessionStorage.setItem('auth_error', isDisabled ? 'AUTH.ACCOUNT_DISABLED' : 'AUTH.SESSION_EXPIRED');
        router.navigate(['/auth/login'], { queryParams: { returnUrl: router.url } });
      }

      return throwError(() => err);
    })
  );
};