import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { ApiService, ReportRow } from '../core/api';
import { createTask } from '../core/task';
import { ConfirmSend } from './confirm-send';
import { createSender } from './sender';

const LABELS = { sent: 'Enviado', failed: 'Falhou', pending: 'Pendente' };

@Component({
  selector: 'app-report-step',
  imports: [ConfirmSend],
  template: `
    <section class="card">
      <h2>Relatório</h2>
      <div class="row end">
        <label>Mostrar
          <select #filterSelect (change)="filter.set(filterSelect.value)">
            <option value="">Todos</option>
            <option value="sent">Enviados</option>
            <option value="failed">Falhas</option>
            <option value="pending">Pendentes</option>
          </select>
        </label>
        <button type="button" class="secondary" [disabled]="load.busy()" (click)="refresh()">Atualizar</button>
        <button type="button" [disabled]="sender.task.busy() || !unsent() || !started()" (click)="confirming.set(true)">
          Reenviar pendentes e falhas ({{ unsent() }})
        </button>
      </div>
      @if (rows().length && !started()) {
        <p class="muted">Nada foi enviado ainda. O primeiro envio é feito na etapa Envio.</p>
      }
      @if (confirming()) {
        <app-confirm-send
          [eventId]="eventId()" [count]="unsent()" [from]="from()"
          (confirmed)="resend()" (cancelled)="confirming.set(false)" />
      }
      <p class="error" role="alert">{{ sender.task.error() || load.error() }}</p>
      @if (sender.progress(); as p) { <p role="status">{{ p.sent }} de {{ p.total }} enviados.</p> }
      <div class="scroll">
        <table class="stack">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Status</th><th>Tentativas</th><th>Erro do provedor</th></tr></thead>
          <tbody>
            @for (row of visible(); track row.email) {
              <tr>
                <td>{{ row.name }}</td><td>{{ row.email }}</td><td data-label="Status">{{ labels[row.status] }}</td>
                <td data-label="Tentativas">{{ row.attempts }}</td><td class="error">{{ row.error }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="muted">
                  @if (load.busy()) { Carregando… }
                  @else if (rows().length) { Nenhum participante com este status. }
                  @else { Sem participantes. Cadastre-os na etapa Participantes. }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class ReportStep implements OnInit {
  readonly eventId = input.required<string>();
  readonly from = input('');
  readonly updated = output<void>();
  protected readonly confirming = signal(false);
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
  protected readonly started = computed(() => this.rows().some((row) => row.status !== 'pending'));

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
    this.confirming.set(false);
    void this.sender.send(this.eventId(), false, () => this.reload());
  }
}
