-- 0003_refresh_rotation.sql: remember which token replaced a rotated refresh token.
-- Only a rotated token (replaced_by set) being reused signals theft; tokens revoked by
-- logout or a password change are simply rejected.
ALTER TABLE refresh_tokens ADD COLUMN replaced_by bigint REFERENCES refresh_tokens(id);
