"""Portable in-place update, only after the service and program window exit."""
import ctypes
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile

from updates import VERSION, version_number, MAX_SIZE

APP = "启动深圳联赛导播台.exe"
HELPER = "安装助手.exe"
COMPANION = "无边框输出/深圳联赛无边框输出.exe"
REQUIRED = {APP, COMPANION, "无边框输出/Microsoft.Web.WebView2.Core.dll",
            "无边框输出/Microsoft.Web.WebView2.WinForms.dll", "无边框输出/WebView2Loader.dll"}
OPTIONAL = {"先看这里.txt", "导播台操作手册.html", "LICENSE.txt", "tutorial/clean-setup.png"}


def validate_zip(source):
    entries = source.infolist()
    names = {item.filename for item in entries}
    if (not REQUIRED.issubset(names) or len(entries) > 100 or
            len({n.casefold() for n in names}) != len(entries) or
            sum(item.file_size for item in entries) > MAX_SIZE):
        raise ValueError("更新包不完整或结构不兼容。")
    for item in entries:
        name = item.filename
        if name not in REQUIRED | OPTIONAL and not re.fullmatch(r"licenses/[A-Za-z0-9_.+-]+\.txt", name):
            raise ValueError("更新包包含非程序文件，已停止安装。")
        if name in REQUIRED:
            with source.open(item) as stream:
                if stream.read(2) != b"MZ":
                    raise ValueError("程序文件格式不正确。")
    return sorted(names, key=lambda name: name == APP)


def check_location(root, path):
    if path.resolve() != path or path.is_symlink() or not path.is_relative_to(root):
        raise ValueError("安装路径不能包含符号链接或目录联接。")


def install(root, archive, expected):
    root = root.resolve()
    folder = root / "更新包"
    check_location(root, folder)
    check_location(root, archive)
    if archive.parent != folder or not (root / APP).is_file():
        raise ValueError("无法定位原便携版。")
    with tempfile.TemporaryDirectory(dir=folder, prefix="stage-") as temp:
        stage = Path(temp)
        with archive.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError("文件校验失败，请重新下载。")
            stream.seek(0)
            with zipfile.ZipFile(stream) as source:
                names = validate_zip(source)
                for name in names:
                    check_location(root, root / name)
                    source.extract(name, stage)
        backup = Path(tempfile.mkdtemp(dir=folder, prefix=f"备份-v{VERSION}-"))
        for name in names:
            target = root / name
            if target.exists():
                (backup / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(target, backup / name)
        changed = []
        try:
            for name in names:
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                (stage / name).replace(target)
                changed.append(name)
        except Exception as cause:
            failures = []
            for name in reversed(changed):
                try:
                    if (backup / name).exists():
                        shutil.copy2(backup / name, stage / name)
                        (stage / name).replace(root / name)
                    else:
                        (root / name).unlink(missing_ok=True)
                except OSError:
                    failures.append(name)
            if failures:
                raise RuntimeError(f"部分文件恢复失败，请从此处恢复旧版\n{backup}") from cause
            raise RuntimeError(f"安装未完成，已恢复旧版。请检查文件是否被占用。\n{cause}") from cause
        return backup


def companion_running(port):
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenMutexW.restype = ctypes.c_void_p
    handle = kernel.OpenMutexW(0x00100000, False, f"Local\\SZLeagueProgram_{port}")
    if handle:
        kernel.CloseHandle(ctypes.c_void_p(handle))
        return True
    return False


def launch(root, release, port):
    folder = root / "更新包"
    check_location(root, folder)
    target = folder / HELPER
    check_location(root, target)
    # A separate copy can replace the executable used by the PyInstaller parent.
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as temp:
        helper = Path(temp.name)
    try:
        shutil.copyfile(sys.executable, helper)
        helper.replace(target)
    finally:
        helper.unlink(missing_ok=True)
    env = dict(os.environ, PYINSTALLER_RESET_ENVIRONMENT="1")
    subprocess.Popen([str(target), "--apply-update", release.tag, release.checksum,
                      str(os.getpid()), str(port)], cwd=folder, env=env, close_fds=True)


def wait_for_exit(pid, port, root):
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.restype = ctypes.c_void_p
    handle = kernel.OpenProcess(0x00100000, False, pid)
    if handle:
        try:
            if kernel.WaitForSingleObject(ctypes.c_void_p(handle), 120000) != 0:
                raise RuntimeError("导播服务仍在运行，已取消本次安装。")
        finally:
            kernel.CloseHandle(ctypes.c_void_p(handle))
    # Executables may remain locked briefly while one-file cleanup finishes.
    kernel.CreateFileW.restype = ctypes.c_void_p
    for _ in range(240):
        busy = companion_running(port)
        for name in REQUIRED:
            file = root / name
            if not file.exists():
                continue
            handle = kernel.CreateFileW(str(file), 0x00010000, 0, None, 3, 0, None)
            if handle == ctypes.c_void_p(-1).value:
                busy = True
                break
            kernel.CloseHandle(ctypes.c_void_p(handle))
        if not busy:
            return
        time.sleep(.25)
    raise RuntimeError("原程序仍被占用，已取消本次安装。请退出导播台和无边框输出后重试。")


def apply_update(tag, checksum, pid, port):
    import tkinter.messagebox as mb
    helper = Path(sys.executable).resolve()
    if not getattr(sys, "frozen", False) or helper.name != HELPER or helper.parent.name != "更新包":
        raise SystemExit(2)
    root = helper.parent.parent
    try:
        if version_number(tag) <= version_number(VERSION) or not re.fullmatch("[0-9a-f]{64}", checksum):
            raise ValueError("更新版本或校验数据无效。")
        wait_for_exit(int(pid), int(port), root)
        archive = helper.parent / f"SZLeagueDirector-{tag}-Windows-x64.zip"
        backup = install(root, archive, checksum)
    except Exception as error:
        mb.showerror("深圳联赛 · 更新失败", str(error))
        return
    mb.showinfo("深圳联赛 · 更新完成", f"{tag} 已安装。下次启动即使用新版。\n已保留赛程和接线设置。\n旧版备份位于\n{backup}")
