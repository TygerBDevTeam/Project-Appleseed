param([string]$Exe='dist\Project-Appleseed.exe')
$ErrorActionPreference='Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    New-Item -ItemType Directory -Path scratch -Force | Out-Null
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /platform:x64 /out:scratch\host-checks.exe /r:System.Drawing.dll /r:System.Web.Extensions.dll tests\host.cs
    if ($LASTEXITCODE -ne 0) { throw 'Test compilation failed.' }
    & .\scratch\host-checks.exe $Exe
    if ($LASTEXITCODE -ne 0) { throw 'Windows integration tests failed.' }
}
finally { Pop-Location }
