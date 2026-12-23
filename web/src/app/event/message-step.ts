import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ApiService } from '../core/api';
import { createTask } from '../core/task';

@Component({
  selector: 'app-message-step',
  imports: [ReactiveFormsModule],
  template: `
    <section class="card">
      <h2>Prévia do e-mail</h2>
      @if (preview(); as mail) {
        <p><strong>Assunto:</strong> {{ mail.subject }}</p>
        <iframe sandbox="" title="Prévia do e-mail" [srcdoc]="mail.html"></iframe>
      } @else if (task.busy()) {
        <p class="muted">Carregando prévia…</p>
      }
      <p><button type="button" class="secondary" [disabled]="task.busy()" (click)="load()">Atualizar prévia</button></p>
      <p class="muted">Nomes de exemplo. Salve as configurações antes de atualizar.</p>
    </section>
    <form class="card" (submit)="$event.preventDefault(); sendTest()">
      <h2>Enviar teste</h2>
      <div class="row end">
        <label>Destino <input type="email" [formControl]="to" /></label>
        <button type="submit" [disabled]="to.invalid || task.busy()">Enviar [TESTE]</button>
      </div>
      <p class="ok" role="status">{{ sent() }}</p>
      <p class="error" role="alert">{{ task.error() }}</p>
    </form>
  `,
})
export class MessageStep implements OnInit {
  readonly eventId = input.required<string>();
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly task = createTask();
  protected readonly preview = signal<{ subject: string; html: SafeHtml } | null>(null);
  protected readonly sent = signal('');
  protected readonly to = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });

  ngOnInit() {
    this.load();
  }

  protected load() {
    void this.task.run(async () => {
      const { subject, html } = await this.api.preview(this.eventId());
      // Trusted only because the iframe has an empty sandbox: no scripts, no same origin.
      this.preview.set({ subject, html: this.sanitizer.bypassSecurityTrustHtml(html) });
    });
  }

  protected sendTest() {
    if (this.to.invalid) return;
    this.sent.set('');
    void this.task.run(async () => {
      await this.api.test(this.eventId(), this.to.value);
      this.sent.set(`Teste enviado para ${this.to.value}. Confira também o spam.`);
    });
  }
}
