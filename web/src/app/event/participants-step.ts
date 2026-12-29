import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, Validation } from '../core/api';
import { parseParticipantsCsv } from '../core/csv-import';
import { Participant, Store } from '../core/store';
import { createTask } from '../core/task';

@Component({
  selector: 'app-participants-step',
  imports: [ReactiveFormsModule],
  template: `
    <section class="card">
      <h2>Importar CSV</h2>
      <p class="muted">
        Colunas nome, email e excluir (opcional: e-mails que a pessoa não pode tirar, separados por ;). Exemplo:
      </p>
      <pre>nome,email,excluir
Ana,ana&#64;exemplo.com,bia&#64;exemplo.com
Bia,bia&#64;exemplo.com,</pre>
      <label>Arquivo CSV
        <input type="file" accept=".csv,text/csv" (change)="read($event)" />
      </label>
      @if (csv(); as file) {
        @for (message of file.errors; track $index) { <p class="error">{{ message }}</p> }
        @for (message of file.warnings; track $index) { <p class="muted">{{ message }}</p> }
        <p>{{ file.rows.length }} participante(s) válido(s) no arquivo.</p>
        <div class="scroll">
          <table>
            <thead><tr><th>Nome</th><th>E-mail</th><th>Não pode tirar</th></tr></thead>
            <tbody>
              @for (row of file.rows; track row.email) {
                <tr><td>{{ row.name }}</td><td>{{ row.email }}</td><td>{{ row.excludes.join(', ') }}</td></tr>
              }
            </tbody>
          </table>
        </div>
        <button type="button" [disabled]="task.busy() || file.errors.length > 0 || !file.rows.length" (click)="importCsv()">
          Substituir lista
        </button>
      }
    </section>

    <section class="card">
      <h2>{{ editing() ? 'Editar participante' : 'Adicionar participante' }}</h2>
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <label>Nome <input formControlName="name" /></label>
          <label>E-mail <input type="email" formControlName="email" /></label>
        </div>
        <fieldset>
          <legend>Não pode tirar (nem ser tirado por)</legend>
          @for (p of list(); track p.id) {
            @if (p.id !== editing()) {
              <label class="check">
                <input type="checkbox" [checked]="form.controls.excludes.value.includes(p.email)" (change)="toggle(p.email)" />
                {{ p.name }}
              </label>
            }
          } @empty {
            <span class="muted">Disponível depois de cadastrar outras pessoas.</span>
          }
        </fieldset>
        <div class="row">
          <button type="submit" [disabled]="form.invalid || task.busy()">Salvar</button>
          @if (editing()) { <button type="button" class="secondary" (click)="reset()">Cancelar</button> }
        </div>
      </form>
    </section>

    <section class="card">
      <h2>Lista ({{ list().length }})</h2>
      <p class="error" role="alert">{{ task.error() }}</p>
      <div class="scroll">
        <table class="stack">
          <thead><tr><th>Nome</th><th>E-mail</th><th>Restrições</th><th><span class="muted">Ações</span></th></tr></thead>
          <tbody>
            @for (p of list(); track p.id) {
              <tr>
                <td>{{ p.name }}</td><td>{{ p.email }}</td><td [attr.data-label]="p.excludes.length ? 'Não tira' : null">{{ p.excludes.join(', ') }}</td>
                <td class="row">
                  <button type="button" class="secondary" (click)="edit(p)">Editar</button>
                  <button type="button" class="secondary" [disabled]="task.busy()" (click)="remove(p)">Remover</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="muted">{{ task.busy() ? 'Carregando…' : 'Nenhum participante. Importe um CSV ou adicione acima.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="row">
        <button type="button" [disabled]="task.busy()" (click)="validate()">Validar lista</button>
        <label class="check"><input type="checkbox" #mx (change)="checkMx.set(mx.checked)" /> Verificar se os domínios recebem e-mail (MX)</label>
      </div>
      @if (validation(); as result) {
        @for (message of result.errors; track $index) { <p class="error">{{ message }}</p> }
        @for (message of result.warnings; track $index) { <p class="muted">{{ message }}</p> }
        @if (!result.errors.length) { <p class="ok">Nenhum erro bloqueante em {{ result.total }} participante(s).</p> }
      }
    </section>
  `,
})
export class ParticipantsStep implements OnInit {
  readonly eventId = input.required<string>();
  readonly updated = output<void>();
  private readonly store = inject(Store);
  private readonly api = inject(ApiService);
  protected readonly task = createTask();
  protected readonly list = signal<Participant[]>([]);
  protected readonly csv = signal<ReturnType<typeof parseParticipantsCsv> | null>(null);
  protected readonly validation = signal<Validation | null>(null);
  protected readonly editing = signal<string | undefined>(undefined);
  protected readonly checkMx = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email]],
    excludes: [[] as string[]],
  });

  ngOnInit() {
    void this.task.run(() => this.reload());
  }

  private async reload() {
    this.validation.set(null);
    this.list.set(await this.store.participants(this.eventId()));
    this.updated.emit();
  }

  protected async read(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.csv.set(file ? parseParticipantsCsv(await file.text()) : null);
  }

  protected importCsv() {
    const rows = this.csv()?.rows ?? [];
    if (this.list().length && !confirm(`Substituir os ${this.list().length} participantes atuais?`)) return;
    void this.task.run(async () => {
      await this.store.replaceParticipants(this.eventId(), rows);
      this.csv.set(null);
      await this.reload();
    });
  }

  protected toggle(email: string) {
    const control = this.form.controls.excludes;
    const value = control.value;
    control.setValue(value.includes(email) ? value.filter((e) => e !== email) : [...value, email]);
  }

  protected edit(p: Participant) {
    this.editing.set(p.id);
    this.form.setValue({ name: p.name, email: p.email, excludes: p.excludes });
  }

  protected reset() {
    this.editing.set(undefined);
    this.form.reset();
  }

  protected save() {
    const { name, email, excludes } = this.form.getRawValue();
    void this.task.run(async () => {
      const row = { name: name.trim(), email: email.trim().toLowerCase(), excludes };
      await this.store.saveParticipant(this.eventId(), row, this.editing());
      this.reset();
      await this.reload();
    });
  }

  protected remove(p: Participant) {
    if (!confirm(`Remover ${p.name}?`)) return;
    void this.task.run(async () => {
      await this.store.removeParticipants([p.id]);
      await this.reload();
    });
  }

  protected validate() {
    void this.task.run(async () => {
      this.validation.set(await this.api.validate(this.eventId(), this.checkMx()));
    });
  }
}
