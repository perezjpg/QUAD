'use strict';

const fs = require('node:fs');
const path = require('node:path');
const logger = require('../core/logger');

const EVENTS_DIR = path.join(__dirname, '..', 'events');

function loadEvents(client) {
  if (!fs.existsSync(EVENTS_DIR)) {
    logger.warn('No src/events directory found.');
    return 0;
  }

  let count = 0;

  for (const file of fs.readdirSync(EVENTS_DIR).filter((f) => f.endsWith('.js'))) {
    const full = path.join(EVENTS_DIR, file);
    try {
      // A file may export one event or an array of them.
      const exported = require(full);
      for (const event of Array.isArray(exported) ? exported : [exported]) {
        if (!event?.name || typeof event.execute !== 'function') {
          logger.warn(`Skipping event ${file}: needs \`name\` and \`execute\`.`);
          continue;
        }

        const handler = (...args) =>
          Promise.resolve(event.execute(...args, client)).catch((err) => {
            logger.error(`Unhandled error in event "${event.name}":`, err);
          });

        if (event.once) client.once(event.name, handler);
        else client.on(event.name, handler);
        count += 1;
      }
    } catch (err) {
      logger.error(`Failed to load event ${file}:`, err.message);
      logger.debug(err.stack);
    }
  }

  logger.info(`Loaded ${count} event listener${count === 1 ? '' : 's'}.`);
  return count;
}

module.exports = { loadEvents };
