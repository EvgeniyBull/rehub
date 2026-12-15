import { parentPort, workerData } from 'node:worker_threads';
import { openDatabase } from '../src/data/database.mjs';
import { Problem } from '../src/domain/errors.mjs';
import { acceptRequest } from '../src/requests/service.mjs';

const db = openDatabase(workerData.path);
const signal = new Int32Array(workerData.gate);
try {
  parentPort?.postMessage('ready');
  while (Atomics.load(signal, 0) < 2) {
    const count = Atomics.load(signal, 0);
    if (count < 2) Atomics.wait(signal, 0, count, 1000);
  }
  acceptRequest(db, 1, workerData.id, 'Зустрінемося біля бібліотеки.');
  parentPort?.postMessage(200);
} catch (error) {
  if (!(error instanceof Problem)) throw error;
  parentPort?.postMessage(error.status);
} finally {
  db.close();
}
