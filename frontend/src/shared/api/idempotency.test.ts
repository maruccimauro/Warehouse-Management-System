import { act, renderHook } from '@testing-library/react';
import { shouldRetryQuery } from '@/app/queryClient';
import { ApiError } from './ApiError';
import { UnconfirmedSubmissionChanged, useIdempotentDocument } from './idempotency';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('useIdempotentDocument', () => {
  it('usa la misma clave después de un rechazo, aunque el documento cambie, y una nueva al contabilizar', async () => {
    const { result } = renderHook(() => useIdempotentDocument());
    const keys: string[] = [];
    const rejected = new ApiError({ status: 422, code: 'INSUFFICIENT_STOCK' });

    await act(async () => {
      await expect(result.current.send({ quantity: 10 }, (key) => {
        keys.push(key);
        return Promise.reject(rejected);
      })).rejects.toBe(rejected);
    });
    expect(result.current.unconfirmed).toBe(false);

    await act(async () => {
      await result.current.send({ quantity: 8 }, (key) => {
        keys.push(key);
        return Promise.resolve('4900000001');
      });
    });
    await act(async () => {
      await result.current.send({ quantity: 8 }, (key) => {
        keys.push(key);
        return Promise.resolve('4900000002');
      });
    });

    expect(keys[0]).toMatch(uuid);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('congela el documento con un envío sin resultado: reenvía igual con la misma clave y no envía un cambio', async () => {
    const { result } = renderHook(() => useIdempotentDocument());
    const keys: string[] = [];
    const lost = new ApiError({ status: 0, code: 'NETWORK_ERROR' });

    await act(async () => {
      await expect(result.current.send({ quantity: 10 }, (key) => {
        keys.push(key);
        return Promise.reject(lost);
      })).rejects.toBe(lost);
    });
    expect(result.current.unconfirmed).toBe(true);

    const request = vi.fn(() => Promise.resolve('4900000001'));

    await act(async () => {
      await expect(result.current.send({ quantity: 12 }, request)).rejects.toBeInstanceOf(UnconfirmedSubmissionChanged);
    });
    expect(request).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.send({ quantity: 10 }, (key) => {
        keys.push(key);
        return Promise.resolve('4900000001');
      });
    });

    expect(keys[1]).toBe(keys[0]);
    expect(result.current.unconfirmed).toBe(false);
  });

  it('trata la misma clave en proceso como un resultado desconocido', async () => {
    const { result } = renderHook(() => useIdempotentDocument());
    const inProgress = new ApiError({ status: 409, code: 'IDEMPOTENCY_REQUEST_IN_PROGRESS' });

    await act(async () => {
      await expect(result.current.send({}, () => Promise.reject(inProgress))).rejects.toBe(inProgress);
    });

    expect(result.current.unconfirmed).toBe(true);
  });
});

describe('reintentos de consultas', () => {
  it('reintenta solo fallas transitorias y hasta dos veces', () => {
    const network = new ApiError({ status: 0, code: 'NETWORK_ERROR' });
    const conflict = new ApiError({ status: 503, code: 'CONCURRENCY_CONFLICT' });
    const notFound = new ApiError({ status: 404, code: 'NOT_FOUND' });

    expect(shouldRetryQuery(0, network)).toBe(true);
    expect(shouldRetryQuery(1, conflict)).toBe(true);
    expect(shouldRetryQuery(2, network)).toBe(false);
    expect(shouldRetryQuery(0, notFound)).toBe(false);
    expect(shouldRetryQuery(0, new TypeError('defecto de programación'))).toBe(false);
  });
});
