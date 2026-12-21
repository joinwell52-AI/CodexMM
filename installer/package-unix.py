"""Build on native runners. Only allowlisted resources enter the package."""
import hashlib, os, platform, plistlib, re, shutil, subprocess, tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
mac = platform.system() == 'Darwin'
target = 'darwin-arm64' if mac else 'linux-x64'
assert (platform.system(), platform.machine()) in [('Darwin','arm64'),('Linux','x86_64')]
digest = {'darwin-arm64':'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
          'linux-x64':'dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937'}[target]
version = re.search(r'(?m)^AppVersion=([0-9.]+)$', Path('installer/codex-multimodel.iss').read_text()).group(1)
out = root / 'dist'
out.mkdir(exist_ok=True)
icon = root / 'docs/assets/codexmm-desktop-icon.png'
def run(*args):
    subprocess.run(args, check=True)

def payload(dest,entry,tmp):
    dest.mkdir(parents=True)
    entry.parent.mkdir(parents=True,exist_ok=True)
    script = Path('installer/launch-unix.sh').read_text(encoding='utf-8')
    entry.write_text(script.replace('@APP_VERSION@', version), encoding='utf-8')
    entry.chmod(0o755)
    for f in ['.env.example','LICENSE','platform.mjs','codex-windows.mjs','desktop-live.mjs','desktop-settings.mjs',
              'real-responses.mjs','custom-provider.mjs','agent-providers.mjs','ark-activations.mjs','ark-picker-models.json',
              'codex-responses.mjs','handoff.mjs','installer/package-lock.json','installer/package.json']:
        shutil.copy(f,dest)
    node = 'node-v24.24.0-'+target
    archive = tmp/'runtime.tar.gz'
    run('curl','-fsSL','--retry','3','https://nodejs.org/dist/v24.24.0/'+node+'.tar.gz','-o',archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
        raise ValueError('Node archive checksum mismatch')
    run('tar','-xzf',archive,'-C',tmp,node+'/bin/node',node+'/LICENSE',node+'/lib/node_modules/npm')
    runtime = dest/'runtime'
    runtime.mkdir()
    shutil.move(tmp/node/'bin/node',runtime/'node')
    shutil.move(tmp/node/'LICENSE',runtime/'LICENSE')
    shutil.move(tmp/node/'lib/node_modules',runtime/'node_modules')
    run(runtime/'node','--version')

def build_mac(tmp):
    volume = tmp/'image'
    app = volume/'CodexMM.app'
    contents = app/'Contents'
    resources = contents/'Resources'
    payload(resources,contents/'MacOS/CodexMM',tmp)
    icons = tmp/'CodexMM.iconset'
    icons.mkdir()
    for size in [16,32,128,256,512]:
        for scale in [1,2]:
            suffix = '@2x' if scale==2 else ''
            run('sips','-z',str(size*scale),str(size*scale),icon,'--out',icons/f'icon_{size}x{size}{suffix}.png')
    run('iconutil','-c','icns',icons,'-o',resources/'CodexMM.icns')
    (contents/'Info.plist').write_bytes(plistlib.dumps(dict(CFBundleIdentifier='cc.chedian.codexmm.launcher',
        CFBundleName='CodexMM',CFBundleExecutable='CodexMM',CFBundlePackageType='APPL',
        CFBundleShortVersionString=version,CFBundleVersion=version,CFBundleIconFile='CodexMM.icns')))
    run('codesign','--force','--sign','-',app)
    run('codesign','--verify','--strict',app)
    (volume/'Applications').symlink_to('/Applications')
    run('hdiutil','create','-ov','-volname','CodexMM','-srcfolder',volume,'-format','UDZO',out/'CodexMM-macOS-arm64.dmg')

def build_linux(tmp):
    stage = tmp/'stage'
    dest = stage/'opt/codexmm'
    payload(dest,dest/'codexmm',tmp)
    apps = stage/'usr/share/applications'
    apps.mkdir(parents=True)
    shutil.copy(icon,dest/'icon.png')
    (apps/'codexmm.desktop').write_text("""[Desktop Entry]
Type=Application
Name=CodexMM
Comment=Launch Codex with multiple model providers
Comment[zh_CN]=Codex多模型启动器
Exec=/opt/codexmm/codexmm
Icon=/opt/codexmm/icon.png
Categories=Development;
Terminal=false
""")
    spec = tmp/'codexmm.spec'
    spec.write_text(f"""Name: codexmm
Version: {version}
Release: 1
Summary: CodexMM multi-model launcher
License: MIT
Requires: zenity, xdg-utils, glibc >= 2.28, libstdc++
AutoReqProv: no
%global __os_install_post %{{nil}}
%global debug_package %{{nil}}
%description
Launcher for the official desktop app with an independent profile.
%install
mkdir -p "%{{buildroot}}"
cp -a "{stage}/." "%{{buildroot}}/"
%files
/opt/codexmm
/usr/share/applications/codexmm.desktop
""")
    run('rpmbuild','--define','_topdir '+str(tmp/'rpm'),'-bb',spec)
    shutil.copy(next((tmp/'rpm/RPMS').rglob('*.rpm')),out/'CodexMM-Linux-x86_64.rpm')
    (stage/'DEBIAN').mkdir()
    (stage/'DEBIAN/control').write_text(f"""Package: codexmm
Version: {version}
Architecture: amd64
Maintainer: joinwell52-AI <271993901+joinwell52-AI@users.noreply.github.com>
Depends: zenity, xdg-utils, libc6 (>= 2.28), libstdc++6
Description: CodexMM multi-model desktop launcher
""")
    run('dpkg-deb','--root-owner-group','-Zxz','-z3','--build',stage,out/'CodexMM-Linux-amd64.deb')

with tempfile.TemporaryDirectory() as folder:
    (build_mac if mac else build_linux)(Path(folder))
