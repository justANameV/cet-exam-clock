$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$outDir = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$html = [System.IO.File]::ReadAllText((Join-Path $root 'index.html'), [System.Text.UTF8Encoding]::new($false))
$css = [System.IO.File]::ReadAllText((Join-Path $root 'styles.css'), [System.Text.UTF8Encoding]::new($false))
$js = [System.IO.File]::ReadAllText((Join-Path $root 'app.js'), [System.Text.UTF8Encoding]::new($false))

# Inline CSS and JS, and remove external manifest link for standalone single-file usage
$html = $html.Replace('<link rel="manifest" href="manifest.json">', '')
$html = $html.Replace('<link rel="stylesheet" href="styles.css">', "<style>`n$css`n</style>")
$html = $html.Replace('<script src="app.js" defer></script>', "<script>`n$js`n</script>")

$outFile = Join-Path $outDir 'cet-clock-standalone.html'
[System.IO.File]::WriteAllText($outFile, $html, [System.Text.UTF8Encoding]::new($false))
Write-Host "Generated standalone single-file bundle: $outFile"
