// Petites valeurs retenues par le navigateur. Une fenêtre privée peut refuser : on continue sans.
export const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

/** Relit une valeur ; null si elle manque ou si elle est abîmée. */
export const recall = (k: string): unknown => {
  try {
    return JSON.parse(store.get(k) ?? "null");
  } catch {
    return null;
  }
};
