"""Exercise real Inno upgrade checks in a disposable Windows installation."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import time

setup, sleeper = (Path(arg).resolve(strict=True) for arg in sys.argv[1:])
if setup.name != "CheckUpgrade.exe" and os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
    raise SystemExit("Run the full installer only on a disposable hosted runner.")
with tempfile.TemporaryDirectory(prefix="CodexMM upgrade ", dir=setup.parent) as tmp:
    base = Path(tmp)
    app = base / "Codex MultiModel"
    app.mkdir()
    launcher = app / "Start-CodexMM.exe"
    launcher.write_bytes(sleeper.read_bytes())
    sentinel = app / "codex-windows.mjs"
    sentinel.write_bytes(b"old version")
    profile = app / ".picker-profile"
    profile.mkdir()
    data = [app / ".env", profile / "chat.fixture"]
    for file in data:
        file.write_bytes(b"keep")

    def install(label):
        log = base / (label + ".log")
        result = subprocess.run([setup, "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART",
                                 "/DIR=" + str(app), "/LOG=" + str(log)],
                                timeout=100, creationflags=subprocess.CREATE_NO_WINDOW)
        lines = log.read_text(encoding="utf-8-sig", errors="replace")
        assert all(f.read_bytes() == b"keep" for f in data)
        return result.returncode, lines

    proc = subprocess.Popen([launcher], creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        time.sleep(0.5)
        assert proc.poll() is None
        code, log = install("busy")
        assert code != 0 and "CodexMM upgrade preflight stopped: 2" in log, (code, log[-1500:])
        assert proc.poll() is None and sentinel.read_bytes() == b"old version"
        print("PASS busy upgrade blocked before replacement, no forced shutdown")
    finally:
        if proc.poll() is None:
            proc.terminate()
        proc.wait(timeout=10)

    code, log = install("retry")
    assert code == 0 and "CodexMM upgrade preflight passed" in log, (code, log[-1500:])
    assert sentinel.read_bytes() != b"old version" and launcher.read_bytes() != sleeper.read_bytes()
    print("PASS upgrade after exit, profile and .env preserved")
    uninstaller = app / "unins000.exe"
    subprocess.run([uninstaller,"/VERYSILENT","/SUPPRESSMSGBOXES","/NORESTART"],
                   creationflags=subprocess.CREATE_NO_WINDOW, check=True, timeout=60)
    for _ in range(100):
        if not uninstaller.exists():
            break
        time.sleep(0.1)
    assert all(f.read_bytes() == b"keep" for f in data)
    print("PASS silent uninstall preserved user data")
