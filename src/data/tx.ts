/** Aborta una transacción y lanza el error indicado (sin dejar promesas rechazadas sin manejar). */
export async function abortWith(tx: { abort(): void; done: Promise<void> }, error: Error): Promise<never> {
  tx.abort();
  await tx.done.catch(() => undefined);
  throw error;
}
