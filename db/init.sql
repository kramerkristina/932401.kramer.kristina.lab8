CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    amount REAL NOT NULL CHECK (amount > 0),
    category TEXT NOT NULL CHECK (length(trim(category)) > 0),
    date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    description TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

INSERT OR IGNORE INTO transactions (id, type, amount, category, date, description) VALUES
    (1, 'income', 85000.00, 'Зарплата', '2026-11-05', 'Основная зарплата за октябрь'),
    (2, 'income', 24000.00, 'Фриланс', '2026-11-12', 'Выполнение проектного заказа'),
    (3, 'expense', 32000.00, 'Жильё и ЖКУ', '2026-11-06', 'Аренда квартиры и коммунальные услуги'),
    (4, 'expense', 11400.00, 'Продукты и кафе', '2026-11-10', 'Закупка продуктов на неделю и ужин в кафе'),
    (5, 'expense', 3800.00, 'Транспорт', '2026-11-15', 'Пополнение транспортной карты и такси'),
    (6, 'expense', 7500.00, 'Покупки', '2026-11-20', 'Одежда и товары для дома'),
    (7, 'expense', 4200.00, 'Развлечения', '2026-11-25', 'Билеты в кино и подписки на сервисы'),
    (8, 'income', 45000.00, 'Зарплата', '2026-12-01', 'Аванс за ноябрь'),
    (9, 'income', 5200.00, 'Инвестиции и кэшбэк', '2026-12-01', 'Ежемесячный кэшбэк по банковской карте'),
    (10, 'expense', 4650.00, 'Продукты и кафе', '2026-12-01', 'Продукты в супермаркете'),
    (11, 'expense', 2300.00, 'Здоровье', '2026-12-01', 'Аптека и витамины'),
    (12, 'expense', 3500.00, 'Образование', '2026-12-01', 'Оплата онлайн-курса');