import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';

/** Raw database failure: kept for debugging, never shown to the organizer. */
export class DbError extends Error {}

export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (!error.status) return 'Sem conexão com o servidor. Verifique a internet e tente novamente.';
    const body = error.error as { error?: string; details?: unknown } | null;
    const details = body?.details;
    let extra = '';
    if (Array.isArray(details)) extra = ' ' + details.join(' ');
    else if (details && typeof details === 'object') {
      const { added = [], removed = [] } = details as { added?: string[]; removed?: string[] };
      if (added.length) extra += ` Entraram: ${added.join(', ')}.`;
      if (removed.length) extra += ` Saíram: ${removed.join(', ')}.`;
    }
    return (body?.error ?? `Falha na requisição (${error.status}).`) + extra;
  }
  if (error instanceof DbError) {
    console.error(error);
    return 'Não foi possível concluir a operação. Confira os dados e tente novamente.';
  }
  return (error as { message?: string })?.message ?? 'Erro inesperado.';
}

/** One in-flight action per component: buttons bind to busy() so they cannot be double-clicked. */
export function createTask() {
  const busy = signal(false);
  const error = signal('');
  async function run(action: () => Promise<unknown>): Promise<void> {
    if (busy()) return;
    busy.set(true);
    error.set('');
    try {
      await action();
    } catch (cause) {
      error.set(errorMessage(cause));
    } finally {
      busy.set(false);
    }
  }
  return { busy, error, run };
}
