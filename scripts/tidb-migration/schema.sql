-- SarkariResultsNow: MongoDB -> TiDB (MySQL) schema. Ids keep the MongoDB ObjectId as a 24-char string.
CREATE DATABASE IF NOT EXISTS sarkariresultsnow CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
USE sarkariresultsnow;

CREATE TABLE IF NOT EXISTS quiz_categories (
  id CHAR(24) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  icon TEXT,
  extra JSON,
  UNIQUE KEY uq_quiz_categories_name (name)
);

CREATE TABLE IF NOT EXISTS quiz_subcategories (
  id CHAR(24) PRIMARY KEY,
  category_id CHAR(24) NOT NULL,
  position INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  icon TEXT,
  extra JSON,
  KEY idx_sub_category (category_id, position)
);

CREATE TABLE IF NOT EXISTS quizzes (
  id CHAR(24) PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  time_limit INT,
  total_marks INT,
  category VARCHAR(255),
  subcategory VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  question_count INT NOT NULL DEFAULT 0,
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  KEY idx_quiz_cat_sub (category, subcategory),
  KEY idx_quiz_status (status),
  KEY idx_quiz_created (created_at)
);

CREATE TABLE IF NOT EXISTS questions (
  id CHAR(24) PRIMARY KEY,
  quiz_id CHAR(24),
  position INT,            -- order inside quizzes.questions; NULL if the quiz does not list it
  text TEXT NOT NULL,
  options JSON NOT NULL,
  correct_answer VARCHAR(500),
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  KEY idx_q_quiz (quiz_id, position)
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id CHAR(24) PRIMARY KEY,
  quiz_id CHAR(24),
  user_id VARCHAR(191) NOT NULL,   -- auth user id, or mobile number for older accounts
  answers JSON,
  score DOUBLE,
  completed_at DATETIME(3),
  client_attempt_id VARCHAR(191),
  client_started_at DATETIME(3),
  client_submitted_at DATETIME(3),
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  KEY idx_att_user (user_id, completed_at),
  KEY idx_att_quiz (quiz_id),
  KEY idx_att_completed (completed_at),
  UNIQUE KEY uq_att_client (user_id, quiz_id, client_attempt_id)
);

CREATE TABLE IF NOT EXISTS auth_users (
  id CHAR(24) PRIMARY KEY,
  firebase_uid VARCHAR(191) NOT NULL,
  email VARCHAR(320),
  name VARCHAR(255),
  provider VARCHAR(100),
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME(3),
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  UNIQUE KEY uq_auth_uid (firebase_uid),
  KEY idx_auth_email (email)
);

CREATE TABLE IF NOT EXISTS mobile_users (
  id CHAR(24) PRIMARY KEY,
  name VARCHAR(255),
  mobile VARCHAR(20),
  created_at DATETIME(3),
  extra JSON,
  UNIQUE KEY uq_mobile (mobile)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id CHAR(24) PRIMARY KEY,
  fid VARCHAR(255) NOT NULL,
  last_seen_at DATETIME(3),
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  UNIQUE KEY uq_push_fid (fid)
);

CREATE TABLE IF NOT EXISTS admins (
  id CHAR(24) PRIMARY KEY,
  email VARCHAR(320) NOT NULL,
  password_hash VARCHAR(255),
  name VARCHAR(255),
  role VARCHAR(50),
  created_at DATETIME(3),
  updated_at DATETIME(3),
  extra JSON,
  UNIQUE KEY uq_admin_email (email)
);

-- Test feedback: the form after a test result, and the chat between the student and the admin.
-- The site also creates these two tables on first use (src/lib/sql/feedback-store.ts).
CREATE TABLE IF NOT EXISTS test_feedback (
  id CHAR(24) PRIMARY KEY,
  attempt_id CHAR(24) NOT NULL,
  quiz_id CHAR(24) NOT NULL,
  quiz_title VARCHAR(500),
  user_id VARCHAR(191) NOT NULL,   -- auth user id, or mobile number for older accounts (same as quiz_attempts)
  user_type VARCHAR(20) NOT NULL,  -- account | mobile
  user_name VARCHAR(255),
  rating TINYINT NOT NULL,         -- 1 to 5
  status VARCHAR(20) NOT NULL DEFAULT 'open',  -- open | replied | closed
  score DOUBLE,
  total INT,
  last_message VARCHAR(300),
  last_from VARCHAR(10) NOT NULL DEFAULT 'user',
  user_unread INT NOT NULL DEFAULT 0,
  admin_unread INT NOT NULL DEFAULT 0,
  created_at DATETIME(3),
  updated_at DATETIME(3),
  UNIQUE KEY uq_feedback_attempt (attempt_id),
  KEY idx_feedback_user (user_id, updated_at),
  KEY idx_feedback_status (status, updated_at),
  KEY idx_feedback_updated (updated_at)
);

CREATE TABLE IF NOT EXISTS test_feedback_messages (
  id CHAR(24) PRIMARY KEY,
  feedback_id CHAR(24) NOT NULL,
  sender VARCHAR(10) NOT NULL,     -- user | admin
  admin_email VARCHAR(320),
  body TEXT NOT NULL,
  created_at DATETIME(3),
  KEY idx_fbmsg_feedback (feedback_id, created_at)
);

-- Email sign up codes. Created automatically on first use by src/lib/sql/otp-store.ts.
CREATE TABLE IF NOT EXISTS email_otps (
  email VARCHAR(320) PRIMARY KEY,  -- lower-cased
  code_hash CHAR(64),              -- HMAC of email + code; NULL once used or expired by wrong tries
  expires_at DATETIME(3),
  attempts INT NOT NULL DEFAULT 0,
  send_count INT NOT NULL DEFAULT 0,
  window_start DATETIME(3),        -- start of the current one-hour send window
  last_sent_at DATETIME(3),
  created_at DATETIME(3),
  updated_at DATETIME(3)
);

CREATE TABLE IF NOT EXISTS email_otp_daily (
  day CHAR(10) PRIMARY KEY,        -- UTC date, YYYY-MM-DD
  sent INT NOT NULL DEFAULT 0
);
