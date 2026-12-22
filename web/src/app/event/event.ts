import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PrayerEvent, Store } from '../core/store';
import { createTask } from '../core/task';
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
      <a routerLink="/events">← Eventos</a>
      <p class="error" role="alert">{{ task.error() }}</p>
      @if (event(); as current) {
        <h1>{{ current.name }}</h1>
        <app-settings [event]="current" (saved)="event.set($event)" />
        <nav aria-label="Etapas">
          <ol class="steps">
            @for (label of steps; track label; let i = $index) {
              <li>
                <button type="button" [attr.aria-current]="step() === i ? 'step' : null" (click)="step.set(i)">
                  {{ i + 1 }}. {{ label }}
                </button>
              </li>
            }
          </ol>
        </nav>
        @switch (step()) {
          @case (0) { <app-participants-step [eventId]="current.id" /> }
          @case (1) { <app-message-step [eventId]="current.id" /> }
          @case (2) { <app-draw-step [event]="current" (changed)="event.set($event)" /> }
          @case (3) { <app-send-step [eventId]="current.id" /> }
          @case (4) { <app-report-step [eventId]="current.id" /> }
        }
      }
    </main>
  `,
})
export class EventPage implements OnInit {
  readonly id = input.required<string>();
  private readonly store = inject(Store);
  protected readonly task = createTask();
  protected readonly event = signal<PrayerEvent | null>(null);
  protected readonly step = signal(0);
  protected readonly steps = STEPS;

  ngOnInit() {
    void this.task.run(async () => this.event.set(await this.store.event(this.id())));
  }
}
