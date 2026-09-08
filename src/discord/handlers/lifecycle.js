import { messages } from '../../strings.js';

export function attachErrorLogging(client) {
  client.on('error', (err) => {
    console.error(messages.bot.clientError, err);
  });
}

export function attachProcessSignals(client) {
  process.on('unhandledRejection', (err) => {
    console.error(messages.bot.unhandledRejection, err);
  });

  async function shutdown(signal) {
    console.log(messages.bot.shuttingDown(signal));
    client.destroy();
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
