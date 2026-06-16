// Simple JSON-file database using lowdb v1.
// This stores everything in db.json - good for learning/prototype use.
// For a real production app, switch to PostgreSQL/MySQL later.

const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const bcrypt = require('bcryptjs');

const adapter = new FileSync('db.json');
const db = low(adapter);

// Set default structure if db.json is empty
db.defaults({
  users: [],
  products: [],
  orders: [],
  cartCounter: 0,
  orderCounter: 0,
  productCounter: 0,
  userCounter: 0
}).write();

// Seed an admin account if none exists (mobile: 9999999999 / password: admin123)
const adminExists = db.get('users').find({ role: 'admin' }).value();
if (!adminExists) {
  const newId = db.get('userCounter').value() + 1;
  db.get('users').push({
    id: newId,
    role: 'admin',
    name: 'Admin',
    mobile: '9999999999',
    password: bcrypt.hashSync('admin123', 8),
    status: 'verified',
    language: 'en'
  }).write();
  db.set('userCounter', newId).write();
  console.log('Seeded admin account -> mobile: 9999999999 / password: admin123');
}

module.exports = db;
