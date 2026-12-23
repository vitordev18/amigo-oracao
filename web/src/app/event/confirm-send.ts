import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { ApiService } from '../core/api';

/** Last look before real e-mails leave: how many, from whom, with which subject. */
@Component({
  selector: 'app-confirm-send',
  template: `
    <div class="confirm" role="group" aria-label="Confirmar envio real">
      <p><strong>Enviar {{ count() }} e-mail(s) de verdade?</strong></p>
      <p>Remetente: {{ from() || 'não configurado' }}<br />Assunto: {{ subject() }}</p>
      <p>Não há como desfazer. Depois do primeiro envio o sorteio não pode ser refeito.</p>
      <div class="row">
        <button type="button" (click)="confirmed.emit()">Confirmar envio</button>
        <button type="button" class="secondary" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </div>
  `,
})
export class ConfirmSend implements OnInit {
  readonly eventId = input.required<string>();
  readonly count = input.required<number>();
  readonly from = input.required<string>();
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
  private readonly api = inject(ApiService);
  protected readonly subject = signal('carregando…');

  ngOnInit() {
    this.api.preview(this.eventId()).then(
      (mail) => this.subject.set(mail.subject),
      () => this.subject.set('não foi possível carregar; confira na etapa Mensagem e teste'),
    );
  }
}
