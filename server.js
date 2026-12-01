const path = require('path');
const express = require('express');
const { initDatabase } = require('./db/database');
const transactionsRouter = require('./routes/transactions');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/transactions', transactionsRouter);

app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API-маршрут не найден.' });
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Сервер запущен: http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Не удалось запустить приложение:', err);
    process.exit(1);
  });