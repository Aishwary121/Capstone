CREATE TABLE IF NOT EXISTS users (
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('TOURIST','STAFF','POLICE','ADMIN','SUPER_ADMIN')),
 region TEXT NOT NULL DEFAULT 'Jaipur', active BOOLEAN NOT NULL DEFAULT true,
 token_version INTEGER NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tourists (
 id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
 issued_by INTEGER REFERENCES users(id), reference TEXT UNIQUE,
 phone TEXT NOT NULL, nationality TEXT NOT NULL DEFAULT 'India', photo TEXT,
 kyc_cipher TEXT NOT NULL, kyc_hash TEXT NOT NULL, kyc_salt TEXT NOT NULL,
 trip_start DATE NOT NULL, trip_end DATE NOT NULL, destinations TEXT NOT NULL,
 region TEXT NOT NULL DEFAULT 'Jaipur', sharing BOOLEAN NOT NULL DEFAULT false,
 notifications_enabled BOOLEAN NOT NULL DEFAULT true,
 lat DOUBLE PRECISION, lng DOUBLE PRECISION, accuracy DOUBLE PRECISION,
 location_at TIMESTAMPTZ, location_source TEXT, current_zones JSONB NOT NULL DEFAULT '[]',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK(trip_end >= trip_start)
);
CREATE TABLE IF NOT EXISTS digital_ids (
 id SERIAL PRIMARY KEY, tourist_id INTEGER UNIQUE NOT NULL REFERENCES tourists(id),
 chain_key TEXT NOT NULL UNIQUE, transaction_hash TEXT, contract_address TEXT,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACTIVE','REVOKED','EXPIRED','FAILED')),
 issued_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, error TEXT
);
CREATE TABLE IF NOT EXISTS emergency_contacts (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id) ON DELETE CASCADE,
 name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, relation TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS itinerary (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id) ON DELETE CASCADE,
 place TEXT NOT NULL, visit_date DATE NOT NULL, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
 notes TEXT NOT NULL DEFAULT '', completed BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS risk_zones (
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL,
 level TEXT NOT NULL CHECK(level IN ('SAFE','CAUTION','RESTRICTED')),
 description TEXT NOT NULL DEFAULT '', polygon JSONB NOT NULL,
 created_by INTEGER REFERENCES users(id), active BOOLEAN NOT NULL DEFAULT true,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS alerts (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id),
 type TEXT NOT NULL CHECK(type IN ('PANIC','GEOFENCE','WEATHER')),
 severity TEXT NOT NULL CHECK(severity IN ('HIGH','MEDIUM','LOW')),
 title TEXT NOT NULL, message TEXT NOT NULL, region TEXT NOT NULL,
 lat DOUBLE PRECISION, lng DOUBLE PRECISION, accuracy DOUBLE PRECISION, location_at TIMESTAMPTZ,
 status TEXT NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW','ASSIGNED','IN_PROGRESS','RESOLVED')),
 assigned_to INTEGER REFERENCES users(id), silent BOOLEAN NOT NULL DEFAULT false,
 dedupe_key TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), acknowledged_at TIMESTAMPTZ,
 resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS alerts_region_status ON alerts(region,status);
CREATE INDEX IF NOT EXISTS alerts_tourist_created ON alerts(tourist_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_panic ON alerts(tourist_id) WHERE type='PANIC' AND status != 'RESOLVED';
CREATE TABLE IF NOT EXISTS alert_updates (
 id SERIAL PRIMARY KEY, alert_id INTEGER NOT NULL REFERENCES alerts(id),
 user_id INTEGER REFERENCES users(id), status TEXT NOT NULL, note TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS missing_person_cases (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id),
 officer_id INTEGER NOT NULL REFERENCES users(id), region TEXT NOT NULL,
 title TEXT NOT NULL, description TEXT NOT NULL, last_seen_at TIMESTAMPTZ NOT NULL,
 last_location TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','INVESTIGATING','RESOLVED','CLOSED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS case_updates (
 id SERIAL PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES missing_person_cases(id),
 user_id INTEGER NOT NULL REFERENCES users(id), note TEXT NOT NULL, status TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS broadcast_messages (
 id SERIAL PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, region TEXT NOT NULL,
 severity TEXT NOT NULL, created_by INTEGER NOT NULL REFERENCES users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
 id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
 title TEXT NOT NULL, message TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'INFO',
 read_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id), action TEXT NOT NULL,
 resource TEXT NOT NULL, details JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS location_history (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id),
 lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, accuracy DOUBLE PRECISION,
 source TEXT NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS location_tourist_time ON location_history(tourist_id,recorded_at DESC);
CREATE TABLE IF NOT EXISTS weather_logs (
 id SERIAL PRIMARY KEY, cache_key TEXT NOT NULL, data JSONB NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS share_links (
 id SERIAL PRIMARY KEY, tourist_id INTEGER NOT NULL REFERENCES tourists(id), token_hash TEXT UNIQUE NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ, emergency BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS email_outbox (
 id SERIAL PRIMARY KEY, recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
 status TEXT NOT NULL, error TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS auth_challenges (
 id TEXT PRIMARY KEY, email TEXT NOT NULL, code_hash TEXT NOT NULL,
 purpose TEXT NOT NULL, payload JSONB NOT NULL DEFAULT '{}', attempts INTEGER NOT NULL DEFAULT 0,
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
 id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), endpoint TEXT NOT NULL UNIQUE,
 subscription JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value JSONB NOT NULL);
