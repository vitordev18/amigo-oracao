import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  template: `
    <header class="brand">
      <a routerLink="/events"><img src="logo.png" alt="" width="40" height="40" /> Amigo Oração</a>
    </header>
    <router-outlet />
  `,
})
export class App {}
