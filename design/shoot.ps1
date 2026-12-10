# Regenerates the mockup screenshots with headless Edge. Run from anywhere: .\design\shoot.ps1
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$out = $PSScriptRoot
$url = "file:///" + ($PSScriptRoot -replace '\\', '/') + "/mockup.html"
$shots = @(
  @{ n = "visual-builder-dax.png";  h = "#bare=1";                                          w = 1600; ht = 1000 },
  @{ n = "visual-dax-model.png";    h = "#bare=1&views=dax,model&suggest=0&find=1&multi=1&res=grid"; w = 1600; ht = 1000 },
  @{ n = "visual-model-picker.png"; h = "#bare=1&suggest=0&picker=1";                       w = 1600; ht = 1000 },
  @{ n = "visual-result-filter.png";  h = "#bare=1&suggest=0&colmenu=1";                  w = 1600; ht = 1000 },
  @{ n = "visual-saved-queries.png";  h = "#bare=1&suggest=0&qmenu=1";                    w = 1600; ht = 1000 },
  @{ n = "visual-define-measure.png"; h = "#bare=1&suggest=0&define=1";                   w = 1600; ht = 1000 },
  @{ n = "wireframe.png";           h = "#bare=1&mode=wireframe&views=builder,dax,model&find=1&hover=1"; w = 2560; ht = 1560 }
)
foreach ($s in $shots) {
  # headless Edge sometimes hangs after loading, so each shot gets up to three short attempts
  $done = $false
  foreach ($try in 1..3) {
    # a fresh profile per attempt: a reused one can hand off to a lingering Edge and write nothing
    $ud = Join-Path $env:TEMP ("edge-mock-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
    $p = Start-Process -FilePath $edge -PassThru -WindowStyle Hidden -ArgumentList @(
      "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
      "--window-size=$($s.w),$($s.ht)", "--user-data-dir=$ud",
      "--screenshot=`"$out\$($s.n)`"", "`"$url$($s.h)`"")
    if ($p.WaitForExit(15000)) { $done = $true; break }
    $p.Kill()
  }
  if ($done) { "$($s.n) written $((Get-Item "$out\$($s.n)").LastWriteTime.ToString('HH:mm:ss'))" } else { "$($s.n) FAILED after 3 attempts" }
}
