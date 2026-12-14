/**
 * Memoiza `fn` pelo último conjunto de argumentos, comparando por referência.
 * Base dos seletores do store: mesma fatia de entrada → mesmo objeto de saída.
 */
export function memoizeByRefs<Args extends readonly unknown[], R>(
  fn: (...args: Args) => R
): (...args: Args) => R {
  let lastArgs: Args | null = null;
  let lastResult: R;
  return (...args: Args) => {
    if (
      lastArgs !== null &&
      lastArgs.length === args.length &&
      lastArgs.every((value, index) => Object.is(value, args[index]))
    ) {
      return lastResult;
    }
    lastResult = fn(...args);
    lastArgs = args;
    return lastResult;
  };
}
