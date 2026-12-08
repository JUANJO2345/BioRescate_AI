import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.httpPort, () => {
  console.log(`BioRescate AI API escuchando en http://localhost:${env.httpPort}`);
});
