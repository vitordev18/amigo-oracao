import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { ApiService } from '../core/api';
import { Store } from '../core/store';
import { EventPage } from './event';

const base = { participants: 0, errors: 0, missingConfig: [], draw: null, sent: 0, failed: 0, pending: 0 };

async function render(status: object, etapa?: string, sender = 'a@x.com') {
  const event = { id: 'e1', name: 'Teste', draw_mode: 'cycle', sender_email: sender };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ApiService, useValue: { status: vi.fn(async () => status) } },
      { provide: Store, useValue: { event: vi.fn(async () => event), participants: vi.fn(async () => []) } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(EventPage);
  fixture.componentRef.setInput('id', 'e1');
  fixture.componentRef.setInput('etapa', etapa);
  const element = fixture.nativeElement as HTMLElement;
  await vi.waitFor(async () => {
    await fixture.whenStable();
    expect(element.querySelector('.next')).not.toBeNull();
  });
  return { element, navigate };
}

describe('EventPage', () => {
  it('opens the step named in the URL', async () => {
    const { element } = await render({ ...base, step: 'participants' }, '3');
    expect(element.querySelector('[aria-current=step]')!.textContent).toContain('Sorteio');
  });

  it('marks finished steps and links to the next action', async () => {
    const status = { ...base, step: 'draw', participants: 3 };
    const { element, navigate } = await render(status, '4');
    const done = [...element.querySelectorAll('.steps button.done')].map((b) => b.textContent);
    expect(done.length).toBe(1);
    expect(done[0]).toContain('Participantes');
    element.querySelector<HTMLButtonElement>('.next button')!.click();
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { etapa: 3 } }));
  });

  it('opens the settings and says what is missing when there is no sender', async () => {
    const status = { ...base, step: 'config', participants: 3, missingConfig: ['SENDER_EMAIL'] };
    const { element } = await render(status, undefined, '');
    expect(element.querySelector('details')!.open).toBe(true);
    expect(element.querySelector('.next')!.textContent).toContain('e-mail do remetente');
  });
});
