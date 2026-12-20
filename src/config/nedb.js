const Datastore = require('@seald-io/nedb');
const path = require('path');

const matchesDb = new Datastore({
  filename: path.join(__dirname, '../../data/matches.db'),
  autoload: true
});

const islandsDb = new Datastore({
  filename: path.join(__dirname, '../../data/islands.db'),
  autoload: true
});

module.exports = { matchesDb, islandsDb };

