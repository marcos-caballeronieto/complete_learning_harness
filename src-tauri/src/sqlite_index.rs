use crate::vault_fs::{
    list_entries, read_file_metadata, read_text_file, system_time_to_iso8601,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};

pub const CURRENT_SCHEMA_VERSION: i64 = 1;
pub const CURRENT_PARSER_VERSION: i64 = 1;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IndexHealth {
    pub sqlite_version: String,
    pub fts5_enabled: bool,
    pub schema_version: i64,
    pub parser_version: i64,
    pub note_count: usize,
    pub db_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MigrationResult {
    pub previous_schema_version: i64,
    pub current_schema_version: i64,
    pub migrations_applied: usize,
    pub requires_full_reindex: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IndexedNoteInput {
    pub relative_path: String,
    pub title: String,
    pub body: String,
    pub category: Option<String>,
    pub confidentiality: String,
    pub tags: Vec<String>,
    pub created_at: Option<String>,
    pub modified_at: Option<String>,
    pub file_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub relative_path: String,
    pub title: String,
    pub snippet: String,
    pub rank: f64,
    pub category: Option<String>,
    pub confidentiality: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RebuildSummary {
    pub indexed_notes: usize,
    pub skipped_non_markdown: usize,
    pub warnings: Vec<String>,
    pub elapsed_ms: u64,
    pub db_path: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedNote {
    pub title: String,
    pub body: String,
    pub category: Option<String>,
    pub confidentiality: String,
    pub tags: Vec<String>,
    pub warning: Option<String>,
}

pub fn index_db_path(state_dir: &Path) -> PathBuf {
    state_dir.join("index.sqlite")
}

pub fn open_connection(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("No se pudo crear la carpeta del índice SQLite: {err}"))?;
    }

    let conn = Connection::open(db_path)
        .map_err(|err| format!("No se pudo abrir la base de datos SQLite: {err}"))?;

    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA synchronous = NORMAL;",
    )
    .map_err(|err| format!("No se pudieron aplicar los pragmas de SQLite: {err}"))?;

    Ok(conn)
}

fn read_meta_i64(conn: &Connection, key: &str) -> Result<Option<i64>, String> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value FROM schema_meta WHERE key = ?1",
            params![key],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al leer metadato de esquema '{key}': {err}"))?;

    match raw {
        Some(val) => val
            .parse::<i64>()
            .map(Some)
            .map_err(|err| format!("Valor numérico inválido en schema_meta '{key}': {err}")),
        None => Ok(None),
    }
}

pub fn run_migrations(conn: &mut Connection) -> Result<MigrationResult, String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );",
    )
    .map_err(|err| format!("Error creando tabla schema_meta: {err}"))?;

    let previous_schema_version = read_meta_i64(conn, "schema_version")?.unwrap_or(0);
    let previous_parser_version = read_meta_i64(conn, "parser_version")?.unwrap_or(0);

    let mut migrations_applied = 0usize;

    if previous_schema_version < 1 {
        let tx = conn
            .transaction()
            .map_err(|err| format!("No se pudo iniciar transacción de migración v1: {err}"))?;

        tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                relative_path TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                category TEXT,
                confidentiality TEXT NOT NULL DEFAULT 'public',
                created_at TEXT,
                modified_at TEXT,
                indexed_at TEXT NOT NULL,
                file_hash TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tags (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS note_tags (
                note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
                tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
                PRIMARY KEY (note_id, tag_id)
            );

            CREATE TABLE IF NOT EXISTS links (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source_note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
                target_note_id INTEGER REFERENCES notes(id) ON DELETE SET NULL,
                target_text TEXT NOT NULL,
                target_path TEXT,
                link_type TEXT NOT NULL,
                line_number INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS folders (
                relative_path TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                parent_path TEXT
            );

            CREATE TABLE IF NOT EXISTS conflicts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                original_path TEXT NOT NULL,
                conflict_path TEXT NOT NULL UNIQUE,
                detected_at TEXT NOT NULL,
                resolved_at TEXT,
                resolution TEXT
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
                title,
                body,
                content='notes',
                content_rowid='id',
                tokenize='unicode61 remove_diacritics 2'
            );

            CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
                INSERT INTO notes_fts(rowid, title, body) VALUES (new.id, new.title, new.body);
            END;

            CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
                INSERT INTO notes_fts(notes_fts, rowid, title, body) VALUES('delete', old.id, old.title, old.body);
            END;

            CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
                INSERT INTO notes_fts(notes_fts, rowid, title, body) VALUES('delete', old.id, old.title, old.body);
                INSERT INTO notes_fts(rowid, title, body) VALUES (new.id, new.title, new.body);
            END;

            INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('schema_version', '1');
            INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('parser_version', '1');",
        )
        .map_err(|err| format!("Error al aplicar migración v1 de SQLite: {err}"))?;

        tx.commit()
            .map_err(|err| format!("Error al confirmar migración v1: {err}"))?;
        migrations_applied += 1;
    }

    let requires_full_reindex = previous_schema_version != CURRENT_SCHEMA_VERSION
        || previous_parser_version != CURRENT_PARSER_VERSION;

    if previous_parser_version != CURRENT_PARSER_VERSION {
        conn.execute(
            "INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('parser_version', ?1)",
            params![CURRENT_PARSER_VERSION.to_string()],
        )
        .map_err(|err| format!("Error actualizando parser_version: {err}"))?;
    }

    Ok(MigrationResult {
        previous_schema_version,
        current_schema_version: CURRENT_SCHEMA_VERSION,
        migrations_applied,
        requires_full_reindex,
    })
}

