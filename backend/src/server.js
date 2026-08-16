require('dotenv').config();

async function start() {
  if (process.env.USE_IN_MEMORY_DB === 'true') {
    console.log('Using in-memory database (pg-mem) for development');
    await require('./database/memoryDb').initMemoryDatabase();
  }

  const http = require('http');
  const { WebSocketServer } = require('ws');
  const app = require('./app');
  const websocketService = require('./services/websocketService');
  const dayClosureService = require('./services/dayClosureService');

  const PORT = process.env.PORT || 5000;
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  websocketService.init(wss);

  server.listen(PORT, () => {
    console.log(`Hospital Management API running on port ${PORT}`);
    console.log(`WebSocket server: ws://localhost:${PORT}/ws`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    dayClosureService.start();
    if (process.env.USE_IN_MEMORY_DB === 'true') {
      console.log('Memory DB: data auto-saves on shutdown (set MEMORY_DB_RESET=true to wipe)');
    }
  });

  if (process.env.USE_IN_MEMORY_DB === 'true') {
    const { saveMemorySnapshot } = require('./database/memoryDb');
    const save = () => saveMemorySnapshot();
    process.on('SIGINT', async () => {
      dayClosureService.stop();
      await save();
      process.exit(0);
    });
    process.on('SIGTERM', async () => {
      dayClosureService.stop();
      await save();
      process.exit(0);
    });
    setInterval(() => { save().catch(() => {}); }, 60000);
  }
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
