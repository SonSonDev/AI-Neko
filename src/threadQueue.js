const queues = new Map();

// Sérialise les tâches par clé (thread) : chaque tâche attend la fin de la
// précédente avant de démarrer, sans bloquer les autres threads.
export function runExclusive(key, task) {
  const previous = queues.get(key) ?? Promise.resolve();
  const run = previous.then(task, task);
  queues.set(key, run.catch(() => {}));
  return run;
}