pub fn check_health(state_dir: &Path) -> Result<IndexHealth, String> {
    let db_path = index_db_path(state_dir);
    let mut conn = open_connection(&db_path)?;
    run_migrations(&mut conn)?;

    let sqlite_version: String = conn
        .query_row("SELECT sqlite_version()", [], |row| row.get(0))
        .map_err(|err| format!("No se pudo consultar la versión de SQLite: {err}"))?;

    let mut stmt = conn
        .prepare("PRAGMA compile_options")
        .map_err(|err| format!("No se pudo consultar compile_options: {err}"))?;
    let options = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|err| format!("Error leyendo compile_options: {err}"))?;

    let mut fts5_enabled = false;
    for opt in options {
        if let Ok(name) = opt {
            if name == "ENABLE_FTS5" {
                fts5_enabled = true;
                break;
            }
        }
    }

    let note_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM notes", [], |row| row.get(0))
        .map_err(|err| format!("No se pudo contar las notas indexadas: {err}"))?;

    Ok(IndexHealth {
        sqlite_version,
        fts5_enabled,
        schema_version: CURRENT_SCHEMA_VERSION,
        parser_version: CURRENT_PARSER_VERSION,
        note_count: note_count.max(0) as usize,
        db_path: db_path.to_string_lossy().into_owned(),
    })
}

pub fn upsert_note(conn: &mut Connection, note: &IndexedNoteInput) -> Result<(), String> {
    let tx = conn
        .transaction()
        .map_err(|err| format!("Error iniciando transacción de indexado: {err}"))?;
    upsert_note_tx(&tx, note)?;
    tx.commit()
        .map_err(|err| format!("Error confirmando indexado de nota: {err}"))?;
    Ok(())
}

