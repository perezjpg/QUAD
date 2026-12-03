'use strict';

const { makeInteraction } = require('../../services/interactions');

module.exports = makeInteraction('wave', { aliases: ["greet"] });
