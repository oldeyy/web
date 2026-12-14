-- Миграция для базы, созданной до ПР №10: добавляет фото показаний и журнал действий.
-- Если база создаётся заново из schema.sql, эта миграция не нужна.
USE meters;

ALTER TABLE readings
    ADD COLUMN photo VARCHAR(255) NULL COMMENT 'фото счётчика: путь относительно каталога uploads/' AFTER comment;

CREATE TABLE IF NOT EXISTS audit_log (
    id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id    INT UNSIGNED NULL,
    action     VARCHAR(50)  NOT NULL,
    entity     VARCHAR(30)  NULL,
    entity_id  INT UNSIGNED NULL,
    details    JSON NULL,
    ip         VARCHAR(45)  NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_action (action)
) ENGINE=InnoDB;
