import { getMissingCredentials } from '../../../src/config.js';
import { createMailer } from '../../../src/mailer.js';
import { validateRows } from '../../../src/validation.js';
import { mailConfig, sampleMessage } from '../../_lib/domain.js';
import { ApiError } from '../../_lib/http.js';
import { route } from '../../_lib/route.js';

export const handler = route<{ fetchImpl?: typeof fetch; sleepImpl?: () => Promise<void> }>(
  async ({ event, body, deps }) => {
    const to = typeof body.to === 'string' ? body.to : '';
    const [target] = validateRows([{ name: 'Teste', email: to }]).participants;
    if (!target) throw new ApiError(400, 'Informe um e-mail de destino válido.');

    const config = mailConfig(event);
    const missing = getMissingCredentials(config);
    if (missing.length) throw new ApiError(400, `Configuração incompleta: ${missing.join(', ')}`);

    const sample = sampleMessage(event);
    const mailer = createMailer(config, deps);
    try {
      const result = await mailer.sendWithRetry({
        ...sample,
        subject: '[TESTE] ' + sample.subject,
        to: target.email,
        toName: 'Teste',
      });
      if (!result.ok) throw new ApiError(502, `Falha no provedor: ${result.error}`);
      return { messageId: result.messageId };
    } finally {
      await mailer.close();
    }
  },
);

export const POST = (req: Request) => handler(req);
