import { Component, ElementRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PrayerEvent, Store } from '../core/store';
import { createTask } from '../core/task';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule],
  template: `
    <details #panel class="card" [open]="startOpen">
      <summary>Configurações do evento</summary>
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <label>Nome do evento <input formControlName="name" /></label>
          <label>Data da revelação <input formControlName="reveal_date" placeholder="30 de novembro" /></label>
          <label>Horário (opcional) <input formControlName="reveal_clock" placeholder="19h30" /></label>
          <label>Nome do remetente <input formControlName="sender_name" /></label>
          <label>E-mail do remetente (obrigatório, verificado no provedor) <input #sender type="email" formControlName="sender_email" /></label>
          <label>Responder para (opcional) <input type="email" formControlName="reply_to" /></label>
          <label>Provedor
            <select formControlName="provider">
              <option value="brevo">Brevo</option>
              <option value="resend">Resend</option>
              <option value="smtp">SMTP</option>
            </select>
          </label>
          <label>URL do logo (https, opcional) <input formControlName="logo_url" /></label>
        </div>
        <label>Versículo (opcional) <textarea rows="2" formControlName="verse"></textarea></label>
        <p><button type="submit" [disabled]="form.invalid || task.busy()">Salvar</button>
          <span class="ok" role="status">{{ saving() }}</span></p>
        <p class="error" role="alert">{{ task.error() }}</p>
      </form>
    </details>
  `,
})
export class Settings implements OnInit {
  readonly event = input.required<PrayerEvent>();
  readonly saved = output<PrayerEvent>();
  private readonly store = inject(Store);
  protected readonly task = createTask();
  protected readonly saving = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    reveal_date: [''],
    reveal_clock: [''],
    sender_name: [''],
    sender_email: ['', Validators.email],
    reply_to: ['', Validators.email],
    provider: ['brevo' as PrayerEvent['provider']],
    logo_url: ['', Validators.pattern(/^https:\/\/\S+$/)],
    verse: [''],
  });

  private readonly panel = viewChild.required<ElementRef<HTMLDetailsElement>>('panel');
  private readonly sender = viewChild.required<ElementRef<HTMLInputElement>>('sender');
  protected startOpen = false;

  ngOnInit() {
    this.form.patchValue(this.event());
    this.startOpen = !this.event().sender_email;
  }

  show() {
    this.panel().nativeElement.open = true;
    this.sender().nativeElement.focus();
  }

  protected save() {
    this.saving.set('');
    void this.task.run(async () => {
      this.saved.emit(await this.store.updateEvent(this.event().id, this.form.getRawValue()));
      this.saving.set('Salvo.');
    });
  }
}
