const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const dbPath = path.join(__dirname, 'budget.sqlite');
const initSqlPath = path.join(__dirname, 'init.sql');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Ошибка подключения к SQLite:', err.message);
    process.exit(1);
  }
});

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function initDatabase() {
  return new Promise((resolve, reject) => {
    const initSql = fs.readFileSync(initSqlPath, 'utf-8');
    db.exec(initSql, (err) => {
      if (err) {
        console.error('Ошибка инициализации БД:', err.message);
        reject(err);
      } else {
        console.log('База данных SQLite инициализирована (db/budget.sqlite)');
        resolve();
      }
    });
  });
}

module.exports = {
  db,
  dbRun,
  dbGet,
  dbAll,
  initDatabase
};