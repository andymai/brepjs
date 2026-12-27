interface Deletable {
  delete(): void;
}

/** Run `fn` and delete each object that it passes to `own`, last first, also when `fn` throws. */
export function withOwned<R>(fn: (own: <T extends Deletable>(object: T) => T) => R): R {
  const owned: Deletable[] = [];
  try {
    return fn((object) => {
      owned.push(object);
      return object;
    });
  } finally {
    for (const object of owned.reverse()) object.delete();
  }
}
