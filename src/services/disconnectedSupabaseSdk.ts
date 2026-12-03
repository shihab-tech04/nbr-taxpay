// Only the explicit disconnected production build resolves this module.
// The normal SDK remains in use for every connected build.
// Fail closed if any future code tries to instantiate a hosted client.
export function createClient(..._args: unknown[]): never {
  throw new Error('Hosted client is unavailable in the disconnected build.');
}
