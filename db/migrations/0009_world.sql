CREATE TABLE world_entries (
    game TEXT NOT NULL,
    profile TEXT NOT NULL REFERENCES profiles(id),
    alias TEXT,
    picture INTEGER NOT NULL CHECK(picture BETWEEN 0 AND 17),
    best INTEGER CHECK(best BETWEEN 0 AND 9999),
    suspended INTEGER NOT NULL DEFAULT 0 CHECK(suspended = 0 OR (alias IS NULL AND best IS NULL)),
    reset_alias TEXT,
    CHECK(alias IS NULL OR alias <> reset_alias),
    PRIMARY KEY(game, profile),
    UNIQUE(game, alias)
) STRICT;

CREATE INDEX world_rank ON world_entries(game, best DESC, alias)
    WHERE alias IS NOT NULL AND best IS NOT NULL;

CREATE TABLE world_attempts (
    game TEXT NOT NULL,
    id TEXT NOT NULL,
    profile TEXT NOT NULL,
    session TEXT NOT NULL,
    device INTEGER NOT NULL,
    rules INTEGER NOT NULL,
    start_level INTEGER NOT NULL,
    issued_ms INTEGER NOT NULL,
    expires INTEGER NOT NULL,
    score INTEGER,
    duration_ms INTEGER,
    accepted_best INTEGER,
    PRIMARY KEY(game, id),
    FOREIGN KEY(game, profile) REFERENCES world_entries(game, profile)
) STRICT;
CREATE INDEX world_player_attempts ON world_attempts(game, profile);
CREATE INDEX world_expiry ON world_attempts(expires);

CREATE TABLE world_reports (
    game TEXT NOT NULL,
    target TEXT NOT NULL,
    reporter TEXT NOT NULL,
    reason TEXT NOT NULL,
    created INTEGER NOT NULL,
    PRIMARY KEY(game, target, reporter),
    FOREIGN KEY(game, target) REFERENCES world_entries(game, profile),
    FOREIGN KEY(game, reporter) REFERENCES world_entries(game, profile)
) STRICT;
CREATE INDEX world_reporter ON world_reports(game, reporter);
