'use strict';

const { makeInteraction } = require('../../services/interactions');

module.exports = makeInteraction('cheers', { aliases: ["toast"] });
