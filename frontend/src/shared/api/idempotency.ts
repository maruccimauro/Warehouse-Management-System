import { useCallback, useRef, useState } from 'react';
import { ApiError } from './ApiError';

// Clave de idempotencia (ADR-007). crypto.randomUUID requiere contexto seguro: localhost en
// desarrollo y HTTPS en producción.
export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

// Sin respuesta que diga si el servidor registró el envío: falla de red, proxy sin respuesta o
// la misma clave todavía en proceso. Un 503 o un 500 no entran: el servidor responde después de
// revertir la transacción, así que el envío seguro no quedó registrado.
export function isOutcomeUnknown(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 502 || error.status === 504 || error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS')
  );
}

// Se lanza sin enviar nada cuando, con un envío anterior sin resultado, el documento cambió.
export class UnconfirmedSubmissionChanged extends Error {
  constructor() {
    super('El documento cambió con un envío anterior sin resultado.');
    this.name = 'UnconfirmedSubmissionChanged';
  }
}

export interface IdempotentDocument {
  // Envía el cuerpo con la clave del documento. request recibe la clave y hace la petición.
  send: <TResult>(body: unknown, request: (key: string) => Promise<TResult>) => Promise<TResult>;
  // Hay un envío sin resultado: la pantalla bloquea la edición y solo admite reenviarlo igual.
  unconfirmed: boolean;
}

// Una clave por documento (ADR-007; decisión A4 del usuario del 30/11/2026): la misma mientras
// el documento está abierto, cambie lo que cambie, y una nueva solo cuando se contabiliza. El
// servidor guarda la clave únicamente con una respuesta 2xx, así que corregir un dato después
// de un rechazo (stock insuficiente, ubicación bloqueada) reenvía con la misma clave sin error.
// Si un envío queda sin resultado, el documento se congela: el reenvío idéntico devuelve la
// operación ya registrada en lugar de repetirla, y un cambio no se envía, porque con la misma
// clave el servidor lo rechazaría (IDEMPOTENCY_KEY_REUSED) y con otra podría duplicarla.
export function useIdempotentDocument(): IdempotentDocument {
  const key = useRef(createIdempotencyKey());
  const pending = useRef<string | undefined>(undefined);
  const [unconfirmed, setUnconfirmed] = useState(false);

  const send = useCallback(async <TResult,>(body: unknown, request: (key: string) => Promise<TResult>): Promise<TResult> => {
    const serialized = JSON.stringify(body);

    if (pending.current !== undefined && pending.current !== serialized) {
      throw new UnconfirmedSubmissionChanged();
    }

    try {
      const result = await request(key.current);

      key.current = createIdempotencyKey();
      pending.current = undefined;
      setUnconfirmed(false);

      return result;
    } catch (error) {
      pending.current = isOutcomeUnknown(error) ? serialized : undefined;
      setUnconfirmed(pending.current !== undefined);

      throw error;
    }
  }, []);

  return { send, unconfirmed };
}
