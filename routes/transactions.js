const express = require('express');
const router = express.Router();
const { dbRun, dbGet, dbAll } = require('../db/database');

const ALLOWED_TYPES = ['income', 'expense'];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validateTransactionInput(body) {
  const errors = [];
  const { type, amount, category, date, description } = body;

  if (!ALLOWED_TYPES.includes(type)) {
    errors.push('Тип операции должен быть "income" (доход) или "expense" (расход).');
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    errors.push('Сумма операции должна быть положительным числом больше 0.');
  }

  if (typeof category !== 'string' || category.trim().length === 0) {
    errors.push('Необходимо указать категорию.');
  } else if (category.trim().length > 60) {
    errors.push('Название категории не должно превышать 60 символов.');
  }

  if (typeof date !== 'string' || !DATE_REGEX.test(date) || Number.isNaN(Date.parse(date))) {
    errors.push('Дата должна быть в корректном формате ГГГГ-ММ-ДД.');
  }

  if (description !== undefined && description !== null && typeof description !== 'string') {
    errors.push('Описание должно быть строкой.');
  } else if (typeof description === 'string' && description.trim().length > 200) {
    errors.push('Описание не должно превышать 200 символов.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      type,
      amount: Math.round(parsedAmount * 100) / 100,
      category: typeof category === 'string' ? category.trim() : '',
      date,
      description: typeof description === 'string' ? description.trim() : ''
    }
  };
}

function buildFilterClause(query) {
  const conditions = [];
  const params = [];

  if (query.type && ALLOWED_TYPES.includes(query.type)) {
    conditions.push('type = ?');
    params.push(query.type);
  }

  if (query.from && DATE_REGEX.test(query.from)) {
    conditions.push('date >= ?');
    params.push(query.from);
  }

  if (query.to && DATE_REGEX.test(query.to)) {
    conditions.push('date <= ?');
    params.push(query.to);
  }

  if (query.search && query.search.trim().length > 0) {
    conditions.push('(category LIKE ? OR description LIKE ?)');
    const pattern = `%${query.search.trim()}%`;
    params.push(pattern, pattern);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { where, params };
}

// GET /api/transactions/summary — сводка баланса, категорий и динамики по месяцам
router.get('/summary', async (req, res) => {
  try {
    const periodQuery = { from: req.query.from, to: req.query.to };
    const { where, params } = buildFilterClause(periodQuery);

    const totalsRow = await dbGet(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS totalIncome,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense,
        COUNT(*) AS totalCount
       FROM transactions ${where}`,
      params
    );

    const expenseByCategory = await dbAll(
      `SELECT category, ROUND(SUM(amount), 2) AS total, COUNT(*) AS count
       FROM transactions
       ${where ? `${where} AND type = 'expense'` : `WHERE type = 'expense'`}
       GROUP BY category
       ORDER BY total DESC`,
      params
    );

    const incomeByCategory = await dbAll(
      `SELECT category, ROUND(SUM(amount), 2) AS total, COUNT(*) AS count
       FROM transactions
       ${where ? `${where} AND type = 'income'` : `WHERE type = 'income'`}
       GROUP BY category
       ORDER BY total DESC`,
      params
    );

    const monthlyStats = await dbAll(
      `SELECT
        substr(date, 1, 7) AS month,
        ROUND(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 2) AS expense
       FROM transactions
       ${where}
       GROUP BY substr(date, 1, 7)
       ORDER BY month ASC`,
      params
    );

    const totalIncome = Math.round(totalsRow.totalIncome * 100) / 100;
    const totalExpense = Math.round(totalsRow.totalExpense * 100) / 100;
    const balance = Math.round((totalIncome - totalExpense) * 100) / 100;

    res.json({
      totalIncome,
      totalExpense,
      balance,
      totalCount: totalsRow.totalCount,
      expenseByCategory,
      incomeByCategory,
      monthlyStats
    });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка расчёта сводки бюджета.' });
  }
});

// GET /api/transactions — получение списка транзакций с фильтрацией
router.get('/', async (req, res) => {
  try {
    const { where, params } = buildFilterClause(req.query);
    const rows = await dbAll(
      `SELECT id, type, amount, category, date, description
       FROM transactions
       ${where}
       ORDER BY date DESC, id DESC`,
      params
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Не удалось загрузить список транзакций.' });
  }
});

// GET /api/transactions/:id — просмотр одной транзакции
router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный идентификатор транзакции.' });
    }

    const row = await dbGet(
      'SELECT id, type, amount, category, date, description FROM transactions WHERE id = ?',
      [id]
    );

    if (!row) {
      return res.status(404).json({ error: 'Транзакция не найдена.' });
    }

    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка при получении транзакции.' });
  }
});

// POST /api/transactions — создание новой транзакции
router.post('/', async (req, res) => {
  try {
    const { isValid, errors, sanitized } = validateTransactionInput(req.body);
    if (!isValid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const result = await dbRun(
      `INSERT INTO transactions (type, amount, category, date, description)
       VALUES (?, ?, ?, ?, ?)`,
      [sanitized.type, sanitized.amount, sanitized.category, sanitized.date, sanitized.description]
    );

    const created = await dbGet(
      'SELECT id, type, amount, category, date, description FROM transactions WHERE id = ?',
      [result.lastID]
    );

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка при сохранении транзакции.' });
  }
});

// PUT /api/transactions/:id — обновление транзакции
router.put('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный идентификатор транзакции.' });
    }

    const existing = await dbGet('SELECT id FROM transactions WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Транзакция для обновления не найдена.' });
    }

    const { isValid, errors, sanitized } = validateTransactionInput(req.body);
    if (!isValid) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    await dbRun(
      `UPDATE transactions
       SET type = ?, amount = ?, category = ?, date = ?, description = ?
       WHERE id = ?`,
      [sanitized.type, sanitized.amount, sanitized.category, sanitized.date, sanitized.description, id]
    );

    const updated = await dbGet(
      'SELECT id, type, amount, category, date, description FROM transactions WHERE id = ?',
      [id]
    );

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка при обновлении транзакции.' });
  }
});

// DELETE /api/transactions/:id — удаление транзакции
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный идентификатор транзакции.' });
    }

    const result = await dbRun('DELETE FROM transactions WHERE id = ?', [id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Транзакция не найдена.' });
    }

    res.json({ message: 'Транзакция удалена.', id });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка при удалении транзакции.' });
  }
});

module.exports = router;