"""Build the Windows ZIP or Setup.exe using the verified official Node.js archive."""

import argparse
import hashlib
import os
import re
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parent
NODE_ARCHIVE = 'node-v24.24.0-win-x64'
NODE_ARCHIVE_SHA256 = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
QUICK_START = '00-先看这里.txt'
PACKAGE_FILES = (
    '.env.example',
    'LICENSE',
    'Start-CodexMM.cmd',
    'Quick-Start.en.txt',
    'codex-windows.mjs',
    'platform.mjs',
    'codex-responses.mjs',
    'handoff.mjs',
    'desktop-live.mjs',
    'desktop-settings.mjs',
    'agent-providers.mjs',
    'real-responses.mjs',
    'custom-provider.mjs',
    'ark-activations.mjs',
    'ark-picker-models.json',
    '多模型Codex使用说明.md',
)


def quick_start_bytes():
    instructions = (ROOT / QUICK_START).read_text(encoding='utf-8')
    return instructions.replace('\n', '\r\n').encode('utf-8-sig')


def build_zip(upstream, output_dir):
    output = output_dir / 'CodexMM-Windows-x64.zip'
    pending = output.with_suffix('.tmp')
    with ZipFile(pending, 'w', ZIP_DEFLATED) as package:
        package.writestr(QUICK_START, quick_start_bytes())
        for name in PACKAGE_FILES:
            package.write(ROOT / name, name)
        for name in ('node.exe', 'LICENSE'):
            with upstream.open(f'{NODE_ARCHIVE}/{name}') as source, package.open(f'runtime/{name}', 'w') as target:
                shutil.copyfileobj(source, target)
    pending.replace(output)
    return output


def build_icon(source, target):
    from PIL import Image

    with Image.open(source) as source_image:
        canvas = source_image.convert('RGBA').resize((256, 256), Image.Resampling.LANCZOS)
    canvas.save(target, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def launcher_version_source(installer, build):
    setup = (installer / 'codex-multimodel.iss').read_text(encoding='utf-8-sig')
    match = re.search(r'(?m)^AppVersion=(\d+\.\d+\.\d+)$', setup)
    if not match:
        raise ValueError('Expected AppVersion=major.minor.patch in Windows setup')
    source = build / 'LauncherVersion.cs'
    source.write_text(f'[assembly: System.Reflection.AssemblyVersion("{match[1]}.0")]\n', encoding='ascii')
    return source


def build_installer(upstream, output_dir, iscc, chinese_messages):
    installer = ROOT / 'installer'
    with TemporaryDirectory(prefix='codex-multimodel-setup-') as build_dir:
        build = Path(build_dir)
        payload = build / 'payload'
        payload.mkdir()
        for name in PACKAGE_FILES:
            shutil.copyfile(ROOT / name, payload / name)
        for name in ('package.json', 'package-lock.json'):
            shutil.copyfile(installer / name, payload / name)
        (payload / QUICK_START).write_bytes(quick_start_bytes())

        icon_path = build / 'CodexMM.ico'
        build_icon(ROOT / 'docs' / 'assets' / 'codexmm-desktop-icon.png', icon_path)
        shutil.copyfile(icon_path, payload / 'CodexMM-classic.ico')
        csc = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
        subprocess.run([str(csc), '/nologo', '/target:winexe', '/optimize+', '/codepage:65001',
                        '/reference:System.Windows.Forms.dll', '/reference:System.Management.dll', f'/win32icon:{icon_path}',
                        f'/out:{payload / "Start-CodexMM.exe"}', str(installer / 'launcher.cs'),
                        str(installer / 'desktop-restart.cs'),
                        str(launcher_version_source(installer, build))], check=True)

        cleanup = payload / 'CodexMM-Cleanup.exe'
        subprocess.run([str(csc), '/nologo', '/target:winexe', '/optimize+', '/codepage:65001',
                        '/reference:System.Management.dll', f'/win32icon:{icon_path}',
                        f'/out:{cleanup}', str(installer / 'cleanup.cs')], check=True)
        shutil.copyfile(cleanup, output_dir / cleanup.name)

        prefix = NODE_ARCHIVE + '/'
        for entry in upstream.infolist():
            if entry.is_dir() or not entry.filename.startswith(prefix):
                continue
            relative = entry.filename.removeprefix(prefix)
            if relative in ('node.exe', 'LICENSE') or relative.startswith('node_modules/npm/'):
                target = payload / 'runtime' / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                with upstream.open(entry) as source, target.open('wb') as file:
                    shutil.copyfileobj(source, file)

        setup_script = build / 'codex-multimodel.iss'
        setup_script.write_text((installer / setup_script.name).read_text(encoding='utf-8-sig'), encoding='utf-8-sig')
        subprocess.run([str(iscc.resolve()), '/Qp', f'/DPayload={payload}',
                        f'/DChineseMessages={chinese_messages.resolve()}', f'/DSetupIcon={icon_path}',
                        f'/O{output_dir}', str(setup_script)], check=True)
        shutil.copyfile(icon_path, output_dir / icon_path.name)
    return output_dir / 'CodexMM-Launcher-Setup.exe'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('node_zip', type=Path)
    parser.add_argument('--iscc', type=Path, help='Path to the Inno Setup compiler for Setup.exe')
    parser.add_argument('--zh-cn', type=Path, help='Path to the Inno Setup ChineseSimplified.isl')
    options = parser.parse_args()
    if bool(options.iscc) != bool(options.zh_cn):
        parser.error('--iscc and --zh-cn must be supplied together')
    digest = hashlib.sha256(options.node_zip.read_bytes()).hexdigest()
    if digest != NODE_ARCHIVE_SHA256:
        raise SystemExit(f'Expected the official {NODE_ARCHIVE}.zip with SHA-256 {NODE_ARCHIVE_SHA256}')

    output_dir = ROOT / 'dist'
    output_dir.mkdir(exist_ok=True)
    with ZipFile(options.node_zip) as upstream:
        if options.iscc:
            output = build_installer(upstream, output_dir, options.iscc, options.zh_cn)
        else:
            output = build_zip(upstream, output_dir)
    print(output)


if __name__ == '__main__':
    main()
