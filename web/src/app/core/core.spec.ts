import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { runSend, SendResult } from './api';
import { authGuard, authInterceptor, AuthService } from './auth';
import { parseParticipantsCsv } from './csv-import';

function setup(token: string | null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: { token: async () => token, signOut: async () => undefined } },
    ],
  });
}

const guard = () =>
  TestBed.runInInjectionContext(() => authGuard(null as never, null as never)) as Promise<boolean | UrlTree>;

describe('auth', () => {
  it('redirects to /login without a session', async () => {
    setup(null);
    expect(TestBed.inject(Router).serializeUrl((await guard()) as UrlTree)).toBe('/login');
  });

  it('allows a session', async () => {
    setup('jwt');
    expect(await guard()).toBe(true);
  });

  it('attaches the token to /api/ only', async () => {
    setup('jwt');
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);
    http.get('https://other.example/api/x').subscribe();
    expect(controller.expectOne('https://other.example/api/x').request.headers.has('Authorization')).toBe(false);
    http.get('/api/x').subscribe();
    await new Promise((resolve) => setTimeout(resolve));
    expect(controller.expectOne('/api/x').request.headers.get('Authorization')).toBe('Bearer jwt');
  });
});

describe('parseParticipantsCsv', () => {
  it('reads BOM, semicolons and Portuguese headers', () => {
    const { rows, errors } = parseParticipantsCsv(
      '\uFEFFnome;email;excluir\r\nAna;ANA@x.com;bia@x.com\r\nBia;bia@x.com;\r\n',
    );
    expect(errors).toEqual([]);
    expect(rows[0]).toEqual({ name: 'Ana', email: 'ana@x.com', excludes: ['bia@x.com'] });
  });

  it('reports errors by line', () => {
    expect(parseParticipantsCsv('nome,email\nAna,x').errors[0]).toContain('Linha 2');
  });
});

describe('runSend', () => {
  const result = (done: boolean) => ({ done, since: 't0' }) as SendResult;

  it('repeats with the same "since" until done', async () => {
    const calls: (string | undefined)[] = [];
    await runSend(
      async (since) => (calls.push(since), result(calls.length === 3)),
      () => undefined,
      () => false,
    );
    expect(calls).toEqual([undefined, 't0', 't0']);
  });

  it('stops on error', async () => {
    let calls = 0;
    await expect(
      runSend(
        async () => {
          calls++;
          throw new Error('401');
        },
        () => undefined,
        () => false,
      ),
    ).rejects.toThrow('401');
    expect(calls).toBe(1);
  });
});
