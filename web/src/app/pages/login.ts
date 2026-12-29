import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth';
import { createTask } from '../core/task';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <main class="narrow">
      <h1>Entrar no painel</h1>
      <form class="card" [formGroup]="form" (ngSubmit)="submit()">
        <div class="grid">
          <label>E-mail <input type="email" formControlName="email" autocomplete="username" /></label>
          <label>Senha <input type="password" formControlName="password" autocomplete="current-password" /></label>
        </div>
        <button type="submit" [disabled]="form.invalid || task.busy()">Entrar</button>
        <p class="error" role="alert">{{ task.error() }}</p>
        <p class="muted">O acesso é criado pelo administrador.</p>
      </form>
    </main>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly task = createTask();
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected submit() {
    const { email, password } = this.form.getRawValue();
    void this.task.run(async () => {
      await this.auth.signIn(email, password);
      await this.router.navigateByUrl('/events');
    });
  }
}
