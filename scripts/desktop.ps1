$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
node scripts/build.mjs
if ($LASTEXITCODE -ne 0) { throw 'Game build failed' }
dotnet publish desktop/Navy.csproj -c Release -o desktop/bin/game --nologo
if ($LASTEXITCODE -ne 0) { throw 'Windows build failed' }
$exe = Get-ChildItem -LiteralPath 'desktop/bin/game' -Filter '*.exe' | Select-Object -First 1
$version = $exe.VersionInfo
$folder = New-Item -ItemType Directory -Path 'build/desktop' -Force
$target = Join-Path $folder.FullName ("{0} {1}.{2}.exe" -f $exe.BaseName,$version.FileMajorPart,$version.FileMinorPart)
Copy-Item -LiteralPath $exe.FullName -Destination $target -Force
Get-Item -LiteralPath $target | Select-Object Name,Length
