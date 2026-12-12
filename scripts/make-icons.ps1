# Membuat ikon PNG 16/32/48/128 untuk setiap extension.
# Jalankan dari root repo: powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot

$targets = @(
  @{ Dir = "shopee-kit";              Color = "#ee4d2d"; Glyph = "S" },
  @{ Dir = "bigseller-listing";        Color = "#4934b2"; Glyph = "L" },
  @{ Dir = "bigseller-inventory";      Color = "#4934b2"; Glyph = "V" },
  @{ Dir = "jaknot-kit";               Color = "#2563eb"; Glyph = "N" },
  @{ Dir = "jakmall-kit";              Color = "#f2300c"; Glyph = "K" },
  @{ Dir = "resi-wa";                             Color = "#16a34a"; Glyph = "R" },
  @{ Dir = "aliexpress-image-saver";              Color = "#ff7a18"; Glyph = "A" },
  @{ Dir = "xiapibuy-shopee-redirect";            Color = "#ee4d2d"; Glyph = "X" }
)

$sizes = @(16, 32, 48, 128)

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

foreach ($target in $targets) {
  $dir = Join-Path $root (Join-Path $target.Dir "icons")
  New-Item -ItemType Directory -Path $dir -Force | Out-Null

  foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bmp)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.Clear([System.Drawing.Color]::Transparent)

    $color = [System.Drawing.ColorTranslator]::FromHtml($target.Color)
    $brush = New-Object System.Drawing.SolidBrush($color)
    $radius = [Math]::Max(3, [Math]::Round($size * 0.22))
    $path = New-RoundedRectPath 0 0 $size $size $radius
    $graphics.FillPath($brush, $path)

    $fontSize = [float][Math]::Max(7, [Math]::Round($size * 0.56, 1))
    $font = New-Object System.Drawing.Font("Segoe UI", $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $textBrush = [System.Drawing.Brushes]::White

    $glyph = [string]$target.Glyph
    $textSize = $graphics.MeasureString($glyph, $font)
    $x = [float](($size - $textSize.Width) / 2)
    $y = [float](($size - $textSize.Height) / 2)
    $graphics.DrawString($glyph, $font, $textBrush, $x, $y)

    $out = Join-Path $dir ("icon{0}.png" -f $size)
    $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)

    $font.Dispose()
    $brush.Dispose()
    $graphics.Dispose()
    $bmp.Dispose()
  }
}

Write-Host "Ikon dibuat untuk $($targets.Count) extension."
