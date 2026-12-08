-- HU-36 (REQ-NF-006 / ST-05): Impide almacenar contraseñas en texto plano o con hashes débiles en PostgreSQL
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_password_bcrypt;

ALTER TABLE users
  ADD CONSTRAINT chk_users_password_bcrypt
  CHECK (password_hash ~ '^\$2[aby]\$(1[0-9]|[2-9][0-9])\$.{53}$');
