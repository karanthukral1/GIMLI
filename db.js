// Minimal file-backed "database". No external DB engine required —
// good for a small store / demo. Swap this module out for a real
// database client later without touching the route files.
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

function ensureSeeded() {
  if (!fs.existsSync(DB_PATH)) {
    require('./seed.js'); // running seed.js also writes the file
  }
}

function read() {
  ensureSeeded();
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function write(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

module.exports = { read, write };
