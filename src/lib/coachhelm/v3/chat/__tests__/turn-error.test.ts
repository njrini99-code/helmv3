import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { MissingModelKeyError } from '../engine/model';
import { describeTurnError, TURN_ERROR_COPY } from '../turn-error';

const apiError = (status: number, message: string) => Anthropic.APIError.generate(status, { type: 'error', error: { type: 'x', message } }, message, new Headers());

describe('describeTurnError: what the coach reads when a turn fails (audit finding 3)', () => {
  it('says plainly that CoachHelm is unavailable, with no retry, for a fault only the operator can cure', () => {
    for (const words of ['Your credit balance is too low to access the Anthropic API.', 'invalid x-api-key: authentication_error', 'model_not_found: does not exist or you do not have access']) {
      const copy = describeTurnError(new Error(words));
      expect(copy, words).toEqual({ message: TURN_ERROR_COPY.unavailable, action: 'none', kind: 'model' });
    }
    expect(describeTurnError(new MissingModelKeyError())).toEqual({ message: TURN_ERROR_COPY.unavailable, action: 'none', kind: 'model' });
    expect(describeTurnError(apiError(401, 'bad key'))).toMatchObject({ action: 'none' });
  });

  it('never carries infrastructure words: no provider, account, credential or key', () => {
    for (const copy of Object.values(TURN_ERROR_COPY)) expect(copy).not.toMatch(/anthropic|provider|account|credential|api key|upstream|token|quota/i);
  });

  it('offers a retry only where a second attempt can help', () => {
    expect(describeTurnError(new Error('429 rate_limit_error: too many requests'))).toEqual({ message: TURN_ERROR_COPY.busy, action: 'retry', kind: 'model' });
    expect(describeTurnError(apiError(529, 'Overloaded'))).toMatchObject({ message: TURN_ERROR_COPY.busy, action: 'retry' });
    expect(describeTurnError(apiError(503, 'unavailable'))).toMatchObject({ message: TURN_ERROR_COPY.connection, action: 'retry' });
    expect(describeTurnError(new Anthropic.APIConnectionTimeoutError())).toMatchObject({ message: TURN_ERROR_COPY.timeout, action: 'retry' });
    expect(describeTurnError(new Anthropic.APIUserAbortError())).toMatchObject({ message: TURN_ERROR_COPY.timeout, action: 'retry' });
    expect(describeTurnError(new Error('something nobody classified'))).toEqual({ message: TURN_ERROR_COPY.generic, action: 'retry', kind: 'model' });
  });

  it('does not echo what the error said', () => {
    const copy = describeTurnError(new Error('upstream exploded: sk-ant-secret https://provider.example/billing'));
    expect(JSON.stringify(copy)).not.toMatch(/sk-ant|provider\.example|exploded/);
  });
});
