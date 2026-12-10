import './config/env.js';
import app from './app.js';
import { disconnectStore, initializeStore, isDemoMode } from './services/store.js';
import { initializePlacementGraph, resumeInterruptedTasks, shutdownPlacementGraph } from './agents/placementGraph.js';

const port = Number(process.env.PORT) || 5000;
await initializeStore();
await initializePlacementGraph();
await resumeInterruptedTasks();

const server = app.listen(port, () => {
  console.log(`PlaceMate API listening on http://localhost:${port} (${isDemoMode() ? 'demo mode' : 'live integrations'})`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down PlaceMate API.`);
  server.close(async () => {
    await shutdownPlacementGraph();
    await disconnectStore();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
