ALTER TABLE world_attempts ADD COLUMN accepted_saved_level INTEGER
    CHECK(accepted_saved_level BETWEEN 1 AND 334);
