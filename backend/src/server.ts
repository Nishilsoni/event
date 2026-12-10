import { createApp } from './app.js';
import { loadConfig } from './config/env.js';

const config = loadConfig(process.env);
const app = createApp({});

app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`API listening on port ${String(config.port)}`);
});
