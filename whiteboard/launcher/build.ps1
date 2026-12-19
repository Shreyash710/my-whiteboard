$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    New-Item -ItemType Directory -Force release | Out-Null
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /win32icon:..\build\icon.ico /out:release\Whiteboard.exe .\launcher\Whiteboard.cs
    if ($LASTEXITCODE) { throw 'Whiteboard launcher build failed' }
} finally { Pop-Location }
