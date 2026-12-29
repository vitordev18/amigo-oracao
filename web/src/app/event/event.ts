import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, Status } from '../core/api';
import { PrayerEvent, Store } from '../core/store';
import { createTask, errorMessage } from '../core/task';
import { DrawStep } from './draw-step';
import { MessageStep } from './message-step';
import { ParticipantsStep } from './participants-step';
import { ReportStep } from './report-step';
import { SendStep } from './send-step';
import { Settings } from './settings';

const STEPS = ['Participantes', 'Mensagem e teste', 'Sorteio', 'Envio', 'Relatório'];

@Component({
  selector: 'app-event',
  imports: [RouterLink, Settings, ParticipantsStep, MessageStep, DrawStep, SendStep, ReportStep],
  template: `
    <main>
      <nav class="crumbs" aria-label="Você está em">
        <ol>
          <li><a routerLink="/events">Eventos</a></li>
          <li aria-current="page">{{ event()?.name ?? (task.busy() ? 'Carregando…' : 'Evento') }}</li>
        </ol>
      </nav>
      <p class="error" role="alert">{{ task.error() }}</p>
      @if (event(); as current) {
        <h1>{{ current.name }}</h1>
        <app-settings [event]="current" (saved)="event.set($event); refresh()" />
        <nav aria-label="Etapas">
          <ol class="steps">
            @for (label of steps; track label; let i = $index) {
              <li>
                <button type="button" [class.done]="done()[i]" [attr.aria-current]="step() === i ? 'step' : null" (click)="go(i)">
                  <span class="mark">
                    @if (done()[i]) {
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path d="M3 8.5l3.5 3.5L13 4.5" fill="none" stroke="currentColor" stroke-width="2.5" />
                      </svg>
                    } @else {
                      {{ i + 1 }}
                    }
                  </span>
                  <span>{{ label }}</span>
                  @if (done()[i]) { <span class="sr-only">(concluída)</span> }
                </button>
              </li>
            }
          </ol>
        </nav>
        <p class="error" role="alert">{{ statusError() }}</p>
        @if (next(); as todo) {
          <div class="next" role="status">
            <span class="wax" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
                <path d="M12 21S3 15 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.800C21 15 12 21 12 21z" />
                <path d="M12 9.500v7M9.500 12h5" />
              </svg>
            </span>
            <p>{{ todo.text }}</p>
            @if (todo.step === null) {
              <button type="button" (click)="settings()?.show()">Abrir configurações</button>
            } @else if (todo.step !== undefined && todo.step !== step()) {
              <button type="button" (click)="go(todo.step)">Ir para {{ steps[todo.step] }}</button>
            }
          </div>
        }
        @switch (step()) {
          @case (0) { <app-participants-step [eventId]="current.id" (updated)="refresh()" /> }
          @case (1) { <app-message-step [eventId]="current.id" /> }
          @case (2) { <app-draw-step [event]="current" (changed)="event.set($event)" (updated)="refresh()" /> }
          @case (3) { <app-send-step [eventId]="current.id" [from]="current.sender_email" (updated)="refresh()" /> }
          @case (4) { <app-report-step [eventId]="current.id" [from]="current.sender_email" (updated)="refresh()" /> }
        }
      }
    </main>
  `,
})
export class EventPage implements OnInit {
  readonly id = input.required<string>();
  /** `?etapa=1..5`, so a reload or a shared link keeps the step. */
  readonly etapa = input<string>();
  private readonly store = inject(Store);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly settings = viewChild(Settings);
  protected readonly task = createTask();
  protected readonly event = signal<PrayerEvent | null>(null);
  protected readonly step = computed(() => {
    const index = Number(this.etapa()) - 1;
    return Number.isInteger(index) && index >= 0 && index < STEPS.length ? index : 0;
  });
  private readonly status = signal<Status | null>(null);
  protected readonly statusError = signal('');
  private latest = 0;
  protected readonly steps = STEPS;

  protected readonly done = computed(() => {
    const s = this.status();
    if (!s) return [];
    const listReady = !!s.draw || (s.participants >= 2 && !s.errors);
    return [listReady, false, !!s.draw, !!s.draw && s.sent === s.draw.total, false];
  });

  /** `step`: index to go to, null to open the settings, undefined for no action. */
  protected readonly next = computed<{ text: string; step?: number | null } | null>(() => {
    const s = this.status();
    if (!s) return null;
    switch (s.step) {
      case 'participants':
        return { text: 'Cadastre ao menos 2 participantes sem erros.', step: 0 };
      case 'config':
        return s.missingConfig.includes('SENDER_EMAIL')
          ? { text: 'Falta o e-mail do remetente nas configurações.', step: null }
          : { text: `Falta configurar no servidor: ${s.missingConfig.join(', ')}.` };
      case 'draw':
        return { text: 'Lista pronta. Envie um teste e faça o sorteio.', step: 2 };
      case 'send':
        return { text: `Sorteio selado. Falta enviar ${s.draw!.total - s.sent} e-mail(s).`, step: 3 };
      default:
        return { text: 'Todos os e-mails foram enviados.', step: 4 };
    }
  });

  ngOnInit() {
    void this.task.run(async () => this.event.set(await this.store.event(this.id())));
    void this.refresh();
  }

  protected async refresh() {
    const call = ++this.latest;
    try {
      const status = await this.api.status(this.id());
      if (call !== this.latest) return;
      this.status.set(status);
      this.statusError.set('');
    } catch (cause) {
      if (call === this.latest) this.statusError.set(errorMessage(cause));
    }
  }

  protected go(index: number) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { etapa: index + 1 },
      replaceUrl: true,
    });
  }
}
