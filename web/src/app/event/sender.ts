import { DestroyRef, inject, signal } from '@angular/core';
import { ApiService, runSend, SendResult } from '../core/api';
import { createTask } from '../core/task';

/** Send loop state shared by the send and report steps. Call in an injection context. */
export function createSender() {
  const api = inject(ApiService);
  const task = createTask();
  const progress = signal<SendResult | null>(null);
  let destroyed = false;
  inject(DestroyRef).onDestroy(() => (destroyed = true));

  function send(eventId: string, dryRun: boolean, after: () => Promise<void>) {
    progress.set(null);
    return task.run(async () => {
      try {
        await runSend(
          (since) => api.send(eventId, dryRun, since),
          (result) => progress.set(result),
          () => destroyed,
        );
      } finally {
        await after();
      }
    });
  }

  return { task, progress, send };
}

export const REAL_SEND_WARNING =
  'Enviar os e-mails de verdade agora? Depois do primeiro envio o sorteio não pode ser refeito.';