fn upsert_note_tx(tx: &rusqlite::Transaction<'_>, note: &IndexedNoteInput) -> Result<(), String> {
    let indexed_at = system_time_to_iso8601(SystemTime::now());
    let existing_id: Option<i64> = tx
        .query_row(
            "SELECT id FROM notes WHERE relative_path = ?1",
            params![note.relative_path],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error consultando nota existente: {err}"))?;

    let note_id = match existing_id {
        Some(id) => {
            tx.execute(
                "UPDATE notes
                 SET title = ?1, body = ?2, category = ?3, confidentiality = ?4,
                     created_at = ?5, modified_at = ?6, indexed_at = ?7, file_hash = ?8
                 WHERE id = ?9",
                params![
                    note.title,
                    note.body,
                    note.category,
                    note.confidentiality,
                    note.created_at,
                    note.modified_at,
                    indexed_at,
                    note.file_hash,
                    id
                ],
            )
            .map_err(|err| format!("Error actualizando nota en índice: {err}"))?;
            id
        }
        None => {
            tx.execute(
                "INSERT INTO notes(
                    relative_path, title, body, category, confidentiality,
                    created_at, modified_at, indexed_at, file_hash
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    note.relative_path,
                    note.title,
                    note.body,
                    note.category,
                    note.confidentiality,
                    note.created_at,
                    note.modified_at,
                    indexed_at,
                    note.file_hash
                ],
            )
            .map_err(|err| format!("Error insertando nota en índice: {err}"))?;
            tx.last_insert_rowid()
        }
    };

    tx.execute("DELETE FROM note_tags WHERE note_id = ?1", params![note_id])
        .map_err(|err| format!("Error limpiando etiquetas de nota: {err}"))?;

    for raw_tag in &note.tags {
        let tag = raw_tag.trim();
        if tag.is_empty() {
            continue;
        }
        tx.execute("INSERT OR IGNORE INTO tags(name) VALUES (?1)", params![tag])
            .map_err(|err| format!("Error insertando etiqueta '{tag}': {err}"))?;
        let tag_id: i64 = tx
            .query_row(
                "SELECT id FROM tags WHERE name = ?1",
                params![tag],
                |row| row.get(0),
            )
            .map_err(|err| format!("Error obteniendo id de etiqueta '{tag}': {err}"))?;
        tx.execute(
            "INSERT OR IGNORE INTO note_tags(note_id, tag_id) VALUES (?1, ?2)",
            params![note_id, tag_id],
        )
        .map_err(|err| format!("Error asociando etiqueta '{tag}': {err}"))?;
    }

    Ok(())
}

pub fn delete_note(conn: &Connection, relative_path: &str) -> Result<(), String> {
    conn.execute(
        "DELETE FROM notes WHERE relative_path = ?1",
        params![relative_path],
    )
    .map_err(|err| format!("Error eliminando nota del índice: {err}"))?;
    Ok(())
}

pub fn build_fts_query(raw_query: &str) -> Option<String> {
    let terms: Vec<String> = raw_query
        .split_whitespace()
        .map(|token| token.replace('"', "").trim().to_string())
        .filter(|token| !token.is_empty())
        .map(|token| format!("\"{token}\"*"))
        .collect();

    if terms.is_empty() {
        None
    } else {
        Some(terms.join(" "))
    }
}

pub fn search_fts(
    conn: &Connection,
    raw_query: &str,
    limit: usize,
) -> Result<Vec<SearchResult>, String> {
    let Some(fts_query) = build_fts_query(raw_query) else {
        return Ok(Vec::new());
    };

    let limit_i64 = limit.max(1).min(500) as i64;
    let mut stmt = conn
        .prepare(
            "SELECT
                n.relative_path,
                n.title,
                snippet(notes_fts, 1, '«', '»', '…', 16) AS snippet,
                bm25(notes_fts) AS rank,
                n.category,
                n.confidentiality
             FROM notes_fts
             JOIN notes n ON n.id = notes_fts.rowid
             WHERE notes_fts MATCH ?1
             ORDER BY rank ASC, n.relative_path ASC
             LIMIT ?2",
        )
        .map_err(|err| format!("Error preparando búsqueda FTS5: {err}"))?;

    let rows = stmt
        .query_map(params![fts_query, limit_i64], |row| {
            Ok(SearchResult {
                relative_path: row.get(0)?,
                title: row.get(1)?,
                snippet: row.get(2)?,
                rank: row.get(3)?,
                category: row.get(4)?,
                confidentiality: row.get(5)?,
            })
        })
        .map_err(|err| format!("Error ejecutando búsqueda FTS5: {err}"))?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|err| format!("Error leyendo resultado FTS5: {err}"))?);
    }
    Ok(results)
}

fn stem_title_from_path(relative_path: &str) -> String {
    Path::new(relative_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(relative_path)
        .to_string()
}

fn first_h1_heading(body: &str) -> Option<String> {
    for line in body.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("# ") {
            let heading = rest.trim();
            if !heading.is_empty() {
                return Some(heading.to_string());
            }
        }
    }
    None
}

