import { Routes } from '@angular/router';
import { authGuard } from './core/auth';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage) },
  {
    path: 'events',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/events').then((m) => m.EventsPage),
  },
  {
    path: 'events/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./event/event').then((m) => m.EventPage),
  },
  { path: '**', redirectTo: 'events' },
];
