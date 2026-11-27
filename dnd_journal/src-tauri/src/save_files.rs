use std::path::{Path, PathBuf};

use serde_json::Value;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::{Database, MIGRATOR, read_snapshot, write_snapshot};

const SIDECARS: [&str; 3] = ["-wal", "-shm", "-journal"];

#[tauri::command]
pub(crate) async fn read_journal_file(window: WebviewWindow) -> Result<Option<Value>, String> {
    let files = window
        .dialog()
        .file()
        .set_title("Import journal save")
        .add_filter("SQLite journal", &["sqlite", "sqlite3", "db"]);
    #[cfg(desktop)]
    let files = files.set_parent(&window);
    let selected = tauri::async_runtime::spawn_blocking(move || files.blocking_pick_file())
        .await
        .map_err(|error| format!("Could not open the file picker: {error}"))?;

    let Some(file) = selected else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|error| error.to_string())?;
    read_file(&path).await.map(Some)
}

async fn read_file(path: &Path) -> Result<Value, String> {
    if !path.is_file() {
        return Err("Choose a journal save file.".into());
    }

    let options = SqliteConnectOptions::new()
        .filename(path)
        .read_only(true)
        .pragma("trusted_schema", "OFF");
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .map_err(|error| format!("Could not open the selected SQLite file: {error}"))?;

    let result = async {
        let has_journal = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'journal_state')",
        )
        .fetch_one(&pool)
        .await
        .map_err(|error| format!("Could not read the selected SQLite file: {error}"))?;
        if !has_journal {
            return Err("The selected SQLite file does not contain a D&D Journal save.".into());
        }
        let snapshot = read_snapshot(&pool).await?;
        if !snapshot.is_object() {
            return Err("The selected file contains invalid journal data.".into());
        }
        Ok(snapshot)
    }
    .await;
    pool.close().await;
    result
}

#[tauri::command]
pub(crate) async fn export_journal_file(
    window: WebviewWindow,
    db: State<'_, Database>,
    snapshot: Value,
) -> Result<bool, String> {
    let files = window
        .dialog()
        .file()
        .set_title("Export journal save")
        .set_file_name("journal-backup.sqlite")
        .add_filter("SQLite journal", &["sqlite"]);
    #[cfg(desktop)]
    let files = files.set_parent(&window);
    let selected = tauri::async_runtime::spawn_blocking(move || files.blocking_save_file())
        .await
        .map_err(|error| format!("Could not open the save dialog: {error}"))?;

    let Some(file) = selected else {
        return Ok(false);
    };
    let path = file.into_path().map_err(|error| error.to_string())?;
    export_file(&path, &db.path, &snapshot).await?;
    Ok(true)
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(suffix);
    name.into()
}

fn check_export_destination(path: &Path, live_path: &Path) -> Result<(), String> {
    let name = path
        .file_name()
        .ok_or("Choose a file name for the export.")?;
    let directory = path
        .parent()
        .ok_or("Choose a folder for the export.")?
        .canonicalize()
        .map_err(|error| format!("Could not open the export folder: {error}"))?;
    let destination = directory.join(name);
    let resolved = destination
        .canonicalize()
        .unwrap_or_else(|_| destination.clone());
    let live = live_path
        .canonicalize()
        .map_err(|error| format!("Could not locate the active journal: {error}"))?;

    for suffix in std::iter::once("").chain(SIDECARS) {
        let active = with_suffix(&live, suffix);
        if resolved == active
            || (cfg!(windows)
                && resolved
                    .as_os_str()
                    .eq_ignore_ascii_case(active.as_os_str()))
        {
            return Err("Choose a different file from the active journal database.".into());
        }
    }

    for suffix in SIDECARS {
        if with_suffix(&destination, suffix)
            .try_exists()
            .map_err(|error| format!("Could not check the export destination: {error}"))?
        {
            return Err(
                "The destination has SQLite companion files. Choose another file name.".into(),
            );
        }
    }

    Ok(())
}

async fn export_file(path: &Path, live_path: &Path, snapshot: &Value) -> Result<(), String> {
    check_export_destination(path, live_path)?;
    let directory = path.parent().ok_or("Choose a folder for the export.")?;
    let temporary = tempfile::NamedTempFile::new_in(directory)
        .map_err(|error| format!("Could not create the export file: {error}"))?
        .into_temp_path();

    let options = SqliteConnectOptions::new()
        .filename(&temporary)
        .journal_mode(SqliteJournalMode::Delete);
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .map_err(|error| format!("Could not open the export database: {error}"))?;

    let result = async {
        MIGRATOR
            .run(&pool)
            .await
            .map_err(|error| format!("Could not initialize the export database: {error}"))?;
        write_snapshot(&pool, snapshot).await
    }
    .await;
    pool.close().await;
    result?;

    // Publish the complete database in one move, including when replacing an old export.
    temporary
        .persist(path)
        .map_err(|error| format!("Could not save the export file: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn exports_a_standalone_journal_and_protects_existing_saves() {
        tauri::async_runtime::block_on(async {
            let directory = tempfile::tempdir().unwrap();
            let live = directory.path().join("journal.sqlite");
            std::fs::write(&live, b"active database").unwrap();
            let export = directory.path().join("журнал.sqlite");
            let first = json!({"backpack": [{"name": "Ромашка"}]});
            let second = json!({"recipes": [], "drawings": {}});

            export_file(&export, &live, &first).await.unwrap();
            assert_eq!(read_file(&export).await.unwrap(), first);
            assert!(export_file(&export, &live, &Value::Null).await.is_err());
            assert_eq!(read_file(&export).await.unwrap(), first);

            export_file(&export, &live, &second).await.unwrap();
            assert_eq!(read_file(&export).await.unwrap(), second);
            for suffix in SIDECARS {
                assert!(!with_suffix(&export, suffix).exists());
            }

            assert!(export_file(&live, &live, &first).await.is_err());
            assert!(
                export_file(&with_suffix(&live, "-wal"), &live, &first)
                    .await
                    .is_err()
            );
            assert_eq!(std::fs::read(&live).unwrap(), b"active database");

            let pool = SqlitePoolOptions::new()
                .connect_with(SqliteConnectOptions::new().filename(&export))
                .await
                .unwrap();
            MIGRATOR.run(&pool).await.unwrap();
            assert_eq!(read_snapshot(&pool).await.unwrap(), second);
            pool.close().await;
        });
    }

    #[test]
    fn rejects_files_without_journal_data() {
        tauri::async_runtime::block_on(async {
            let directory = tempfile::tempdir().unwrap();
            let path = directory.path().join("unrelated.sqlite");
            let pool = SqlitePoolOptions::new()
                .connect_with(
                    SqliteConnectOptions::new()
                        .filename(&path)
                        .create_if_missing(true),
                )
                .await
                .unwrap();
            sqlx::query("CREATE TABLE unrelated (value TEXT)")
                .execute(&pool)
                .await
                .unwrap();
            pool.close().await;

            assert!(
                read_file(&path)
                    .await
                    .unwrap_err()
                    .contains("does not contain")
            );
            std::fs::write(&path, b"not SQLite").unwrap();
            assert!(read_file(&path).await.is_err());
        });
    }
}
