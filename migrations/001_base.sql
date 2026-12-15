CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX ix_sessions_expiry ON sessions(expires_at);

CREATE TABLE categories (id TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE) STRICT;
CREATE TABLE tags (id TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE) STRICT;

CREATE TABLE listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  city TEXT NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('excellent', 'good', 'fair')),
  mode TEXT NOT NULL CHECK (mode IN ('gift','swap')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reserved','completed','archived')),
  search_text TEXT NOT NULL,
  photo TEXT,
  creation_key TEXT NOT NULL,
  creation_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, creation_key)
) STRICT;

CREATE TABLE listing_tags (
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id),
  PRIMARY KEY (listing_id, tag_id)
) STRICT;

CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL REFERENCES listings(id),
  requester_id INTEGER NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','closed','withdrawn')),
  handoff TEXT CHECK ((status = 'accepted') = (handoff IS NOT NULL)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (listing_id, requester_id)
) STRICT;

CREATE UNIQUE INDEX ux_requests_accepted ON requests(listing_id) WHERE status = 'accepted';
CREATE INDEX ix_requests_listing_status ON requests(listing_id, status, id DESC);
CREATE INDEX ix_requests_requester ON requests(requester_id, id DESC);
CREATE INDEX ix_listings_owner ON listings(owner_id, id DESC);
CREATE INDEX ix_listings_status_category ON listings(status, category_id, id DESC);
CREATE INDEX ix_listings_status_id ON listings(status, id DESC);

INSERT INTO categories VALUES
('home','Дім і побут'),('books','Книги'),('clothing','Одяг і взуття'),
('electronics','Техніка'),('hobbies','Хобі й дозвілля'),('children','Дитячі речі');
INSERT INTO tags VALUES
('pickup','Самовивіз'),('compact','Компактне'),('handmade','Ручна робота'),
('original','В оригінальній коробці'),('repair','Потребує догляду');

