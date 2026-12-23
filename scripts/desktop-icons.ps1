#Requires -Version 5.1
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\src-tauri\icons"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-MarkBitmap([int]$Size) {
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(255, 11, 31, 51))
  $blue = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 37, 99, 235))
  $greenPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 5, 150, 105), [Math]::Max(4, $Size / 12))
  $greenPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $greenPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pad = [int]($Size * 0.12)
  $g.FillRectangle($blue, $pad, $pad, $Size - 2 * $pad, [int]($Size * 0.22))
  $g.DrawLines($greenPen, @(
    (New-Object System.Drawing.Point ([int]($Size * 0.28), [int]($Size * 0.62))),
    (New-Object System.Drawing.Point ([int]($Size * 0.44), [int]($Size * 0.76))),
    (New-Object System.Drawing.Point ([int]($Size * 0.74), [int]($Size * 0.42)))
  ))
  $g.Dispose()
  $blue.Dispose()
  $greenPen.Dispose()
  return $bmp
}

$master = New-MarkBitmap 1024
$masterPath = Join-Path $outDir "icon-source.png"
$master.Save($masterPath, [System.Drawing.Imaging.ImageFormat]::Png)
$master.Dispose()
Write-Host "Creato $masterPath"
