/** Error de una regla de negocio; su mensaje se puede mostrar al usuario. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}

export type FieldErrors = Record<string, string>;

/** Uno o más campos no cumplen las validaciones. */
export class ValidationError extends DomainError {
  constructor(public readonly errors: FieldErrors) {
    super(Object.values(errors)[0] ?? 'Datos inválidos');
    this.name = 'ValidationError';
  }
}

/** Se intentó eliminar un elemento que todavía tiene gastos u otros movimientos asociados. */
export class InUseError extends DomainError {
  constructor(public readonly usage: number) {
    super(
      `No se puede eliminar: tiene ${usage} ${usage === 1 ? 'registro asociado' : 'registros asociados'}. Puedes archivarlo.`,
    );
    this.name = 'InUseError';
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string) {
    super(`${entity} no encontrado`);
    this.name = 'NotFoundError';
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  if (error instanceof Error) return `Error inesperado: ${error.message}`;
  return 'Error inesperado';
}
