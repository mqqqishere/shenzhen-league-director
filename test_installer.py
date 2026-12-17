import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import installer as ins
import updates


class InstallationTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.pack = self.root / "更新包" / "SZLeagueDirector-v2.0.0-Windows-x64.zip"
        self.pack.parent.mkdir()
        self.cfg = self.root / "导播台设置.json"
        self.cfg.write_bytes(b"saved teams and schedule")
        with zipfile.ZipFile(self.pack, "w") as z:
            for name in ins.REQUIRED:
                file = self.root / name
                file.parent.mkdir(exist_ok=True)
                file.write_bytes(b"MZold")
                z.writestr(name, b"MZnew")
            z.writestr("先看这里.txt", b"new notes")

    def digest(self):
        return hashlib.sha256(self.pack.read_bytes()).hexdigest()

    def tearDown(self):
        self.assertEqual(self.cfg.read_bytes(), b"saved teams and schedule")

    def test_install_with_backup(self):
        backup = ins.install(self.root, self.pack, self.digest())
        for name in ins.REQUIRED:
            self.assertEqual((backup / name).read_bytes(), b"MZold")
            self.assertEqual((self.root / name).read_bytes(), b"MZnew")

    def test_reject_changed_zip(self):
        with self.assertRaises(ValueError):
            ins.install(self.root, self.pack, "0" * 64)
        self.assertEqual((self.root / ins.APP).read_bytes(), b"MZold")

    def test_reject_settings_overwrite(self):
        with zipfile.ZipFile(self.pack, "a") as z:
            z.writestr(self.cfg.name, b"unknown")
        with self.assertRaises(ValueError):
            ins.install(self.root, self.pack, self.digest())

    def test_reject_parent_path(self):
        with zipfile.ZipFile(self.pack, "a") as z:
            z.writestr("../outside", b"unknown")
        with self.assertRaises(ValueError):
            ins.install(self.root, self.pack, self.digest())

    def test_rollback_when_main_locked(self):
        replace = Path.replace
        def locked(path, target):
            if target.name == ins.APP:
                raise PermissionError("busy")
            return replace(path, target)
        with patch.object(Path, "replace", locked), self.assertRaises(RuntimeError):
            ins.install(self.root, self.pack, self.digest())
        for name in ins.REQUIRED:
            self.assertEqual((self.root / name).read_bytes(), b"MZold")
        self.assertFalse((self.root / "先看这里.txt").exists())

    def test_schedule_and_cancel(self):
        u = updates.Updater(self.root, can_install=True)
        u.release = updates.Release("v2.0.0", "", self.pack.stat().st_size, self.digest())
        with patch("threading.Thread.start", lambda t: t.run()):
            u.start("install")
            self.assertEqual(u.status, "scheduled")
            self.assertTrue(u.pending)
            u.start("check")
            self.assertEqual(u.status, "scheduled")
            u.start("cancel")
            self.assertFalse(u.pending)
            self.assertEqual(u.status, "ready")
            self.assertEqual((self.root / ins.APP).read_bytes(), b"MZold")

    def test_no_install_in_source_mode(self):
        with self.assertRaises(ValueError):
            updates.Updater(self.root).start("install")
