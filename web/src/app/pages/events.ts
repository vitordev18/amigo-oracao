import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth';
import { PrayerEvent, Store } from '../core/store';
import { createTask } from '../core/task';

@Component({
  selector: 'app-events',
  imports: [ReactiveFormsModule, RouterLink, DatePipe],
  template: `
    <main>
      <div class="row between">
        <h1>Seus eventos</h1>
        <button type="button" class="secondary" (click)="signOut()">Sair</button>
      </div>
      <form class="card row end" (submit)="$event.preventDefault(); create()">
        <label>Nome do novo evento <input [formControl]="name" /></label>
        <button type="submit" [disabled]="name.invalid || task.busy()">Criar evento</button>
      </form>
      <p class="error" role="alert">{{ task.error() }}</p>
      @for (event of events(); track event.id) {
        <div class="card row between event">
          <span>
            <a [routerLink]="['/events', event.id]">{{ event.name }}</a>
            <span class="muted">criado em {{ event.created_at | date: 'dd/MM/yyyy' }}</span>
          </span>
          <button type="button" class="secondary" [disabled]="task.busy()" (click)="remove(event)">
            Excluir
          </button>
        </div>
      } @empty {
        <p class="muted">{{ task.busy() ? 'Carregando…' : 'Nenhum evento ainda. Dê um nome ao primeiro acima; depois cadastre participantes, sorteie e envie.' }}</p>
      }
    </main>
  `,
})
export class EventsPage {
  private readonly store = inject(Store);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly task = createTask();
  protected readonly events = signal<PrayerEvent[]>([]);
  protected readonly name = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/\S/)],
  });

  constructor() {
    void this.task.run(async () => this.events.set(await this.store.events()));
  }

  protected create() {
    if (this.name.invalid) return;
    void this.task.run(async () => {
      const event = await this.store.createEvent(this.name.value.trim());
      await this.router.navigate(['/events', event.id]);
    });
  }

  protected remove(event: PrayerEvent) {
    const question = `Excluir "${event.name}"? Participantes, sorteio e registros de envio serão apagados para sempre.`;
    if (!confirm(question)) return;
    void this.task.run(async () => {
      await this.store.deleteEvent(event.id);
      this.events.set(await this.store.events());
    });
  }

  protected async signOut() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
