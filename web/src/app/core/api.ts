import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Validation {
  total: number;
  errors: string[];
  warnings: string[];
}
export interface Preview {
  subject: string;
  text: string;
  html: string;
}
export interface Audit {
  total: number;
  mode: 'cycle' | 'free';
  fingerprint: string;
  structure: { totalCycles: number; cycleSizes: number[]; mutualPairs: number };
}
export interface Status {
  step: 'participants' | 'config' | 'draw' | 'send' | 'done';
  participants: number;
  errors: number;
  missingConfig: string[];
  draw: (Audit & { generatedAt: string }) | null;
  sent: number;
  failed: number;
  pending: number;
}
export interface SendResult {
  dryRun: boolean;
  since: string;
  total: number;
  sent: number;
  failed: number;
  simulated: number;
  pending: number;
  done: boolean;
}
export interface ReportRow {
  name: string;
  email: string;
  status: 'sent' | 'failed' | 'pending';
  attempts: number;
  error: string | null;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  validate = (id: string, mx: boolean) => this.post<Validation>(id, `validate?mx=${mx}`);
  preview = (id: string) => this.post<Preview>(id, 'preview');
  test = (id: string, to: string) => this.post<{ messageId: string }>(id, 'test', { to });
  draw = (id: string, force: boolean) => this.post<Audit>(id, 'draw', { force });
  send = (id: string, dryRun: boolean, since?: string) =>
    this.post<SendResult>(id, 'send', { dryRun, since });
  status = (id: string) => this.get<Status>(id, 'status');
  report = (id: string) => this.get<{ rows: ReportRow[] }>(id, 'report');

  private post<T>(id: string, action: string, body: object = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(`/api/events/${id}/${action}`, body));
  }

  private get<T>(id: string, action: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`/api/events/${id}/${action}`));
  }
}

/** Sends batch after batch until the server says the queue is empty. */
export async function runSend(
  send: (since?: string) => Promise<SendResult>,
  onProgress: (result: SendResult) => void,
  stopped: () => boolean,
): Promise<void> {
  let since: string | undefined;
  while (!stopped()) {
    const result = await send(since);
    onProgress(result);
    if (result.done) return;
    since = result.since;
  }
}
