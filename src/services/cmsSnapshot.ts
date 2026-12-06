export function createCmsSnapshot<T>(load: () => Promise<T>, readsAllowed: () => boolean) {
  let value: T | undefined;
  let attempted = false;
  let requestedRevision = 0;
  let attemptedRevision = 0;
  let inFlight: Promise<T> | undefined;
  const listeners = new Set<(value: T) => void>();

  function read(explicit = false): Promise<T> {
    if (inFlight) return inFlight;
    if (!explicit && attempted && requestedRevision === attemptedRevision) {
      return value === undefined ? Promise.reject(new Error('CMS read already attempted')) : Promise.resolve(value);
    }
    attempted = true;
    const task = (async () => {
      while (true) {
        const revision = requestedRevision;
        attemptedRevision = revision;
        try {
          if (!readsAllowed()) throw new Error('CMS reads temporarily unavailable');
          const next = await load();
          if (revision !== requestedRevision) continue;
          value = next;
          for (const listener of listeners) listener(next);
          return next;
        } catch (error) {
          if (revision !== requestedRevision) continue;
          throw error;
        }
      }
    })();
    inFlight = task;
    const clear = () => { if (inFlight === task) inFlight = undefined; };
    void task.then(clear, clear);
    return task;
  }

  return {
    read,
    invalidate(revision: number) {
      if (revision <= requestedRevision) return;
      requestedRevision = revision;
      if (listeners.size) void read().catch(() => { /* Keep the last verified snapshot. */ });
    },
    subscribe(listener: (next: T) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
