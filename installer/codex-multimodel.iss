[Setup]
AppId={{E1F98B12-C042-4FC1-9D14-4F4E561610C4}
AppName=CodexMM Launcher
AppVerName={cm:ProductTitle} 0.2.7
AppVersion=0.2.7
VersionInfoVersion=0.2.7.0
AppPublisher=joinwell52-AI
AppPublisherURL=https://github.com/joinwell52-AI/CodexMM
DefaultDirName={localappdata}\Programs\CodexMM Launcher
DefaultGroupName=CodexMM
DisableProgramGroupPage=yes
DisableWelcomePage=yes
UsePreviousAppDir=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19041
CloseApplications=no
RestartApplications=no
WizardStyle=modern
ShowLanguageDialog=no
Compression=lzma2
SolidCompression=yes
OutputBaseFilename=CodexMM-Launcher-Setup
UninstallDisplayName=CodexMM Launcher
UninstallDisplayIcon={app}\Start-CodexMM.exe
SetupIconFile={#SetupIcon}

[Languages]
Name: "zhcn"; MessagesFile: "{#ChineseMessages}"
Name: "en"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
zhcn.ProductTitle=Codex多模型启动器（CodexMM Launcher）
en.ProductTitle=CodexMM Launcher
zhcn.EditEnv=编辑 .env
zhcn.Models=模型设置
en.Models=Model settings
zhcn.Welcome=启动说明
en.Welcome=Welcome
zhcn.CleanupFailed=清理未完成。请检查安装目录中仍被占用的文件。
en.CleanupFailed=Cleanup was incomplete. Check for files still in use in the installation folder.
en.EditEnv=Edit .env
zhcn.QuickStart=使用说明
en.QuickStart=Quick Start
zhcn.GuideFilename=00-先看这里.txt
en.GuideFilename=Quick-Start.en.txt

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Excludes: "\runtime\node.exe"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#Payload}\runtime\node.exe"; DestDir: "{app}\runtime"
Source: "{#Payload}\.env.example"; DestDir: "{app}"; DestName: ".env"; Flags: onlyifdoesntexist uninsneveruninstall

[InstallDelete]
Type: files; Name: "{autodesktop}\Codex MultiModel.lnk"
Type: files; Name: "{autoprograms}\Codex MultiModel\Codex MultiModel.lnk"
Type: files; Name: "{autoprograms}\Codex MultiModel\编辑 .env.lnk"
Type: files; Name: "{autoprograms}\Codex MultiModel\使用说明.lnk"

[Icons]
Name: "{autoprograms}\CodexMM\{cm:Welcome}"; Filename: "{app}\Start-CodexMM.exe"; Parameters: "--welcome"; WorkingDir: "{app}"; IconFilename: "{app}\CodexMM-classic.ico"
Name: "{autoprograms}\CodexMM\CodexMM"; Filename: "{app}\Start-CodexMM.exe"; WorkingDir: "{app}"; IconFilename: "{app}\CodexMM-classic.ico"
Name: "{autoprograms}\CodexMM\{cm:EditEnv}"; Filename: "{sys}\notepad.exe"; Parameters: """{app}\.env"""; WorkingDir: "{app}"
Name: "{autoprograms}\CodexMM\{cm:Models}"; Filename: "{app}\Start-CodexMM.exe"; Parameters: "--settings"; WorkingDir: "{app}"; IconFilename: "{app}\CodexMM-classic.ico"
Name: "{autoprograms}\CodexMM\{cm:QuickStart}"; Filename: "{app}\{cm:GuideFilename}"; WorkingDir: "{app}"
Name: "{autodesktop}\CodexMM"; Filename: "{app}\Start-CodexMM.exe"; WorkingDir: "{app}"; IconFilename: "{app}\CodexMM-classic.ico"; Tasks: desktopicon

[Code]
function RunCleanup(Mode: String): Boolean;
var
  Code: Integer;
begin
  if UninstallSilent then Mode := Mode + ' --silent';
  Result := Exec(ExpandConstant('{app}\CodexMM-Cleanup.exe'), Mode,
    ExpandConstant('{app}'), SW_SHOWNORMAL, ewWaitUntilTerminated, Code);
  if Result then Result := Code = 0;
  if not Result then Log('CodexMM cleanup returned ' + IntToStr(Code));
end;

function InitializeUninstall(): Boolean;
begin
  Result := RunCleanup('--prepare');
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    if not RunCleanup('--data') then
      SuppressibleMsgBox(CustomMessage('CleanupFailed'), mbInformation, MB_OK, IDOK);
end;
