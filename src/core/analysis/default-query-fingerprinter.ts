import { createHash } from 'node:crypto';
import type { QueryFingerprinter } from '../contracts/query-fingerprinter.js';

export function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Lleva los parámetros a una forma estable y serializable: ordena claves, codifica
 * tipos que JSON no cubre y corta las referencias circulares. Los args de Prisma
 * pueden traer estructuras cíclicas, y un desbordamiento de pila aquí rompería el
 * test con un error que no dice nada.
 */
export function normalizeParameters(parameters: readonly unknown[]): unknown[] {
  const seen = new WeakSet<object>();
  return parameters.map((parameter) => normalizeValue(parameter, seen));
}

function normalizeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'bigint') {
    return { __type: 'bigint', value: value.toString() };
  }

  if (typeof value === 'function') {
    return { __type: 'function', name: value.name };
  }

  if (typeof value === 'symbol') {
    return { __type: 'symbol', value: value.toString() };
  }

  if (value instanceof Date) {
    return { __type: 'date', value: value.toISOString() };
  }

  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    return { __type: 'buffer', length: value.length, hash: hash(value.toString('base64')) };
  }

  if (ArrayBuffer.isView(value)) {
    const bytes = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    return { __type: 'typedarray', length: bytes.length, hash: hash(bytes.toString('base64')) };
  }

  if (typeof value === 'object') {
    if (seen.has(value)) {
      return { __type: 'circular' };
    }
    seen.add(value);

    try {
      if (Array.isArray(value)) {
        return value.map((item) => normalizeValue(item, seen));
      }

      const record = value as Record<string, unknown>;
      const sortedKeys = Object.keys(record).sort();
      const normalized: Record<string, unknown> = {};
      for (const key of sortedKeys) {
        normalized[key] = normalizeValue(record[key], seen);
      }
      return normalized;
    } finally {
      // Solo cortamos ciclos, no repeticiones: el mismo objeto en dos ramas
      // hermanas debe normalizarse igual en ambas.
      seen.delete(value);
    }
  }

  return value;
}

/** Clave estable de un conjunto de parámetros, apta para agrupar y comparar. */
export function parameterSetKey(parameters: readonly unknown[]): string {
  return hash(JSON.stringify(normalizeParameters(parameters)));
}

export class DefaultQueryFingerprinter implements QueryFingerprinter {
  structural(normalizedSql: string): string {
    return hash(normalizedSql);
  }

  exact(normalizedSql: string, parameters: readonly unknown[]): string {
    return hash(
      JSON.stringify({
        sql: normalizedSql,
        parameters: normalizeParameters(parameters),
      }),
    );
  }
}
