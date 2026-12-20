CREATE TABLE listing_photos (
  id TEXT PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 3),
  data BLOB,
  asset TEXT,
  CHECK((data IS NOT NULL) <> (asset IS NOT NULL)),
  UNIQUE(listing_id,position)
) STRICT;

CREATE TABLE favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id,listing_id)
) STRICT;

ALTER TABLE requests ADD COLUMN offered_listing_id INTEGER REFERENCES listings(id);
ALTER TABLE requests ADD COLUMN resolution TEXT CHECK(resolution IN ('reserved','declined','canceled','archive'));
ALTER TABLE requests ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0);
CREATE INDEX ix_requests_offered ON requests(offered_listing_id) WHERE offered_listing_id IS NOT NULL;
CREATE UNIQUE INDEX ux_offered_accepted ON requests(offered_listing_id) WHERE status='accepted' AND offered_listing_id IS NOT NULL;

UPDATE listings SET photo='/assets/photos/' || substr(photo,9)
WHERE photo IN ('/assets/lamp.webp','/assets/books.webp','/assets/backpack.webp',
  '/assets/chair.webp','/assets/mug.webp','/assets/camera.webp');

