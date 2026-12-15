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
CREATE INDEX IF NOT EXISTS queue_origin ON queue(origin);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE IF NOT EXISTS changes(seq INTEGER PRIMARY KEY,id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS needs(id TEXT PRIMARY KEY,geo INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS edges(a TEXT,b TEXT,kind TEXT,role TEXT,source TEXT PRIMARY KEY,evidence TEXT);
CREATE INDEX IF NOT EXISTS left_pending ON edges(a);
CREATE INDEX IF NOT EXISTS right_pending ON edges(b);
CREATE TABLE IF NOT EXISTS review(id TEXT,reason TEXT,source TEXT,PRIMARY KEY(id,reason));
CREATE TABLE IF NOT EXISTS aliases(alias TEXT PRIMARY KEY,id TEXT);
-- Only changes in pending membership count. A priority update is not an entry.
CREATE TABLE IF NOT EXISTS queue_samples(at INTEGER PRIMARY KEY,total INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS queue_events(
 seq INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT,
 delta INTEGER NOT NULL, total INTEGER NOT NULL
);
INSERT INTO queue_samples SELECT unixepoch(),count(*) FROM queue WHERE state='pending'
 HAVING NOT EXISTS(SELECT 1 FROM queue_samples);
CREATE TRIGGER IF NOT EXISTS queue_enter AFTER INSERT ON queue WHEN NEW.state='pending' BEGIN
 INSERT INTO queue_events(at,actor,delta,total) VALUES(unixepoch(),NEW.origin,1,1+coalesce((SELECT total FROM queue_events ORDER BY seq DESC LIMIT 1),(SELECT total FROM queue_samples ORDER BY at DESC LIMIT 1)));
END;
CREATE TRIGGER IF NOT EXISTS queue_transition AFTER UPDATE OF state ON queue
 WHEN (NEW.state='pending')<>(OLD.state='pending') BEGIN
 INSERT INTO queue_events(at,actor,delta,total)
 SELECT unixepoch(),NEW.id,d,d+coalesce((SELECT total FROM queue_events ORDER BY seq DESC LIMIT 1),(SELECT total FROM queue_samples ORDER BY at DESC LIMIT 1))
 FROM (SELECT CASE WHEN NEW.state='pending' THEN 1 ELSE -1 END d);
END;
CREATE TRIGGER IF NOT EXISTS queue_leave AFTER DELETE ON queue WHEN OLD.state='pending' BEGIN
 INSERT INTO queue_events(at,actor,delta,total) VALUES(unixepoch(),OLD.id,-1,coalesce((SELECT total FROM queue_events ORDER BY seq DESC LIMIT 1),(SELECT total FROM queue_samples ORDER BY at DESC LIMIT 1))-1);
END;
CREATE TABLE IF NOT EXISTS protected_people(id TEXT PRIMARY KEY,source TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS link_counts(seq INTEGER PRIMARY KEY,at INTEGER NOT NULL,total INTEGER NOT NULL);
INSERT INTO link_counts(at,total) SELECT unixepoch(),(SELECT count(*) FROM links) WHERE NOT EXISTS(SELECT 1 FROM link_counts);
CREATE TRIGGER IF NOT EXISTS link_plus AFTER INSERT ON links BEGIN
 INSERT INTO link_counts(at,total) SELECT unixepoch(),total+1 FROM link_counts ORDER BY seq DESC LIMIT 1;
END;
CREATE TRIGGER IF NOT EXISTS link_minus AFTER DELETE ON links BEGIN
 INSERT INTO link_counts(at,total) SELECT unixepoch(),total-1 FROM link_counts ORDER BY seq DESC LIMIT 1;
END;
