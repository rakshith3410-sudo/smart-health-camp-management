// setup-db.js
// Creates the tables in the database WITHOUT deleting any data.
// Run it with:  npm run setup-db
// (seed.js also creates the tables, so you only need this if you don't want demo data.)

const db = require('./db');

db.createTables()
  .then(() => {
    console.log('Tables are ready.');
    return db.pool.end();
  })
  .catch(err => {
    console.error('Setup failed:', err);
    process.exit(1);
  });
