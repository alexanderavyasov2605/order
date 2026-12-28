CREATE TABLE IF NOT EXISTS takto_cash_expenses (
 owner TEXT NOT NULL,
 id TEXT NOT NULL,
 payload TEXT NOT NULL,
 PRIMARY KEY(owner,id)
);
