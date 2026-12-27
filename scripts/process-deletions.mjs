import { processDeletion, reapplyDeletionMarkers } from "../src/server/deletion/worker.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--restore")) {
  process.stderr.write("Usage: node --env-file=.env.local scripts/process-deletions.mjs [--restore]\n");
  process.exitCode = 2;
} else {
  try {
    if (args[0] === "--restore") {
      const replayed = await reapplyDeletionMarkers();
      process.stdout.write(`Deletion markers reapplied: ${replayed}\n`);
    } else {
      let completed = 0;
      let rescheduled = 0;
      for (let count = 0; count < 100; count++) {
        const result = await processDeletion();
        if (result === "empty") break;
        if (result === "done") completed++;
        if (result === "retry") rescheduled++;
      }
      process.stdout.write(`Completed: ${completed}; scheduled for retry: ${rescheduled}\n`);
    }
  } catch {
    process.stderr.write("Deletion maintenance did not complete. Check service configuration and the private ledger.\n");
    process.exitCode = 1;
  }
}
