$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
node scripts/build.mjs
if ($LASTEXITCODE -ne 0) { throw 'Game build failed' }
dotnet publish desktop/Navy.csproj -c Release -o desktop/bin/game --nologo
if ($LASTEXITCODE -ne 0) { throw 'Windows build failed' }
$exe = Get-ChildItem -LiteralPath 'desktop/bin/game' -Filter '*.exe' | Select-Object -First 1
$version = $exe.VersionInfo
$folder = New-Item -ItemType Directory -Path 'build/desktop' -Force
$assets = Get-Content -Raw desktop/obj/project.assets.json | ConvertFrom-Json -AsHashtable
$packages = $assets.libraries.Values | Where-Object { $_.path -like 'microsoft.web.webview2/*' }
$paths = @($packages.path)
foreach ($framework in $assets.project.frameworks.Values) {
    foreach ($pack in $framework.downloadDependencies) {
        if ($pack.name -match '^Microsoft\.(NETCore|WindowsDesktop)\.App\.Runtime\.') {
            $paths += $pack.name.ToLowerInvariant() + '/' + $pack.version.TrimStart('[').Split(',')[0]
        }
    }
}
$notices = foreach ($path in ($paths | Sort-Object -Unique)) {
    $dir = Join-Path $assets.project.restore.packagesPath $path
    $files = Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -in 'LICENSE','LICENSE.txt','NOTICE.txt','THIRD-PARTY-NOTICES.txt' }
    if (!$files) { throw "Missing license for $path" }
    foreach ($file in $files) {
        "=== $path / $($file.Name) ==="
        Get-Content -Raw -LiteralPath $file.FullName
    }
}
$notices | Set-Content -LiteralPath (Join-Path $folder.FullName 'Windows-NOTICES.txt') -Encoding utf8
$target = Join-Path $folder.FullName ("{0} {1}.{2}.exe" -f $exe.BaseName,$version.FileMajorPart,$version.FileMinorPart)
Copy-Item -LiteralPath $exe.FullName -Destination $target -Force
Get-Item -LiteralPath $target | Select-Object Name,Length
