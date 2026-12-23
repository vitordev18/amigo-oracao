import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { ApiService, Status } from '../core/api';
import { createTask } from '../core/task';
import { createSender, REAL_SEND_WARNING } from './sender';

@Component({
  selector: 'app-send-step',
  template: `
    <section class="card">
      <h2>Simulação e envio</h2>
      @if (status(); as current) {
        @if (current.draw) {
          <p>{{ current.sent }} enviado(s), {{ current.failed }} com falha, {{ current.pending }} na fila.</p>
          <div class="row">
            <button type="button" class="secondary" [disabled]="sender.task.busy()" (click)="run(true)">Simular</button>
            <button type="button" [disabled]="sender.task.busy() || current.sent === current.draw.total" (click)="run(false)">
              Enviar de verdade
            </button>
          </div>
        } @else {
          <p class="muted">Faça o sorteio antes de enviar.</p>
        }
      }
      @if (sender.progress(); as p) {
        <label>Progresso <progress [value]="p.total - p.pending" [max]="p.total"></progress></label>
        <p role="status">
          @if (p.dryRun) {
            Simulação concluída: {{ p.simulated }} mensagem(ns), nada foi enviado.
          } @else {
            {{ p.sent }} de {{ p.total }} enviados, {{ p.failed }} falha(s).
          }
        </p>
      }
      @if (sender.task.busy()) { <p class="muted">Enviando em lotes. Mantenha esta aba aberta.</p> }
      <p class="error" role="alert">{{ sender.task.error() || load.error() }}</p>
    </section>
  `,
})
export class SendStep implements OnInit {
  readonly eventId = input.required<string>();
  readonly updated = output<void>();
  private readonly api = inject(ApiService);
  protected readonly load = createTask();
  protected readonly sender = createSender();
  protected readonly status = signal<Status | null>(null);

  ngOnInit() {
    void this.load.run(() => this.reload());
  }

  private async reload() {
    this.status.set(await this.api.status(this.eventId()));
    this.updated.emit();
  }

  protected run(dryRun: boolean) {
    if (!dryRun && !confirm(REAL_SEND_WARNING)) return;
    void this.sender.send(this.eventId(), dryRun, () => this.reload());
  }
}
