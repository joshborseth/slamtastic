# Checks a build of the game on Windows. The folder is what one gets by unpacking Slamtastic.zip.
#   check.ps1 tests <folder>                              the project's tests inside the game itself, without a window
#   check.ps1 draw  <folder> <pictures> <driver> <want>   draws everything (godot/tests/draw/draw.gd) beginning with that driver (d3d12, vulkan,
#                                                         opengl3, or "default" for what a player gets) and fails if another one than <want>
#                                                         did the drawing in the end
#   check.ps1 start <folder> <pictures>                   starts the game the way a player does, waits, and takes a picture of the whole screen
#   check.ps1 match <folder>                              a server and two players, each a game of its own, play one match over the network
#   check.ps1 play  <folder> <pictures>                   one match against bots, drawn, with pictures of it
#   check.ps1 bench <folder> <pictures>                   the game's own benchmark (godot/bench), a few seconds of it, small, twice. Its reports land in <pictures>
#         -Share 2/4 draws every fourth thing only, from the second on, for several machines that share the work.
param([Parameter(Mandatory)][ValidateSet('tests', 'draw', 'start', 'match', 'play', 'bench')][string]$What, [Parameter(Mandatory)][string]$Folder,
  [string]$Pictures = '', [string]$Driver = 'default', [string]$Want = '', [int]$Minutes = 20,
  [string]$Share = '1/1')
$ErrorActionPreference = 'Stop'
$Folder = (Resolve-Path $Folder).Path
$log = Join-Path $Folder 'check.log'
$other = Join-Path $Folder 'override.cfg'
if ($Pictures) { New-Item -ItemType Directory -Force $Pictures | Out-Null; $Pictures = (Resolve-Path $Pictures).Path }

