[CmdletBinding()]
param(
    [string] $Output = 'dist\Project-Appleseed.exe',
    [string] $Assets = 'app',
    [string] $Pack = 'data\pack.json'
)

$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    # Compile with Microsoft's desktop framework and Windows SDK. No packages to fetch.
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    $sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\UnionMetadata'
    $metadata = Get-ChildItem -Path "$sdk\*\Windows.winmd" -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Directory.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
        Sort-Object { [version]$_.Directory.Name } -Descending |
        Select-Object -First 1
    if (!(Test-Path -LiteralPath $compiler) -or !$metadata) {
        throw 'Use 64-bit Windows PowerShell on Windows 10/11 with .NET Framework 4.8 and the Windows 10 or 11 SDK installed.'
    }
    $Output = [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output))
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Output)) | Out-Null
    $parameters = @(
        '/nologo','/target:winexe','/platform:x64','/optimize+','/debug-','/utf8output',
        '/codepage:65001',"/out:$Output",("/r:" + $metadata.FullName),
        '/r:System.Runtime.dll','/r:System.Runtime.WindowsRuntime.dll',
        '/r:System.Runtime.InteropServices.WindowsRuntime.dll',
        '/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll'
    )
    foreach ($name in 'index.html','style.css','app.js','engine.js','vision.js','snapshot.js','icons.js') {
        $file = (Get-Item -LiteralPath (Join-Path $Assets $name)).FullName
        $parameters += "/resource:$file,$name"
    }
    $parameters += ('/resource:' + (Get-Item -LiteralPath $Pack).FullName + ',pack.json')
    $icon = Join-Path $Assets 'seed.ico'
    if (Test-Path -LiteralPath $icon) {
        $icon = (Get-Item -LiteralPath $icon).FullName
        $parameters += "/win32icon:$icon","/resource:$icon,seed.ico"
    }
    & $compiler @parameters 'Host.cs'
    if ($LASTEXITCODE -ne 0) { throw 'Project Appleseed compilation failed.' }
    Get-FileHash -LiteralPath $Output -Algorithm SHA256
}
finally { Pop-Location }
