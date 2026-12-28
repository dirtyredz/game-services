CREATE TABLE family_progress (
    board INTEGER NOT NULL REFERENCES boards(id),
    canonical TEXT NOT NULL,
    reached_level INTEGER NOT NULL CHECK (reached_level BETWEEN 1 AND 334),
    owned_ids TEXT NOT NULL CHECK (
        length(CAST(owned_ids AS BLOB)) <= 1024 AND json_valid(owned_ids)
        AND json_type(owned_ids) = 'array' AND json_array_length(owned_ids) <= 18
    ),
    PRIMARY KEY (board, canonical)
) STRICT;
