mod save_files;

use std::{path::PathBuf, time::Duration};

use serde_json::Value;
use sqlx::{
    SqlitePool,
    migrate::Migrator,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
};
use tauri::{Manager, State};

static MIGRATOR: Migrator = sqlx::migrate!("./migrations");

struct Database {
    pool: SqlitePool,
    path: PathBuf,
}

async fn read_snapshot(pool: &SqlitePool) -> Result<Value, String> {
    let payload = sqlx::query_scalar::<_, String>("SELECT payload FROM journal_state WHERE id = 1")
        .fetch_one(pool)
        .await
        .map_err(|error| format!("Failed to load journal: {error}"))?;

    serde_json::from_str(&payload).map_err(|error| format!("Invalid journal data: {error}"))
}

async fn write_snapshot(pool: &SqlitePool, snapshot: &Value) -> Result<(), String> {
    if !snapshot.is_object() {
        return Err("Journal data must be a JSON object".into());
    }

    let payload = serde_json::to_string(snapshot)
        .map_err(|error| format!("Failed to serialize journal data: {error}"))?;

    sqlx::query(
        r#"
        INSERT INTO journal_state (id, payload, updated_at)
        VALUES (1, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET
            payload = excluded.payload,
            updated_at = CURRENT_TIMESTAMP
        "#,
    )
    .bind(payload)
    .execute(pool)
    .await
    .map_err(|error| format!("Failed to save journal: {error}"))?;

    Ok(())
}

#[tauri::command]
async fn load_journal(db: State<'_, Database>) -> Result<Value, String> {
    read_snapshot(&db.pool).await
}

#[tauri::command]
async fn save_journal(db: State<'_, Database>, snapshot: Value) -> Result<(), String> {
    write_snapshot(&db.pool, &snapshot).await
}

#[tauri::command]
fn database_path(db: State<'_, Database>) -> String {
    db.path.to_string_lossy().into_owned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let directory = app.path().app_data_dir()?;

            std::fs::create_dir_all(&directory)?;

            let path = directory.join("journal.sqlite");

            let options = SqliteConnectOptions::new()
                .filename(&path)
                .create_if_missing(true)
                .journal_mode(SqliteJournalMode::Wal)
                .busy_timeout(Duration::from_secs(5));

            let pool = tauri::async_runtime::block_on(async {
                let pool = SqlitePoolOptions::new()
                    .max_connections(1)
                    .connect_with(options)
                    .await?;

                MIGRATOR.run(&pool).await?;

                Ok::<SqlitePool, Box<dyn std::error::Error>>(pool)
            })?;

            app.manage(Database { pool, path });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_journal,
            save_journal,
            database_path,
            save_files::read_journal_file,
            save_files::export_journal_file,
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start DndJournal");
}
