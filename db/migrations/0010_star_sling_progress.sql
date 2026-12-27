ALTER TABLE profiles ADD COLUMN reached_level INTEGER NOT NULL DEFAULT 1 CHECK(reached_level BETWEEN 1 AND 334);
ALTER TABLE profiles ADD COLUMN owned_ids TEXT NOT NULL DEFAULT '[]';
ALTER TABLE profiles ADD COLUMN background TEXT;
ALTER TABLE profiles ADD COLUMN launcher TEXT;
ALTER TABLE profiles ADD COLUMN balloons TEXT;

CREATE TABLE world_blocks (
    game TEXT NOT NULL,
    viewer TEXT NOT NULL,
    target TEXT NOT NULL,
    PRIMARY KEY(game, viewer, target),
    CHECK(viewer <> target),
    FOREIGN KEY(game, viewer) REFERENCES world_entries(game, profile),
    FOREIGN KEY(game, target) REFERENCES world_entries(game, profile)
) STRICT;
CREATE INDEX world_block_target ON world_blocks(game, target);
