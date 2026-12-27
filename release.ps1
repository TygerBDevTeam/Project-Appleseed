# Build and test before updating the distribution manifest.
[CmdletBinding()]
param([switch]$DataOnly,[switch]$BrowserTest)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $exe = 'dist\Project-Appleseed.exe'
    if (!$DataOnly) { & .\build.ps1 }
    if (!(Test-Path -LiteralPath $exe)) { throw 'Build the application before making a data-only release.' }
    & .\tests\host.ps1
    & node --test tests/data.test.js tests/engine.test.js tests/vision.test.js tests/icons.test.js tests/snapshot.test.js
    if ($LASTEXITCODE -ne 0) { throw 'Advisor or screenshot tests failed.' }
    if ($BrowserTest) {
        & node tests/browser.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Browser integration failed.' }
        & node tests/screens.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Screenshot and run integration failed.' }
    }
    $data = Get-Content -LiteralPath 'data\pack.json' -Raw -Encoding UTF8 | ConvertFrom-Json
    $version = [System.Reflection.AssemblyName]::GetAssemblyName((Resolve-Path -LiteralPath $exe).Path).Version.ToString(3)
    $manifest = [ordered]@{
        version = $version
        patch = $data.patch
        revision = $data.revision
        packSha256 = (Get-FileHash -LiteralPath 'data\pack.json' -Algorithm SHA256).Hash.ToLowerInvariant()
        exeSha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
    }
    $output = Join-Path $PSScriptRoot 'dist\updates.json'
    [IO.File]::WriteAllText($output,(ConvertTo-Json $manifest) + [Environment]::NewLine,[Text.UTF8Encoding]::new($false))
    Get-Content -LiteralPath $output
} finally { Pop-Location }
