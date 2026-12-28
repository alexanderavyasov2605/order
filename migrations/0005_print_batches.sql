CREATE TABLE IF NOT EXISTS takto_print_batches (
 owner TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,id)
);
