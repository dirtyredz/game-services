CREATE TABLE installations (
    device INTEGER PRIMARY KEY,
    game TEXT NOT NULL,
    age TEXT NOT NULL,
    policy INTEGER NOT NULL,
    saves INTEGER NOT NULL,
    world INTEGER NOT NULL,
    revision TEXT NOT NULL
) STRICT;

CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    game TEXT NOT NULL,
    google TEXT UNIQUE,
    verifier TEXT UNIQUE,
    generation TEXT NOT NULL,
    CHECK (google IS NOT NULL OR verifier IS NOT NULL)
) STRICT;

CREATE TABLE enrollments (
    account TEXT NOT NULL REFERENCES accounts(id),
    game TEXT NOT NULL,
    PRIMARY KEY(account, game)
) STRICT;

CREATE TABLE challenges (
    device INTEGER NOT NULL,
    game TEXT NOT NULL,
    purpose TEXT NOT NULL,
    digest TEXT NOT NULL,
    expires INTEGER NOT NULL,
    PRIMARY KEY(device, game, purpose)
) STRICT;

CREATE TABLE sessions (
    device INTEGER PRIMARY KEY,
    game TEXT NOT NULL,
    account TEXT NOT NULL,
    id TEXT UNIQUE NOT NULL,
    access TEXT UNIQUE,
    refresh TEXT UNIQUE,
    authenticated INTEGER NOT NULL,
    expires INTEGER NOT NULL,
    refresh_until INTEGER NOT NULL,
    FOREIGN KEY(account, game) REFERENCES enrollments(account, game)
) STRICT;
CREATE INDEX account_sessions ON sessions(account, game);

CREATE TABLE profiles (
    id TEXT PRIMARY KEY,
    account TEXT NOT NULL,
    game TEXT NOT NULL,
    name TEXT,
    picture INTEGER,
    revision INTEGER NOT NULL,
    rules INTEGER NOT NULL,
    best INTEGER NOT NULL,
    progress INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    FOREIGN KEY(account, game) REFERENCES enrollments(account, game)
) STRICT;
CREATE INDEX account_profiles ON profiles(account, game);

CREATE TABLE acknowledgements (
    game TEXT NOT NULL,
    account TEXT NOT NULL,
    profile TEXT NOT NULL REFERENCES profiles(id),
    operation TEXT NOT NULL,
    digest TEXT NOT NULL,
    revision INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    PRIMARY KEY(account, game, operation)
) STRICT;

CREATE TABLE profile_entries (
    game TEXT NOT NULL,
    profile TEXT NOT NULL REFERENCES profiles(id),
    board INTEGER NOT NULL,
    canonical TEXT NOT NULL,
    PRIMARY KEY(board, canonical),
    UNIQUE(profile, board)
) STRICT;

CREATE TABLE support_requests (
    reference TEXT PRIMARY KEY,
    game TEXT NOT NULL,
    purpose TEXT NOT NULL,
    method TEXT NOT NULL,
    created INTEGER NOT NULL
) STRICT;

-- A failed precondition aborts the entire D1 batch, including earlier writes.
CREATE TABLE account_checks (
    game TEXT PRIMARY KEY,
    valid INTEGER NOT NULL CONSTRAINT account_precondition CHECK(valid = 1)
) STRICT;