fn strip_quotes(value: &str) -> String {
    let trimmed = value.trim();
    if (trimmed.starts_with('"') && trimmed.ends_with('"') && trimmed.len() >= 2)
        || (trimmed.starts_with('\'') && trimmed.ends_with('\'') && trimmed.len() >= 2)
    {
        trimmed[1..trimmed.len() - 1].to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn parse_markdown_for_index(relative_path: &str, content: &str) -> ParsedNote {
    let normalized = content.replace("\r\n", "\n");
    let mut title_override: Option<String> = None;
    let mut category: Option<String> = None;
    let mut confidentiality = "public".to_string();
    let mut tags: Vec<String> = Vec::new();
    let mut warning: Option<String> = None;
    let mut body = normalized.as_str();

    if let Some(after_open) = normalized.strip_prefix("---\n") {
        if let Some(end_idx) = after_open.find("\n---") {
            let fm_block = &after_open[..end_idx];
            let remainder = &after_open[end_idx + 4..];
            let valid_delimiter = remainder.is_empty() || remainder.starts_with('\n');
            if valid_delimiter {
                body = remainder.strip_prefix('\n').unwrap_or(remainder);
                let mut current_list_key: Option<String> = None;

                for raw_line in fm_block.lines() {
                    let trimmed = raw_line.trim();
                    if trimmed.is_empty() || trimmed.starts_with('#') {
                        continue;
                    }
                    if let Some(item) = trimmed.strip_prefix("- ") {
                        if current_list_key.as_deref() == Some("tags") {
                            let tag = strip_quotes(item);
                            if !tag.is_empty() {
                                tags.push(tag);
                            }
                            continue;
                        }
                    }

                    if let Some((k, v)) = trimmed.split_once(':') {
                        let key = k.trim();
                        let val = v.trim();
                        if key.is_empty() {
                            warning = Some(format!(
                                "El encabezado YAML de '{relative_path}' tiene un formato inválido; se indexará solo el contenido."
                            ));
                            title_override = None;
                            category = None;
                            confidentiality = "public".to_string();
                            tags.clear();
                            body = normalized.as_str();
                            break;
                        }
                        current_list_key = Some(key.to_string());
                        match key {
                            "title" if !val.is_empty() => title_override = Some(strip_quotes(val)),
                            "category" if !val.is_empty() => category = Some(strip_quotes(val)),
                            "confidentiality" if !val.is_empty() => {
                                let cleaned = strip_quotes(val).to_ascii_lowercase();
                                if cleaned == "private" || cleaned == "public" {
                                    confidentiality = cleaned;
                                }
                            }
                            "tags" if !val.is_empty() => {
                                if val.starts_with('[') && val.ends_with(']') {
                                    let inner = &val[1..val.len() - 1];
                                    for item in inner.split(',') {
                                        let tag = strip_quotes(item);
                                        if !tag.is_empty() {
                                            tags.push(tag);
                                        }
                                    }
                                } else {
                                    let tag = strip_quotes(val);
                                    if !tag.is_empty() {
                                        tags.push(tag);
                                    }
                                }
                            }
                            _ => {}
                        }
                    } else {
                        warning = Some(format!(
                            "El encabezado YAML de '{relative_path}' tiene un formato inválido; se indexará solo el contenido."
                        ));
                        title_override = None;
                        category = None;
                        confidentiality = "public".to_string();
                        tags.clear();
                        body = normalized.as_str();
                        break;
                    }
                }
            } else {
                warning = Some(format!(
                    "El encabezado YAML de '{relative_path}' no está delimitado correctamente; se indexará solo el contenido."
                ));
            }
        } else {
            warning = Some(format!(
                "El encabezado YAML de '{relative_path}' no está cerrado; se indexará solo el contenido."
            ));
        }
    }

    let title = title_override
        .or_else(|| first_h1_heading(body))
        .unwrap_or_else(|| stem_title_from_path(relative_path));

    ParsedNote {
        title,
        body: body.to_string(),
        category,
        confidentiality,
        tags,
        warning,
    }
}

pub fn rebuild_index_from_vault(
    vault_root: &Path,
    state_dir: &Path,
) -> Result<RebuildSummary, String> {
    let started = Instant::now();
    let entries = list_entries(vault_root, None, true)?;
    let db_path = index_db_path(state_dir);
    let mut conn = open_connection(&db_path)?;
    run_migrations(&mut conn)?;

    let mut warnings = Vec::new();
    let mut indexed_notes = 0usize;
    let mut skipped_non_markdown = 0usize;

    let tx = conn
        .transaction()
        .map_err(|err| format!("Error iniciando transacción de reindexado: {err}"))?;

    tx.execute_batch(
        "DELETE FROM note_tags;
         DELETE FROM links;
         DELETE FROM tags;
         DELETE FROM notes;
         DELETE FROM folders;",
    )
    .map_err(|err| format!("Error limpiando tablas derivadas antes de reindexar: {err}"))?;

    for entry in &entries {
        if entry.kind == "folder" {
            let parent_path = Path::new(&entry.relative_path)
                .parent()
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .filter(|p| !p.is_empty());
            tx.execute(
                "INSERT OR REPLACE INTO folders(relative_path, name, parent_path) VALUES (?1, ?2, ?3)",
                params![entry.relative_path, entry.name, parent_path],
            )
            .map_err(|err| format!("Error indexando carpeta '{}': {err}", entry.relative_path))?;
            continue;
        }

        if !entry.is_markdown {
            skipped_non_markdown += 1;
            continue;
        }

        match read_text_file(vault_root, &entry.relative_path) {
            Ok(read_res) => {
                let parsed = parse_markdown_for_index(&entry.relative_path, &read_res.content);
                if let Some(w) = parsed.warning {
                    warnings.push(w);
                }
                let meta = read_file_metadata(vault_root, &entry.relative_path)?;
                let note_input = IndexedNoteInput {
                    relative_path: entry.relative_path.clone(),
                    title: parsed.title,
                    body: parsed.body,
                    category: parsed.category,
                    confidentiality: parsed.confidentiality,
                    tags: parsed.tags,
                    created_at: meta.created_at,
                    modified_at: meta.modified_at,
                    file_hash: meta.sha256,
                };
                upsert_note_tx(&tx, &note_input)?;
                indexed_notes += 1;
            }
            Err(err) => {
                warnings.push(format!(
                    "No se pudo indexar '{}': {err}",
                    entry.relative_path
                ));
            }
        }
    }

    let rebuilt_at = system_time_to_iso8601(SystemTime::now());
    tx.execute(
        "INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('last_rebuilt_at', ?1)",
        params![rebuilt_at],
    )
    .map_err(|err| format!("Error guardando marca de reindexado: {err}"))?;

    tx.commit()
        .map_err(|err| format!("Error confirmando reindexado completo: {err}"))?;

    Ok(RebuildSummary {
        indexed_notes,
        skipped_non_markdown,
        warnings,
        elapsed_ms: started.elapsed().as_millis() as u64,
        db_path: db_path.to_string_lossy().into_owned(),
    })
}

pub fn delete_index(state_dir: &Path) -> Result<(), String> {
    let db_path = index_db_path(state_dir);
    for suffix in ["", "-wal", "-shm"] {
        let candidate = PathBuf::from(format!("{}{}", db_path.to_string_lossy(), suffix));
        if candidate.exists() {
            fs::remove_file(&candidate).map_err(|err| {
                format!(
                    "No se pudo eliminar el archivo de índice '{}': {err}",
                    candidate.display()
                )
            })?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app_state;
    use crate::vault_fs::write_text_file_atomic;
    use tempfile::TempDir;

    #[test]
    fn fts5_poc_creates_searches_and_deletes_index() {
        let dir = TempDir::new().unwrap();
        let state_dir = dir.path().join("state");

        let health = check_health(&state_dir).unwrap();
        println!("SQLite bundled version: {}, FTS5 enabled: {}", health.sqlite_version, health.fts5_enabled);
        assert!(health.fts5_enabled);
        assert_eq!(health.schema_version, CURRENT_SCHEMA_VERSION);

        {
            let mut conn = open_connection(&index_db_path(&state_dir)).unwrap();
            run_migrations(&mut conn).unwrap();

            upsert_note(
                &mut conn,
                &IndexedNoteInput {
                    relative_path: "Estudio/Gramática española.md".to_string(),
                    title: "Gramática española".to_string(),
                    body: "Los verbos regulares siguen patrones claros [[Conjugación]].".to_string(),
                    category: Some("estudio".to_string()),
                    confidentiality: "public".to_string(),
                    tags: vec!["lengua".to_string(), "gramática".to_string()],
                    created_at: None,
                    modified_at: None,
                    file_hash: "hash1".to_string(),
                },
            )
            .unwrap();

            upsert_note(
                &mut conn,
                &IndexedNoteInput {
                    relative_path: "Notas/Historia.md".to_string(),
                    title: "Historia antigua".to_string(),
                    body: "Roma y el Mediterráneo.".to_string(),
                    category: None,
                    confidentiality: "public".to_string(),
                    tags: vec![],
                    created_at: None,
                    modified_at: None,
                    file_hash: "hash2".to_string(),
                },
            )
            .unwrap();

            // Title + accent-insensitive match
            let title_hits = search_fts(&conn, "gramatica", 10).unwrap();
            assert_eq!(title_hits.len(), 1);
            assert_eq!(title_hits[0].relative_path, "Estudio/Gramática española.md");

            // Body match
            let body_hits = search_fts(&conn, "Mediterraneo", 10).unwrap();
            assert_eq!(body_hits.len(), 1);
            assert_eq!(body_hits[0].relative_path, "Notas/Historia.md");

            // Delete single note and confirm removal from FTS5
            delete_note(&conn, "Notas/Historia.md").unwrap();
            let after_delete = search_fts(&conn, "Mediterraneo", 10).unwrap();
            assert!(after_delete.is_empty());
        }

        delete_index(&state_dir).unwrap();
        assert!(!index_db_path(&state_dir).exists());
    }

    #[test]
    fn migration_test_deletes_state_and_rebuilds_from_markdown() {
        let dir = TempDir::new().unwrap();
        let vault_dir = dir.path().join("vault");
        let app_data_dir = dir.path().join("app-data");
        fs::create_dir_all(&vault_dir).unwrap();

        let note1 = "---\ncategory: estudio\ntags:\n  - español\n  - sintaxis\nconfidentiality: public\n---\n\n# Oraciones subordinadas\n\nEjemplo con [[Conectores]].\n";
        let note2 = "---\nunclosed yaml header\n# Nota sin cierre\n\nContenido buscable de respaldo.\n";
        let note3 = "# Nota simple\n\nApuntes rápidos de matemáticas.\n";

        write_text_file_atomic(&vault_dir, "Lengua/Subordinadas.md", note1, None).unwrap();
        write_text_file_atomic(&vault_dir, "Lengua/Malformada.md", note2, None).unwrap();
        write_text_file_atomic(&vault_dir, "Simple.md", note3, None).unwrap();
        fs::write(vault_dir.join("externo.txt"), "archivo externo intacto").unwrap();

        let state_dir = app_state::get_vault_state_dir(&app_data_dir, &vault_dir);
        let summary1 = rebuild_index_from_vault(&vault_dir, &state_dir).unwrap();
        assert_eq!(summary1.indexed_notes, 3);
        assert_eq!(summary1.skipped_non_markdown, 1);
        assert_eq!(summary1.warnings.len(), 1);

        // Parser version bump triggers requires_full_reindex
        {
            let mut conn = open_connection(&index_db_path(&state_dir)).unwrap();
            conn.execute(
                "INSERT OR REPLACE INTO schema_meta(key, value) VALUES ('parser_version', '0')",
                [],
            )
            .unwrap();
            let migration = run_migrations(&mut conn).unwrap();
            assert!(migration.requires_full_reindex);
        }

        // Delete entire disposable vault state directory and confirm Markdown is untouched
        app_state::delete_vault_state(&app_data_dir, &vault_dir).unwrap();
        assert!(!state_dir.exists());
        assert_eq!(
            fs::read_to_string(vault_dir.join("Lengua/Subordinadas.md")).unwrap(),
            note1
        );
        assert_eq!(
            fs::read_to_string(vault_dir.join("externo.txt")).unwrap(),
            "archivo externo intacto"
        );

        // Rebuild completely from Markdown
        let summary2 = rebuild_index_from_vault(&vault_dir, &state_dir).unwrap();
        assert_eq!(summary2.indexed_notes, 3);

        let conn = open_connection(&index_db_path(&state_dir)).unwrap();
        let hits_sub = search_fts(&conn, "subordinadas", 10).unwrap();
        assert_eq!(hits_sub.len(), 1);
        assert_eq!(hits_sub[0].relative_path, "Lengua/Subordinadas.md");

        let hits_malformed = search_fts(&conn, "respaldo", 10).unwrap();
        assert_eq!(hits_malformed.len(), 1);
        assert_eq!(hits_malformed[0].relative_path, "Lengua/Malformada.md");

        let hits_math = search_fts(&conn, "matematicas", 10).unwrap();
        assert_eq!(hits_math.len(), 1);
        assert_eq!(hits_math[0].relative_path, "Simple.md");
    }
}
