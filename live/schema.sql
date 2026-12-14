PRAGMA busy_timeout=10000;
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS people(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, normalized TEXT NOT NULL,
 birth TEXT, death TEXT, description TEXT, source TEXT NOT NULL,
 facts TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()), fingerprint TEXT
);
CREATE INDEX IF NOT EXISTS identity_key ON people(fingerprint);
CREATE INDEX IF NOT EXISTS person_name ON people(normalized);
CREATE INDEX IF NOT EXISTS person_time ON people(created);
CREATE TABLE IF NOT EXISTS links(
 a TEXT REFERENCES people(id), b TEXT REFERENCES people(id),
 kind TEXT NOT NULL, role TEXT, source TEXT NOT NULL, evidence TEXT NOT NULL,
 PRIMARY KEY(a,b,kind), CHECK(a<>b)
);
CREATE INDEX IF NOT EXISTS by_child ON links(b);
CREATE TABLE IF NOT EXISTS labels(id TEXT PRIMARY KEY,label TEXT,lat REAL,lon REAL,source TEXT);
CREATE TABLE IF NOT EXISTS queue(id TEXT PRIMARY KEY,state TEXT NOT NULL DEFAULT 'pending',priority INTEGER,origin TEXT);
CREATE INDEX IF NOT EXISTS todo ON queue(state,priority);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY,id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS needs(id TEXT PRIMARY KEY,geo INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS edges(a TEXT,b TEXT,kind TEXT,role TEXT,source TEXT PRIMARY KEY,evidence TEXT);
CREATE INDEX IF NOT EXISTS left_pending ON edges(a);
CREATE INDEX IF NOT EXISTS right_pending ON edges(b);
CREATE TABLE IF NOT EXISTS review(id TEXT,reason TEXT,source TEXT,PRIMARY KEY(id,reason));
CREATE TABLE IF NOT EXISTS aliases(alias TEXT PRIMARY KEY,id TEXT);
