# Painel do vault AO VIVO no Windows (python vault_status.py serve) em http://localhost:<porta>.
# O mesmo que o vault-panel.sh faz no Mac/Linux:
#   powershell -ExecutionPolicy Bypass -File vault-panel.ps1 start     sobe em segundo plano (pid/log em %LOCALAPPDATA%\vault-panel)
#   ... stop | status | restart | open | ensure
# ensure = para hook (Claude Code SessionStart, inclusive do WSL via powershell.exe): idempotente, silencioso, sempre sai 0.
# local.env (ao lado deste arquivo, fora do git) define VAULT_PANEL_VAULT, VAULT_PANEL_PORT etc. — ver local.env.example.
param([string]$Comando = '', [string]$Extra = '')
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}   # acentos certos também quando a saída vai para um pipe (WSL)
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

# configuração local: KEY=VALUE, # comenta; vale só para este processo e o servidor que ele sobe
$envFile = Join-Path $Root 'local.env'
if (Test-Path $envFile) {
  foreach ($linha in Get-Content -Encoding UTF8 $envFile) {
    if ($linha -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
  }
}
$Port = if ($env:VAULT_PANEL_PORT) { $env:VAULT_PANEL_PORT } else { '8765' }
if ($Port -notmatch '^\d+$') {
  if ($Comando -eq 'ensure') { exit 0 }
  Write-Error "VAULT_PANEL_PORT inválida: $Port"; exit 2
}
$Base = Join-Path $env:LOCALAPPDATA 'vault-panel'
New-Item -ItemType Directory -Force -Path $Base | Out-Null
$PidFile = Join-Path $Base "panel-$Port.pid"
$LogFile = Join-Path $Base "panel-$Port.log"        # stdout e stderr do servidor
$LockFile = Join-Path $Base "panel-$Port.lock"
$BusyFile = Join-Path $Base "panel-$Port.ocupada"   # aviso já registrado: porta tomada por outro processo
$Url = "http://localhost:$Port"
$Health = "http://127.0.0.1:$Port/healthz"

function Get-Health([int]$timeout = 1) {
  try { return Invoke-RestMethod -Uri $Health -TimeoutSec $timeout -UseBasicParsing } catch { return $null }
}

function Test-PortOpen {   # alguém aceita conexão em 127.0.0.1:$Port?
  $c = New-Object System.Net.Sockets.TcpClient
  try {
    $r = $c.BeginConnect('127.0.0.1', [int]$Port, $null, $null)
    return ($r.AsyncWaitHandle.WaitOne(300) -and $c.Connected)
  } catch { return $false } finally { $c.Close() }
}

function Test-Panel([int]$procId, [string]$modo = 'estrito') {   # o pid é um 'vault_status.py serve' desta porta?
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
  if (-not $p -or -not $p.CommandLine) { return $false }
  $cmd = $p.CommandLine
  if ($cmd -notmatch 'vault_status\.py' -or $cmd -notmatch '\sserve(\s|$)') { return $false }
  if ($cmd -match '--port[=\s]+(\d+)') { return ($Matches[1] -eq $Port) }
  return ($modo -eq 'solto')
}

function Get-LivePid {   # pid do pidfile, se existe E é o painel desta porta; pidfile velho é apagado
  if (-not (Test-Path $PidFile)) { return $null }
  $txt = (Get-Content $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($txt -match '^\d+$' -and (Get-Process -Id ([int]$txt) -ErrorAction SilentlyContinue) -and (Test-Panel ([int]$txt) 'estrito')) {
    return [int]$txt
  }
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
  return $null
}

function Get-Python {   # interpretador com networkx: o do local.env, o .venv do repo, o do sistema
  $cands = @()
  if ($env:VAULT_PANEL_PYTHON) { $cands += $env:VAULT_PANEL_PYTHON }
  $cands += (Join-Path $Root '.venv\Scripts\python.exe'), 'python'
  foreach ($c in $cands) {
    try {
      & $c -c 'import importlib.util as u, sys; sys.exit(u.find_spec(''networkx'') is None)' 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) { return $c }
    } catch {}
  }
  return 'python'   # nenhum tem: sobe assim mesmo (o grafo aparece como indisponível, com a instrução)
}

function Start-Server {   # sobe em segundo plano, sem janela, sem esperar
  # Pelo WMI, não pelo Start-Process: o processo nasce solto, sem herdar os handles de quem chamou. Com o
  # Start-Process o python herda o stdout do powershell e quem chamou (o hook do WSL, um pipe) espera o painel sair.
  $py = Get-Python
  if ($py -notmatch '[\\/]') { $c = Get-Command $py -ErrorAction SilentlyContinue; if ($c) { $py = $c.Source } }
  $script = Join-Path $Root 'vault_status.py'
  $args_ = "serve --port $Port"
  if ($env:VAULT_PANEL_VAULT) { $args_ += " --vault `"$($env:VAULT_PANEL_VAULT)`"" }
  if ($env:VAULT_PANEL_NO_STATIC) { $args_ += ' --no-static' }
  # log não cresce sem limite: acima de 2 MB recomeça
  if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -gt 2MB) { Clear-Content $LogFile }
  # o processo do WMI não herda o ambiente deste: a configuração (local.env e VAULT_PANEL_* já definidas) vai pelo set
  $sets = @('set "PYTHONIOENCODING=utf-8"')   # log com acentos em UTF-8, não no código de página do console
  foreach ($v in Get-ChildItem Env: | Where-Object { $_.Name -like 'VAULT_PANEL_*' }) { $sets += "set `"$($v.Name)=$($v.Value)`"" }
  $linha = "cmd.exe /d /c `"$($sets -join ' && ') && `"$py`" `"$script`" $args_ >>`"$LogFile`" 2>&1`""
  $si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = $linha; CurrentDirectory = $Root; ProcessStartupInformation = $si }
  if ($r.ReturnValue -ne 0) { throw "Win32_Process.Create falhou (código $($r.ReturnValue))" }
  Set-Content -Path $PidFile -Value $r.ProcessId -Encoding ASCII
  return [int]$r.ProcessId
}

function Say([string]$m) { Write-Host $m }   # mensagem na tela (a saída das funções é o valor de retorno)
function Get-BusyMsg { "a porta $Port está ocupada por outro processo que não responde como o painel (veja: netstat -ano | findstr :$Port)" }

function Invoke-Start {
  if (Get-Health 1) { Remove-Item -Force $BusyFile -ErrorAction SilentlyContinue; Say "já está no ar: $Url"; return $true }
  $procId = Get-LivePid
  if ($procId) { Say "processo $procId existe mas ainda não responde (subindo?); aguardando…" }
  elseif (Test-PortOpen) { Say (Get-BusyMsg); return $false }
  else {
    Remove-Item -Force $BusyFile -ErrorAction SilentlyContinue
    $procId = Start-Server
    Say "subindo o painel (pid $procId, log $LogFile)…"
  }
  for ($i = 0; $i -lt 60; $i++) {
    if (Get-Health 1) { Say "no ar: $Url"; return $true }
    if (-not (Get-Process -Id $procId -ErrorAction SilentlyContinue)) {
      Say 'o servidor saiu; últimas linhas do log:'
      if (Test-Path $LogFile) { Get-Content $LogFile -Tail 15 | ForEach-Object { Say $_ } }
      Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
      return $false
    }
    Start-Sleep -Milliseconds 500
  }
  Say "não respondeu em 30 s; veja $LogFile"
  return $false
}

function Invoke-Stop {
  $procId = Get-LivePid
  if (-not $procId) {   # sem pidfile válido: pergunta o pid ao próprio servidor
    $h = Get-Health 1
    if (-not $h) { Say 'não está no ar'; return }
    $procId = [int]$h.pid
    if (-not (Test-Panel $procId 'solto')) { Say "o pid $procId informado na porta $Port não é um 'vault_status.py serve' desta porta — não mexo nele"; return }
  }
  # o servidor só lê o vault (nada a salvar): encerra a árvore (o python do .venv é um lançador com o processo real embaixo)
  & taskkill.exe /PID $procId /T /F 2>&1 | Out-Null
  for ($i = 0; $i -lt 20 -and (Get-Process -Id $procId -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 250 }
  Say "parado (pid $procId)"
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}

function Invoke-Status {
  $h = Get-Health 2
  if ($h) {
    Say "no ar: $Url"
    Say "  pid $($h.pid) · vault $($h.vault) · no ar há $($h.uptime_s) s"
    Say "  status v$($h.versao_status) (gerado $($h.gerado_em), reconstrução $($h.status_rebuild_s) s)"
    if ($h.status_erro) { Say "  ATENÇÃO: a última reconstrução do status falhou em $($h.status_erro_em): $($h.status_erro)" }
    $msg = if ($h.grafo_msg) { " — $($h.grafo_msg)" } else { '' }
    Say "  grafo v$($h.versao_grafo) [$($h.grafo_estado)] (gerado $($h.grafo_gerado_em), reconstrução $($h.grafo_rebuild_s) s)$msg"
    Say "  CPU do processo: $($h.cpu_pct_60s)% no último minuto · $($h.cpu_processo_s) s no total"
    $o = $h.observador
    if ($o) { Say "  observador: $($o.arquivos) arquivos · $($o.rapidas) varreduras rápidas ($($o.rapida_parede_ms) ms) · $($o.completas) completas ($($o.completa_parede_ms) ms) · $($o.erros) erros" }
    return 0
  }
  $procId = Get-LivePid
  if ($procId) { Say "processo $procId existe mas não responde em $Health (subindo, ou travado — veja $LogFile)"; return 1 }
  if (Test-PortOpen) { Say (Get-BusyMsg); return 1 }
  Say 'não está no ar (vault-panel.ps1 start)'
  return 3
}

function Invoke-Ensure {   # para hook: nunca bloqueia nem falha
  try {
    if (Get-Health 1) { Remove-Item -Force $BusyFile -ErrorAction SilentlyContinue; return }
    $lock = $null
    try { $lock = [System.IO.File]::Open($LockFile, 'OpenOrCreate', 'ReadWrite', 'None') } catch { return }   # outro ensure subindo
    try {
      if (Get-LivePid) { return }           # já está subindo (ou travado): não sobe outro
      if (Test-PortOpen) {                  # porta tomada por outro processo
        if (-not (Test-Path $BusyFile)) {
          Add-Content -Path $LogFile -Value ("[{0}] ensure: {1}; o painel não foi iniciado" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), (Get-BusyMsg))
          New-Item -ItemType File -Force -Path $BusyFile | Out-Null
        }
        return
      }
      Remove-Item -Force $BusyFile -ErrorAction SilentlyContinue
      Start-Server | Out-Null
    } finally { $lock.Close() }
  } catch {}
}

switch ($Comando) {
  'start'   { if (Invoke-Start) { exit 0 } else { exit 1 } }
  'stop'    { Invoke-Stop; exit 0 }
  'status'  { $rc = Invoke-Status; exit $rc }
  'restart' { Invoke-Stop; if (Invoke-Start) { exit 0 } else { exit 1 } }
  'open'    {
    if (-not (Invoke-Start)) { exit 1 }
    $u = if ($Extra -eq 'completo') { "$Url/completo" } else { $Url }
    Start-Process $u; exit 0
  }
  'ensure'  { Invoke-Ensure; exit 0 }
  default   { Say 'uso: vault-panel.ps1 {start|stop|status|restart|open [completo]|ensure}'; exit 2 }
}
