import { DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { ApiService, Status } from '../core/api';
import { PrayerEvent, Store } from '../core/store';
import { createTask } from '../core/task';

@Component({
  selector: 'app-draw-step',
  imports: [DatePipe],
  template: `
    <section class="card">
      <h2>Sorteio</h2>
      <label>Modo
        <select #mode [value]="event().draw_mode" [disabled]="task.busy()" (change)="setMode(mode.value)">
          <option value="cycle">Uma única roda (sem pares recíprocos)</option>
          <option value="free">Livre</option>
        </select>
      </label>
      @if (status(); as current) {
        <p><button type="button" [disabled]="task.busy() || current.sent > 0" (click)="draw(!!current.draw)">
          {{ current.draw ? 'Sortear de novo' : 'Sortear' }}
        </button></p>
        @if (current.sent > 0) { <p class="muted">E-mails já enviados: o sorteio não pode ser refeito.</p> }
        @if (current.draw; as audit) {
          <h3>Auditoria (os pares ficam em sigilo)</h3>
          <dl>
            <dt>Selado em</dt><dd>{{ audit.generatedAt | date: 'dd/MM/yyyy HH:mm' }}</dd>
            <dt>Participantes</dt><dd>{{ audit.total }}</dd>
            <dt>Modo</dt><dd>{{ audit.mode === 'cycle' ? 'Roda única' : 'Livre' }}</dd>
            <dt>Ciclos</dt><dd>{{ audit.structure.totalCycles }} (tamanhos: {{ audit.structure.cycleSizes.join(', ') }})</dd>
            <dt>Pares recíprocos</dt><dd>{{ audit.structure.mutualPairs }}</dd>
            <dt>Impressão digital</dt><dd><code>{{ audit.fingerprint }}</code></dd>
          </dl>
          <p class="ok">Verificado: ninguém tirou a si mesmo, ninguém repetido, ninguém de fora.</p>
        }
      }
      <p class="error" role="alert">{{ task.error() }}</p>
    </section>
  `,
})
export class DrawStep implements OnInit {
  readonly event = input.required<PrayerEvent>();
  readonly changed = output<PrayerEvent>();
  readonly updated = output<void>();
  private readonly api = inject(ApiService);
  private readonly store = inject(Store);
  protected readonly task = createTask();
  protected readonly status = signal<Status | null>(null);

  ngOnInit() {
    void this.task.run(() => this.reload());
  }

  private async reload() {
    this.status.set(await this.api.status(this.event().id));
    this.updated.emit();
  }

  protected setMode(value: string) {
    void this.task.run(async () => {
      const draw_mode = value === 'free' ? 'free' : 'cycle';
      this.changed.emit(await this.store.updateEvent(this.event().id, { draw_mode }));
    });
  }

  protected draw(again: boolean) {
    if (again && !confirm('Descartar o sorteio atual e sortear de novo?')) return;
    void this.task.run(async () => {
      await this.api.draw(this.event().id, again);
      await this.reload();
    });
  }
}
