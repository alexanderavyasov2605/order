CREATE TABLE IF NOT EXISTS takto_recipes (
 owner TEXT NOT NULL,id TEXT NOT NULL,name_key TEXT NOT NULL,payload TEXT NOT NULL,
 PRIMARY KEY(owner,id),UNIQUE(owner,name_key)
);
CREATE TABLE IF NOT EXISTS takto_production (
 owner TEXT NOT NULL,order_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,order_id)
);
