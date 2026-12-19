export function isDeadlockError(error: unknown): boolean {
  for (
    let e = error as { code?: string; cause?: unknown } | undefined;
    e;
    e = e.cause as typeof e
  ) {
    if (e.code === '40P01' || e.code === 'P2034') {
      return true;
    }
  }
  return false;
}