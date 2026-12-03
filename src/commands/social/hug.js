'use strict';

const { makeInteraction } = require('../../services/interactions');

module.exports = makeInteraction('hug', { aliases: ["cuddle","squeeze"] });
