-- DATA-001: a foreign key whose first index also has a column that is NULL in the new row.
-- Run only against an empty, throwaway database.
CREATE TABLE parent (id BIGINT NOT NULL PRIMARY KEY);
INSERT INTO parent VALUES (1);

-- A: the only usable index has a second column (like orders.created_by)
CREATE TABLE child_a (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    parent_id BIGINT NOT NULL,
    extra VARCHAR(80) NULL,
    UNIQUE KEY uk_a (parent_id, extra),
    CONSTRAINT fk_a FOREIGN KEY (parent_id) REFERENCES parent (id)
);
-- B: the same with an additional index on the foreign key column alone. It does not help
CREATE TABLE child_b (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    parent_id BIGINT NOT NULL,
    extra VARCHAR(80) NULL,
    UNIQUE KEY uk_b (parent_id, extra),
    INDEX idx_b (parent_id),
    CONSTRAINT fk_b FOREIGN KEY (parent_id) REFERENCES parent (id)
);
-- C: the table as it is, and the index added later, as a migration would do it
CREATE TABLE child_c LIKE child_a;
ALTER TABLE child_c ADD CONSTRAINT fk_c FOREIGN KEY (parent_id) REFERENCES parent (id);
ALTER TABLE child_c ADD INDEX idx_c (parent_id);

-- D: the correction. The unique key starts with the other column
CREATE TABLE child_d (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    parent_id BIGINT NOT NULL,
    extra VARCHAR(80) NULL,
    UNIQUE KEY uk_d (extra, parent_id),
    INDEX idx_d (parent_id),
    CONSTRAINT fk_d FOREIGN KEY (parent_id) REFERENCES parent (id)
);

-- The parent 99 does not exist. Every statement must be refused (run with --force).
INSERT INTO child_a (parent_id, extra) VALUES (99, NULL);
INSERT INTO child_a (parent_id, extra) VALUES (99, 'key');
INSERT INTO child_b (parent_id, extra) VALUES (99, NULL);
INSERT INTO child_c (parent_id, extra) VALUES (99, NULL);
INSERT INTO child_d (parent_id, extra) VALUES (99, NULL);
INSERT INTO child_a (parent_id, extra) VALUES (1, NULL);
UPDATE child_a SET parent_id = 98 WHERE parent_id = 1;

-- Expected: 0 0 0 0 0 0. A number above 0 is a wrong row that was accepted.
SELECT VERSION() AS version,
    (SELECT COUNT(*) FROM child_a WHERE parent_id = 99 AND extra IS NULL)     AS a_insert_null,
    (SELECT COUNT(*) FROM child_a WHERE parent_id = 99 AND extra IS NOT NULL) AS a_insert_key,
    (SELECT COUNT(*) FROM child_b WHERE parent_id = 99) AS b_insert_null,
    (SELECT COUNT(*) FROM child_c WHERE parent_id = 99) AS c_insert_null,
    (SELECT COUNT(*) FROM child_d WHERE parent_id = 99) AS d_insert_null,
    (SELECT COUNT(*) FROM child_a WHERE parent_id = 98) AS a_update_null;
