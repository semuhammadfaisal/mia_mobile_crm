const fs = require('fs');
const path = require('path');
const Migration = require('../models/Migration');

async function runMigrations() {
  const directory = path.resolve(process.cwd(), 'migrations');
  const files = fs.readdirSync(directory).filter((file) => /^\d+.*\.js$/.test(file)).sort();
  for (const file of files) {
    const migration = require(path.join(directory, file)); // eslint-disable-line global-require, import/no-dynamic-require
    if (await Migration.exists({ id: migration.id })) continue;
    await migration.up();
    await Migration.create({ id: migration.id });
    console.log(`Applied migration ${migration.id}`);
  }
}
module.exports = { runMigrations };
