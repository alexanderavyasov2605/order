CREATE TABLE IF NOT EXISTS orders (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  due TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS orders_owner_due ON orders(owner, due, id);
