import { inject, Injectable } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { SUPABASE } from './supabase';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly client = inject(SUPABASE);

  /** getSession() refreshes an expired token before returning it. */
  async token(): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw new Error('E-mail ou senha inválidos.');
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }
}

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(AuthService).token()) ? true : router.parseUrl('/login');
};

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Relative /api/ only: the session token never goes to another origin.
  if (!req.url.startsWith('/api/')) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  return from(auth.token()).pipe(
    switchMap((token) =>
      next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req),
    ),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        void auth.signOut().then(() => router.navigateByUrl('/login'));
      }
      return throwError(() => error);
    }),
  );
};