# The exported game refuses a scene on its command line. It does read override.cfg next to itself, and that can name another first scene.
function Use-Scene([string]$scene) { [IO.File]::WriteAllText($other, "[application]`n`nrun/main_scene=`"$scene`"`n") }

# Slamtastic.exe has no console, so the small one beside it starts it, shows what it prints while it runs, and leaves with its result.
function Start-Game([string[]]$words, [string]$to = $log) {
  Remove-Item $to -ErrorAction SilentlyContinue
  $p = Start-Process (Join-Path $Folder 'Slamtastic.console.exe') -ArgumentList (@('--log-file', "`"$to`"") + $words) -PassThru -NoNewWindow
  $null = $p.Handle # without this PowerShell forgets the exit code
  return $p
}

function Wait-Game($p) {
  if (-not $p.WaitForExit($Minutes * 60000)) { throw "still running after $Minutes minutes" }
  return $p.ExitCode
}

function Invoke-Game([string[]]$words) { return Wait-Game (Start-Game $words) }

try {
  switch ($What) {
    'tests' {
      Use-Scene 'res://tests/run.tscn'
      $code = Invoke-Game @('--headless')
      $said = Get-Content $log -Raw -Encoding utf8
      if ("$said" -match 'SCRIPT ERROR|Parse Error') { throw 'script errors' }
      if ("$said" -notmatch '(?m)^[1-9]\d* tests, 0 failed') { throw "the tests did not come to a good end (the game left with $code)" }
      if ($code -ne 0) { throw "the game left with $code" }
    }
    'draw' {
      Use-Scene 'res://tests/draw/draw.tscn'
      $words = @('--audio-driver', 'Dummy')
      if ($Driver -ne 'default') { $words += @('--rendering-driver', $Driver) }
      $code = Invoke-Game ($words + @('--', "`"$Pictures`"", "--share=$Share"))
      $said = Get-Content $log -Raw -Encoding utf8
      if ("$said" -notmatch '(?m)^draw: finished with 0') { throw "the drawing did not come to a good end (the game left with $code)" }
      $first = Get-Content (Join-Path $Pictures 'report.txt') -TotalCount 1
      if ($Want -and -not $first.Trim().EndsWith(", $Want")) { throw "this was to be drawn by $Want, and was: $first" }
    }
    'match' {
      $port = 5290
      $said = Join-Path $Folder 'server.log'
      # The server has to have begun before override.cfg is there: it is the game as it is.
      Remove-Item $other -ErrorAction SilentlyContinue
      $server = Start-Game @('--headless', '--', '--server', '--port', $port, '--mode', 'tdm', '--best', '1', '--bots', '8', '--minutes', '1', '--ready', 'all') $said
      for ($i = 0; $i -lt 60 -and -not ((Test-Path $said) -and (Select-String -Quiet 'server on port' $said)); $i++) { Start-Sleep 1 }
      if ($i -eq 60) { throw 'the server did not begin' }
      Use-Scene 'res://game/play_demo.tscn'
      $players = foreach ($n in 1, 2) {
        Start-Game @('--headless', '--', '--robot', '--tell', '--join', "127.0.0.1:$port", '--name', "Robot$n", '--people', '2', '--games', '1') (Join-Path $Folder "client$n.log")
      }
      foreach ($p in $players) { $code = Wait-Game $p; if ($code -ne 0) { throw "a player left with $code" } }
      $ends = foreach ($n in 1, 2) { (Select-String '^CLIENT \{.*"score":(\[[^\]]*\])' (Join-Path $Folder "client$n.log")).Matches.Groups[1].Value }
      Write-Host "the score, as each of the two has it: $($ends -join ' and ')"
      if (@($ends).Count -ne 2 -or $ends[0] -ne $ends[1]) { throw 'the two do not agree on the score' }
      if (Select-String -Quiet 'SCRIPT ERROR' (Join-Path $Folder '*.log')) { throw 'script errors' }
    }
    'play' {
      Use-Scene 'res://game/play_demo.tscn'
      $code = Invoke-Game @('--audio-driver', 'Dummy', '--', '--robot', '--mode', 'hp', '--minutes', '1', '--shots', "`"$Pictures`"", '--at', '3,10,25')
      if ($code -ne 0) { throw "the game left with $code" }
      if ((Get-Content $log -Raw -Encoding utf8) -match 'SHADER ERROR|SCRIPT ERROR') { throw 'errors while playing' }
      $shots = @(Get-ChildItem $Pictures -Filter *.png)
      Write-Host "pictures of the match: $($shots.Name -join ', ')"
      if ($shots.Count -lt 3) { throw 'there are not three pictures' }
    }
    'bench' {
      # As a person would measure: the game as it is, with words behind it. Small, because a processor draws here. Nobody has started this copy
      # before, so the first time shows how long the first start takes, and the second what is saved once Windows and Godot have their caches.
      Remove-Item $other -ErrorAction SilentlyContinue
      foreach ($time in 'first', 'second') {
        $to = Join-Path $Pictures $time
        $long = if ($time -eq 'first') { @('--bench-seconds', '10') } else { @('--bench-seconds', '1', '--bench-only', 'views') }
        $code = Invoke-Game (@('--audio-driver', 'Dummy', '--', '--bench', '--bench-quality', '1', '--bench-size', '640x360', '--bench-into', "`"$to`"") + $long)
        if ($code -ne 0) { throw "the game left with $code" }
        if ((Get-Content $log -Raw -Encoding utf8) -match 'SHADER ERROR|SCRIPT ERROR') { throw 'errors in the benchmark' }
        foreach ($f in 'bench.txt', 'bench.json') { if (-not (Test-Path (Join-Path $to $f))) { throw "there is no $f" } }
        $said = Get-Content (Join-Path $to 'bench.json') -Raw -Encoding utf8 | ConvertFrom-Json
        Write-Host "$time start: $($said.load_s) s to load the match, $($said.pipelines_at_load) pipelines made for it, $($said.all.late_pipelines) late ones while playing"
        if (Select-String -Quiet -CaseSensitive 'WRONG' (Join-Path $to 'bench.txt')) { throw 'the benchmark says that something is wrong, see bench.txt' }
        if ($time -eq 'first' -and @($said.sections).Count -lt 9) { throw 'not every part was measured' }
      }
    }
    'start' {
      Remove-Item $other -ErrorAction SilentlyContinue
      $p = Start-Process (Join-Path $Folder 'Slamtastic.exe') -ArgumentList @('--log-file', "`"$log`"") -PassThru
      $null = $p.Handle
      Add-Type -AssemblyName System.Windows.Forms, System.Drawing
      # How much there is to see, second by second: when it jumps, the menu is there.
      $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $small = New-Object System.Drawing.Bitmap $b.Width, $b.Height
      $since = [Diagnostics.Stopwatch]::StartNew()
      $seen = while ($since.Elapsed.TotalSeconds -lt 45) {
        Start-Sleep -Milliseconds 500
        $pen = [System.Drawing.Graphics]::FromImage($small); $pen.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); $pen.Dispose()
        $set = @{}
        for ($y = 20; $y -lt $b.Height; $y += 40) { for ($x = 20; $x -lt $b.Width; $x += 40) { $set[$small.GetPixel($x, $y).ToArgb()] = 1 } }
        "$([math]::Round($since.Elapsed.TotalSeconds, 1)):$($set.Count)"
      }
      Write-Host "seconds since the start, and how many colours are on the screen: $($seen -join '  ')"
      $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $shot = New-Object System.Drawing.Bitmap $area.Width, $area.Height
      $g = [System.Drawing.Graphics]::FromImage($shot)
      $g.CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
      $shot.Save((Join-Path $Pictures 'start.png'))
      if (Test-Path $log) { Get-Content $log -Encoding utf8 | Out-Host }
      if ($p.HasExited) { throw "the game was gone after 45 seconds, with $($p.ExitCode)" }
      $p.Refresh()
      Write-Host "window: '$($p.MainWindowTitle)', answers: $($p.Responding), memory: $([int]($p.WorkingSet64 / 1MB)) MB, screen: $($area.Width) x $($area.Height)"
      $answers = $p.Responding
      Stop-Process $p -Force
      if (-not $answers) { throw 'the window does not answer' }
      # The middle of the screen, which the window covers. One colour there is the white (or black, or grey) screen this check is for.
      $colours = @{}
      for ($y = [int]($area.Height / 4); $y -lt $area.Height * 3 / 4; $y += 6) {
        for ($x = [int]($area.Width / 4); $x -lt $area.Width * 3 / 4; $x += 6) { $colours[$shot.GetPixel($x, $y).ToArgb()] = 1 }
      }
      Write-Host "colours in the middle of the screen: $($colours.Count)"
      if ((Get-Content $log -Raw -Encoding utf8) -match 'SHADER ERROR|SCRIPT ERROR') { throw 'errors while starting' }
      if ($colours.Count -lt 8) { throw 'the game shows one flat colour' }
    }
  }
  Write-Host "check.ps1: $What is fine"
} finally {
  Get-Process Slamtastic* -ErrorAction SilentlyContinue | Stop-Process -Force
  Remove-Item $other -ErrorAction SilentlyContinue
}
