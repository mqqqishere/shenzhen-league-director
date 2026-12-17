"""Read stable GitHub Releases and save verified portable archives beside the app."""
import hashlib
import json
import re
import tempfile
import threading
import zipfile
from dataclasses import dataclass
from pathlib import Path
from urllib.request import Request, urlopen

VERSION = "1.1.0"
REPOSITORY = "mqqqishere/shenzhen-league-director"
LATEST = f"https://api.github.com/repos/{REPOSITORY}/releases/latest"
ASSET = "SZLeagueDirector-Windows-x64.zip"
MAX_SIZE = 512 * 1024 * 1024


def version_number(value):
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", value)
    if not match:
        raise ValueError("Invalid version")
    return tuple(map(int, match.groups()))


def get(url, timeout=10):
    request = Request(url, headers={"User-Agent": f"SZLeagueDirector/{VERSION}"})
    return urlopen(request, timeout=timeout)


@dataclass(frozen=True)
class Release:
    tag: str
    url: str
    size: int
    checksum: str


def latest_release():
    with get(LATEST) as response:
        info = json.loads(response.read(2_000_000))
    tag = info["tag_name"]
    if info["draft"] or info["prerelease"] or version_number(tag) <= version_number(VERSION):
        return None
    url = f"https://github.com/{REPOSITORY}/releases/download/{tag}/{ASSET}"
    assets = {a["name"]: a for a in info["assets"] if a["state"] == "uploaded"}
    asset = assets[ASSET]
    if asset["browser_download_url"] != url or not 0 < asset["size"] <= MAX_SIZE:
        raise ValueError("Unexpected release asset")
    checksum = (asset.get("digest") or "").removeprefix("sha256:")
    if not checksum:
        if assets[ASSET+".sha256"]["browser_download_url"] != url+".sha256":
            raise ValueError("Unexpected checksum location")
        with get(url+".sha256") as response:
            checksum = response.read(256).decode("ascii").split()[0]
    if not re.fullmatch("[0-9a-fA-F]{64}", checksum):
        raise ValueError("Invalid checksum")
    return Release(tag, url, asset["size"], checksum.lower())


def download(release, folder, progress):
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"SZLeagueDirector-{release.tag}-Windows-x64.zip"
    if target.is_file() and target.stat().st_size == release.size:
        with target.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() == release.checksum:
                return target
    digest = hashlib.sha256()
    received = 0
    with tempfile.NamedTemporaryFile(dir=folder, suffix=".part", delete=False) as dest:
        partial = Path(dest.name)
    try:
        with get(release.url, timeout=30) as source, partial.open("wb") as dest:
            while chunk := source.read(256 * 1024):
                received += len(chunk)
                if received > release.size:
                    raise ValueError("Unexpected size")
                dest.write(chunk)
                digest.update(chunk)
                progress(received * 100 // release.size)
        if received != release.size or digest.hexdigest() != release.checksum:
            raise ValueError("Incomplete or invalid download")
        with zipfile.ZipFile(partial) as bundle:
            if "启动深圳联赛导播台.exe" not in bundle.namelist() or bundle.testzip() is not None:
                raise ValueError("Invalid archive")
        partial.replace(target)
        return target
    finally:
        partial.unlink(missing_ok=True)


class Updater:
    def __init__(self, data_dir, can_install=False):
        self.folder = data_dir / "更新包"
        self.can_install = can_install
        self.pending = False
        self.lock = threading.Lock()
        self.release = None
        self.status = "idle"
        self.percent = 0

    def snapshot(self):
        with self.lock:
            return dict(version=VERSION, status=self.status, percent=self.percent,
                        canInstall=self.can_install, pending=self.pending,
                        latest=self.release.tag if self.release else "")

    def start(self, operation):
        with self.lock:
            if operation == "cancel":
                self.pending = False
                if self.status == "scheduled":
                    self.status = "ready"
                return
            if self.status in ("checking", "downloading", "scheduled"):
                return
            if operation == "install" and not self.can_install:
                raise ValueError("请从便携版主程序启动自动安装。")
            if operation in ("install", "download") and self.release is None:
                raise ValueError("请先检查更新。")
            self.pending = operation == "install"
            if self.pending:
                operation = "download"
            self.status = "downloading" if operation == "download" else "checking"
            self.percent = 0
        threading.Thread(target=self.run, args=(operation,), daemon=True).start()

    def set_progress(self, percent):
        with self.lock:
            self.percent = percent

    def run(self, operation):
        try:
            if operation == "download":
                archive = download(self.release, self.folder, self.set_progress)
                if self.pending:
                    from installer import validate_zip
                    with zipfile.ZipFile(archive) as source:
                        validate_zip(source)
                with self.lock:
                    self.status = "scheduled" if self.pending else "ready"
            else:
                release = latest_release()
                with self.lock:
                    self.release = release
                    self.status = "available" if release else "current"
        except Exception:
            with self.lock:
                self.pending = False
                self.status = "failed" if operation == "download" else "offline"
