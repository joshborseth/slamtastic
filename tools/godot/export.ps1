# Exports the game on Windows, for the one thing that cannot be done on Linux: compiled shaders in the build (Godot's "shader baker").
#   export.ps1 <project.tgz of build.sh> <unpacked Slamtastic folder>     puts the new Slamtastic.exe into that folder
# Without them the game compiles every shader when it is first started. Godot 4.7.2 bakes for Direct3D 12 only in the editor for Windows,
# which alone has that code, and only with a window: with --headless nothing draws, the baker finds no renderer and leaves without a word
# (editor/export/shader_baker_export_plugin.cpp, _is_active). Only the first driver gets them: Vulkan and OpenGL compile as before.
param([Parameter(Mandatory)][string]$Project, [Parameter(Mandatory)][string]$Folder, [int]$Minutes = 40)
$ErrorActionPreference = 'Stop'
$version = '4.7.2'
$Folder = (Resolve-Path $Folder).Path
$Project = (Resolve-Path $Project).Path
# A short path: the names in the shader cache are long.
$work = Join-Path ([IO.Path]::GetPathRoot($Folder)) 'x'
New-Item -ItemType Directory $work | Out-Null
tar -xzf $Project -C $work
if ($LASTEXITCODE) { throw 'the project did not unpack' }

$name = "Godot_v$version-stable_win64.exe"
$from = "https://github.com/godotengine/godot-builds/releases/download/$version-stable"
Push-Location $work
curl.exe -sfL --retry 3 -O "$from/$name.zip"
curl.exe -sfL --retry 3 -O "$from/SHA512-SUMS.txt"
$want = ((Select-String -SimpleMatch "  $name.zip" SHA512-SUMS.txt).Line -split ' ')[0]
if (-not $want -or (Get-FileHash -Algorithm SHA512 "$name.zip").Hash -ne $want) { throw 'the download of Godot is not the file it should be' }
Expand-Archive "$name.zip" -DestinationPath engine
Pop-Location
$templates = Join-Path $env:APPDATA "Godot\export_templates\$version.stable"
New-Item -ItemType Directory -Force $templates | Out-Null
Move-Item -Force (Join-Path $work 'version.txt'), (Join-Path $work 'windows_release_x86_64*.exe') $templates

$out = Join-Path $work 'out'
New-Item -ItemType Directory $out | Out-Null
$log = Join-Path $work 'export.log'
$took = Measure-Command {
  $p = Start-Process (Join-Path $work "engine\$($name -replace '\.exe$', '_console.exe')") -PassThru -NoNewWindow -ArgumentList @(
    '--log-file', $log, '--audio-driver', 'Dummy', '--path', (Join-Path $work 'godot'), '--export-release', 'Windows', (Join-Path $out 'Slamtastic.exe'))
  $null = $p.Handle
  if (-not $p.WaitForExit($Minutes * 60000)) { Stop-Process -Force $p; throw "the export was not done after $Minutes minutes" }
}
if ($p.ExitCode -ne 0) { throw "Godot left with $($p.ExitCode)" }
if (Select-String -Quiet 'SCRIPT ERROR|SHADER ERROR|Parse Error' $log) { throw 'errors on export' }
# The baker says nothing when it does nothing, so its work is counted.
$baked = @(Get-ChildItem -Recurse (Join-Path $work 'godot\.godot\exported') -Filter '*.cache' | Where-Object FullName -match 'shader_baker')
Write-Host "exported in $([int]$took.TotalSeconds) s, $($baked.Count) compiled shaders, $([int](($baked | Measure-Object Length -Sum).Sum / 1MB)) MB"
if ($baked.Count -lt 50) { throw 'the shaders are not in it' }
Copy-Item -Force (Join-Path $out '*.exe') $Folder
Remove-Item -Recurse -Force $work
