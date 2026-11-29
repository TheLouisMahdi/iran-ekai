import sqlite3
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from backup_sqlite import copy_checked


class BackupTests(unittest.TestCase):
    def setup_paths(self, folder):
        root = Path(folder)
        return root / "original % store.db", root / "backup.db", root / "restore.db"

    def test_online_backup_and_exact_restore_with_open_wal(self):
        with TemporaryDirectory() as folder:
            original, backup, restored = self.setup_paths(folder)
            with closing(sqlite3.connect(original)) as db:
                db.execute("PRAGMA journal_mode=WAL")
                db.execute("CREATE TABLE record(value INTEGER NOT NULL)")
                db.execute("INSERT INTO record VALUES(10)")
                db.commit()
                db.execute("INSERT INTO record VALUES(20)")
                captured = copy_checked(original, backup)
                recovered = copy_checked(backup, restored, expected_sha256=captured["sha256"])
                self.assertEqual(captured, recovered)
                with closing(sqlite3.connect(restored)) as reopened:
                    self.assertEqual(reopened.execute("SELECT value FROM record").fetchall(), [(10,)])
                self.assertFalse(backup.with_name("backup.db-wal").exists())
                self.assertEqual(backup.read_bytes(), restored.read_bytes())

    def test_bad_digest_leaves_no_snapshot(self):
        with TemporaryDirectory() as folder:
            original, backup, restored = self.setup_paths(folder)
            with closing(sqlite3.connect(original)) as db:
                db.execute("CREATE TABLE record(value INTEGER)")
            copy_checked(original, backup)
            with self.assertRaisesRegex(ValueError, "does not match"):
                copy_checked(backup, restored, expected_sha256="0" * 64)
            self.assertFalse(restored.exists())
            self.assertFalse(list(restored.parent.glob(".sqlite-snapshot-*")))

    def test_existing_destination_cannot_be_replaced(self):
        with TemporaryDirectory() as folder:
            original, backup, _ = self.setup_paths(folder)
            original.touch()
            backup.write_bytes(b"keep original content")
            with self.assertRaises(FileExistsError):
                copy_checked(original, backup)
            self.assertEqual(backup.read_bytes(), b"keep original content")

    def test_invalid_foreign_keys_fail_before_publishing(self):
        with TemporaryDirectory() as folder:
            original, backup, _ = self.setup_paths(folder)
            with closing(sqlite3.connect(original)) as db:
                with db:
                    db.execute("CREATE TABLE parent(id INTEGER PRIMARY KEY)")
                    db.execute("CREATE TABLE child(pid INTEGER REFERENCES parent(id))")
                    db.execute("INSERT INTO child VALUES(9)")
            with self.assertRaisesRegex(ValueError, "foreign-key"):
                copy_checked(original, backup)
            self.assertFalse(backup.exists())


if __name__ == "__main__":
    unittest.main()
