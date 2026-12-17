"""Run offline with python -m unittest -v."""
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import updates


class UpdaterTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.updater = updates.Updater(self.root)
        self.cfg = self.root / "导播台设置.json"
        self.cfg.write_bytes(b"untouched")
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as bundle:
            bundle.writestr("启动深圳联赛导播台.exe", b"test" * 80000)
        self.data = stream.getvalue()
        self.digest = hashlib.sha256(self.data).hexdigest()
        self.url = f"https://github.com/{updates.REPOSITORY}/releases/download/v2.0.0/{updates.ASSET}"
        self.asset = dict(name=updates.ASSET, browser_download_url=self.url, state="uploaded",
                          size=len(self.data), digest="sha256:" + self.digest)
        self.info = dict(tag_name="v2.0.0", draft=False, prerelease=False, assets=[self.asset])
        version = patch.object(updates, "VERSION", "1.0.0")
        version.start()
        self.addCleanup(version.stop)
        getter = patch.object(updates, "get", side_effect=self.get)
        self.getter = getter.start()
        self.addCleanup(getter.stop)

    def get(self, url, timeout=None):
        return io.BytesIO({updates.LATEST: json.dumps(self.info).encode(), self.url: self.data,
                           self.url + ".sha256": (self.digest + "  " + updates.ASSET).encode()}[url])

    def test_compare(self):
        self.assertGreater(updates.version_number("v1.10.0"), updates.version_number("1.9.99"))
        for tag in ("v1.0.0", "0.9.9"):
            self.info["tag_name"] = tag
            self.assertIsNone(updates.latest_release())
        for flag in ("draft", "prerelease"):
            self.info.update(tag_name="v2.0.0", **{flag: True})
            self.assertIsNone(updates.latest_release())
            self.info[flag] = False

    def test_download_and_reuse(self):
        self.updater.run("check")
        self.assertEqual(self.updater.status, "available")
        self.assertFalse(self.updater.folder.exists())
        self.updater.run("download")
        self.assertEqual(self.updater.snapshot()["percent"], 100)
        target = self.updater.folder / "SZLeagueDirector-v2.0.0-Windows-x64.zip"
        self.assertEqual(target.read_bytes(), self.data)
        self.updater.run("download")
        self.assertEqual(self.updater.status, "ready")
        self.assertEqual(self.getter.call_count, 2)
        self.assertEqual(self.cfg.read_bytes(), b"untouched")

    def test_sidecar(self):
        self.asset.pop("digest")
        self.info["assets"].append(dict(name=updates.ASSET + ".sha256", state="uploaded",
                                        browser_download_url=self.url + ".sha256"))
        self.assertEqual(updates.latest_release().checksum, self.digest)

    def test_reject_bad_downloads_and_retry(self):
        self.updater.run("check")
        valid = self.data
        for data in (valid[:-1], b"x" + valid, b"x" + valid[1:]):
            self.data = data
            self.updater.run("download")
            self.assertEqual(self.updater.status, "failed")
            self.assertEqual(list(self.updater.folder.iterdir()), [])
        self.data = valid
        self.updater.run("download")
        self.assertEqual(self.updater.status, "ready")

    def test_invalid_archive(self):
        self.data = b"wrong"
        self.asset.update(size=len(self.data), digest=hashlib.sha256(self.data).hexdigest())
        self.updater.run("check")
        self.updater.run("download")
        self.assertEqual(self.updater.status, "failed")
        self.assertEqual(list(self.updater.folder.iterdir()), [])

    def test_unexpected_location(self):
        self.asset["browser_download_url"] = "https://example.com/" + updates.ASSET
        with self.assertRaises(ValueError):
            updates.latest_release()

    def test_offline(self):
        self.getter.side_effect = TimeoutError()
        self.updater.run("check")
        self.assertEqual(self.updater.status, "offline")
        with self.assertRaises(ValueError):
            self.updater.start("download")
        self.assertEqual(self.cfg.read_bytes(), b"untouched")
