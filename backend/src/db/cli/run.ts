import { closePool } from "../pool.js";

/** Runs a CLI task, prints a readable error, closes the pool and sets the exit code. */
export function runCli(task: () => Promise<void>): void {
  task()
    .catch((error: unknown) => {
      console.error(`\n${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    })
    .finally(() => {
      void closePool();
    });
}
