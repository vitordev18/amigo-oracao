import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { ApiService, ReportRow } from '../core/api';
import { createTask } from '../core/task';
import { createSender, REAL_SEND_WARNING } from './sender';

const LABELS = { sent: 'Enviado', failed: 'Falhou', pending: 'Pendente' };

@Component({
  selector: 'app-report-step',
  template: `
    <section class="card">
      <h2>Relatório</h2>
      <div class="row">
        <label>Mostrar
          <select #filterSelect (change)="filter.set(filterSelect.value)">
            <option value="">Todos</option>
            <option value="sent">Enviados</option>
            <option value="failed">Falhas</option>
            <option value="pending">Pendentes</option>
          </select>
        </label>
        <button type="button" class="secondary" [disabled]="load.busy()" (click)="refresh()">Atualizar</button>
        <button type="button" [disabled]="sender.task.busy() || !unsent()" (click)="resend()">
          Reenviar pendentes e falhas ({{ unsent() }})
        </button>
      </div>
      <p class="error" role="alert">{{ sender.task.error() || load.error() }}</p>
      @if (sender.progress(); as p) { <p role="status">{{ p.sent }} de {{ p.total }} enviados.</p> }
      <div class="scroll">
        <table>
          <thead><tr><th>Nome</th><th>E-mail</th><th>Status</th><th>Tentativas</th><th>Erro do provedor</th></tr></thead>
          <tbody>
            @for (row of visible(); track row.email) {
              <tr>
                <td>{{ row.name }}</td><td>{{ row.email }}</td><td>{{ labels[row.status] }}</td>
                <td>{{ row.attempts }}</td><td class="error">{{ row.error }}</td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="muted">Nada para mostrar.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class ReportStep implements OnInit {
  readonly eventId = input.required<string>();
  readonly updated = output<void>();
  private readonly api = inject(ApiService);
  protected readonly labels = LABELS;
  protected readonly load = createTask();
  protected readonly sender = createSender();
  protected readonly rows = signal<ReportRow[]>([]);
  protected readonly filter = signal('');
  protected readonly visible = computed(() =>
    this.rows().filter((row) => !this.filter() || row.status === this.filter()),
  );
  protected readonly unsent = computed(() => this.rows().filter((row) => row.status !== 'sent').length);

  ngOnInit() {
    this.refresh();
  }

  protected refresh() {
    void this.load.run(() => this.reload());
  }

  private async reload() {
    this.rows.set((await this.api.report(this.eventId())).rows);
    this.updated.emit();
  }

  protected resend() {
    if (!confirm(REAL_SEND_WARNING)) return;
    void this.sender.send(this.eventId(), false, () => this.reload());
  }
}
