package db

import (
	"database/sql"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

// DB wraps a SQLite connection.
type DB struct {
	conn *sql.DB
}

// Session represents a chat session.
type Session struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	CreatedAt time.Time `json:"createdAt"`
}

// Message represents a single message in a session.
type Message struct {
	ID        string    `json:"id"`
	SessionID string    `json:"sessionId"`
	Role      string    `json:"role"`
	Provider  string    `json:"provider,omitempty"`
	Content   string    `json:"content"`
	CreatedAt time.Time `json:"createdAt"`
}

const schema = `
CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    title      TEXT NOT NULL DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
    id         TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role       TEXT NOT NULL,
    provider   TEXT NOT NULL DEFAULT '',
    content    TEXT NOT NULL DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
`

// Open opens (or creates) the SQLite database at path and ensures tables exist.
func Open(path string) (*DB, error) {
	conn, err := sql.Open("sqlite3", path+"?_foreign_keys=on")
	if err != nil {
		return nil, err
	}
	if _, err := conn.Exec(schema); err != nil {
		return nil, err
	}
	return &DB{conn: conn}, nil
}

// CreateSession inserts a new session and returns it.
func (d *DB) CreateSession(id, title string) (Session, error) {
	_, err := d.conn.Exec(
		`INSERT INTO sessions (id, title) VALUES (?, ?)`, id, title)
	if err != nil {
		return Session{}, err
	}
	return d.GetSession(id)
}

// UpdateSessionTitle sets the title of an existing session.
func (d *DB) UpdateSessionTitle(id, title string) error {
	_, err := d.conn.Exec(`UPDATE sessions SET title = ? WHERE id = ?`, title, id)
	return err
}

// GetSession returns a single session by ID.
func (d *DB) GetSession(id string) (Session, error) {
	row := d.conn.QueryRow(
		`SELECT id, title, created_at FROM sessions WHERE id = ?`, id)
	var s Session
	var createdAt string
	if err := row.Scan(&s.ID, &s.Title, &createdAt); err != nil {
		return Session{}, err
	}
	s.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
	return s, nil
}

// GetSessions returns all sessions ordered newest first.
func (d *DB) GetSessions() ([]Session, error) {
	rows, err := d.conn.Query(
		`SELECT id, title, created_at FROM sessions ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sessions []Session
	for rows.Next() {
		var s Session
		var createdAt string
		if err := rows.Scan(&s.ID, &s.Title, &createdAt); err != nil {
			return nil, err
		}
		s.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		sessions = append(sessions, s)
	}
	return sessions, rows.Err()
}

// SaveMessage inserts a message into the database.
func (d *DB) SaveMessage(m Message) error {
	_, err := d.conn.Exec(
		`INSERT INTO messages (id, session_id, role, provider, content) VALUES (?, ?, ?, ?, ?)`,
		m.ID, m.SessionID, m.Role, m.Provider, m.Content)
	return err
}

// GetSessionMessages returns all messages for a session ordered by creation time.
func (d *DB) GetSessionMessages(sessionID string) ([]Message, error) {
	rows, err := d.conn.Query(
		`SELECT id, session_id, role, provider, content, created_at
		 FROM messages WHERE session_id = ? ORDER BY created_at ASC`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var messages []Message
	for rows.Next() {
		var m Message
		var createdAt string
		if err := rows.Scan(&m.ID, &m.SessionID, &m.Role, &m.Provider, &m.Content, &createdAt); err != nil {
			return nil, err
		}
		m.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		messages = append(messages, m)
	}
	return messages, rows.Err()
}
