"""Build the Windows x64 release from a clean staging directory."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen
import zipfile

from updates import ASSET, VERSION

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / "build"
DIST = ROOT / "dist"
SDK = "1.0.3537.50"
SDK_URL = f"https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{SDK}/microsoft.web.webview2.{SDK}.nupkg"
SDK_HASH = "5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa"


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def build_companion(folder):
    sdk = BUILD / "webview2.nupkg"
    if not sdk.exists() or sha256(sdk) != SDK_HASH:
        with urlopen(SDK_URL, timeout=60) as source, sdk.open("wb") as target:
            shutil.copyfileobj(source, target)
    if sha256(sdk) != SDK_HASH:
        raise ValueError("WebView2 SDK checksum mismatch")
    folder.mkdir()
    with zipfile.ZipFile(sdk) as bundle:
        for dll in ["lib/net462/Microsoft.Web.WebView2.Core.dll",
                    "lib/net462/Microsoft.Web.WebView2.WinForms.dll",
                    "runtimes/win-x64/native/WebView2Loader.dll"]:
            (folder / Path(dll).name).write_bytes(bundle.read(dll))
    csc = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    subprocess.run([str(csc), "/nologo", "/target:winexe", "/platform:x64",
                    "/codepage:65001", "/optimize+", "/win32icon:league.ico",
                    f"/out:{folder / '深圳联赛无边框输出.exe'}",
                    f"/reference:{folder / 'Microsoft.Web.WebView2.Core.dll'}",
                    f"/reference:{folder / 'Microsoft.Web.WebView2.WinForms.dll'}",
                    r"/resource:companion\clean-window.js,clean.js", r"companion\CleanProgram.cs"],
                   check=True, cwd=ROOT)


def package(stage):
    build_companion(stage / "无边框输出")
    subprocess.run([sys.executable, "-m", "PyInstaller", "--noconfirm", "--log-level", "WARN",
                    "--onefile", "--windowed", "--name", "SZLeagueDirector",
                    "--icon", str(ROOT / "league.ico"), "--add-data", str(ROOT / "web") + ";web",
                    "--specpath", str(BUILD), "--workpath", str(BUILD / "pyi"),
                    "--distpath", str(BUILD / "exe"), str(ROOT / "studio.py")],
                   check=True, cwd=ROOT)
    shutil.copyfile(BUILD / "exe/SZLeagueDirector.exe", stage / "启动深圳联赛导播台.exe")
    shutil.copyfile(ROOT / "LICENSE.txt", stage / "LICENSE.txt")
    shutil.copytree(ROOT / "licenses", stage / "licenses")
    (stage / "先看这里.txt").write_text((ROOT / "portable.txt").read_text(encoding="utf-8")
                                     .replace("{version}", VERSION), encoding="utf-8-sig")
    guide = (ROOT / "web/guide.html").read_text(encoding="utf-8")
    (stage / "导播台操作手册.html").write_text(guide.replace('src="/tutorial/', 'src="tutorial/'), encoding="utf-8")
    (stage / "tutorial").mkdir()
    shutil.copyfile(ROOT / "web/tutorial/clean-setup.png", stage / "tutorial/clean-setup.png")
    path = DIST / ASSET
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
        for file in sorted(stage.rglob("*")):
            if file.is_file():
                bundle.write(file, file.relative_to(stage))
    with zipfile.ZipFile(path) as bundle:
        if bundle.testzip() is not None:
            raise ValueError("Invalid portable ZIP")
    checksum = f"{sha256(path)}  {ASSET}\n"
    (DIST / (ASSET + ".sha256")).write_text(checksum, encoding="ascii", newline="\n")
    print(path, checksum, sep="\n")


if __name__ == "__main__":
    if sys.platform != "win32" or sys.maxsize < 2**32:
        raise SystemExit("Use 64-bit Python on Windows x64")
    BUILD.mkdir(exist_ok=True)
    DIST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BUILD) as temp:
        package(Path(temp))
