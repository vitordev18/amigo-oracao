import { TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { vi } from 'vitest';
import { ApiService } from '../core/api';
import { Store } from '../core/store';
import { MessageStep } from './message-step';
import { ParticipantsStep } from './participants-step';
import { ReportStep } from './report-step';
import { SendStep } from './send-step';

const status = { draw: { total: 2 }, sent: 0, failed: 0, pending: 2 };
const api = {
  status: vi.fn(async () => status),
  send: vi.fn(async (_id: string, dryRun: boolean) => ({
    dryRun, since: 't', total: 2, sent: 0, failed: 0, simulated: 2, pending: 0, done: true,
  })),
  preview: vi.fn(async () => ({ subject: 'S', text: 't', html: '<p style="color:red">oi</p>' })),
  report: vi.fn(async () => ({
    rows: [{ name: 'Ana', email: 'ana@x.com', status: 'pending', attempts: 0, error: null }],
  })),
};
const store = { participants: vi.fn(async () => []), replaceParticipants: vi.fn(async () => undefined) };

async function render<T>(component: Type<T>, inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiService, useValue: api },
      { provide: Store, useValue: store },
    ],
  });
  const fixture = TestBed.createComponent(component);
  fixture.componentRef.setInput('eventId', 'e1');
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    [...element.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(label))!;
  return { fixture, element, button };
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('SendStep', () => {
  it('shows count, sender and subject before a real send, and cancel sends nothing', async () => {
    const { button, element, fixture } = await render(SendStep, { from: 'org@x.com' });
    button('Enviar de verdade').click();
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('.confirm')?.textContent).toContain('Assunto: S');
    });
    expect(element.querySelector('.confirm')!.textContent).toContain('2 e-mail(s)');
    expect(element.querySelector('.confirm')!.textContent).toContain('org@x.com');
    button('Cancelar').click();
    await fixture.whenStable();
    expect(element.querySelector('.confirm')).toBeNull();
    expect(api.send).not.toHaveBeenCalled();
  });

  it('sends for real only after the confirmation button', async () => {
    const { button, fixture } = await render(SendStep, { from: 'org@x.com' });
    button('Enviar de verdade').click();
    await fixture.whenStable();
    button('Confirmar envio').click();
    await vi.waitFor(() => expect(api.send).toHaveBeenCalledWith('e1', false, undefined));
  });

  it('simulates with dryRun and no confirmation', async () => {
    const { button, element, fixture } = await render(SendStep);
    button('Simular').click();
    await fixture.whenStable();
    expect(api.send).toHaveBeenCalledWith('e1', true, undefined);
    await vi.waitFor(() => expect(element.textContent).toContain('nada foi enviado'));
  });
});

describe('ReportStep', () => {
  it('does not offer a resend before the first send', async () => {
    const { button } = await render(ReportStep, { from: 'org@x.com' });
    await vi.waitFor(() => expect(api.report).toHaveBeenCalled());
    expect(button('Reenviar').disabled).toBe(true);
  });
});

describe('ParticipantsStep', () => {
  it('blocks the import of a CSV with errors', async () => {
    const { button, element, fixture } = await render(ParticipantsStep);
    const input = element.querySelector<HTMLInputElement>('input[type=file]')!;
    const file = { text: async () => 'nome,email\nAna,ana@x.com\nBia,invalido' };
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.textContent).toContain('Linha 3');
    });
    expect(button('Substituir lista').disabled).toBe(true);
    expect(store.replaceParticipants).not.toHaveBeenCalled();
  });
});

describe('MessageStep', () => {
  it('renders the preview in a fully sandboxed iframe', async () => {
    const { element, fixture } = await render(MessageStep);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelector('iframe')?.getAttribute('srcdoc')).toContain('style="color:red"');
    });
    expect(element.querySelector('iframe')!.getAttribute('sandbox')).toBe('');
  });
});
