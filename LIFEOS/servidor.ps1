# ================================================================
# LifeOS — servidor local
# Serve esta pasta em http://localhost:8080 (só neste computador).
# Necessário para o login do Google Agenda, que não funciona
# com o arquivo aberto direto (file://).
# Para parar: feche esta janela.
# ================================================================
param([int]$Port = 8080, [switch]$NoBrowser)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootFull = [IO.Path]::GetFullPath($Root).TrimEnd('\') + '\'
$Types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json'; '.md' = 'text/plain; charset=utf-8'; '.svg' = 'image/svg+xml'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.ico' = 'image/x-icon'
  '.webp' = 'image/webp'; '.mp3' = 'audio/mpeg'; '.wav' = 'audio/wav'; '.woff2' = 'font/woff2'
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://localhost:$Port/")
try {
  $Listener.Start()
} catch {
  Write-Host "Nao foi possivel usar a porta $Port. Ela ja pode estar em uso (talvez o LifeOS ja esteja aberto)." -ForegroundColor Yellow
  Write-Host "Abra http://localhost:$Port no navegador ou feche a outra janela e tente de novo."
  Read-Host "Pressione Enter para sair"
  exit 1
}

Write-Host ""
Write-Host "  LifeOS rodando em http://localhost:$Port" -ForegroundColor Green
Write-Host "  Mantenha esta janela aberta enquanto usa o LifeOS. Para parar, feche-a."
if (-not $NoBrowser) { Start-Process "http://localhost:$Port" }
Write-Host ""

while ($Listener.IsListening) {
  try {
    $Ctx = $Listener.GetContext()
    $Path = [Uri]::UnescapeDataString($Ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($Path -eq '' -or $Path.EndsWith('/')) { $Path = $Path + 'index.html' }
    $File = [IO.Path]::GetFullPath((Join-Path $Root $Path))

    if ($File.StartsWith($RootFull, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $File -PathType Leaf)) {
      $Bytes = [IO.File]::ReadAllBytes($File)
      $Ext = [IO.Path]::GetExtension($File).ToLower()
      $Ctx.Response.ContentType = $(if ($Types.ContainsKey($Ext)) { $Types[$Ext] } else { 'application/octet-stream' })
      $Ctx.Response.Headers.Add('Cache-Control', 'no-cache')
      $Ctx.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    } else {
      $Ctx.Response.StatusCode = 404
    }
    $Ctx.Response.Close()
  } catch {
    # Uma requisição com erro não derruba o servidor
  }
}
