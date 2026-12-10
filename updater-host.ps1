$ErrorActionPreference = 'Stop'
$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$updateBat = Join-Path $appDir 'update.bat'

$stdin = [Console]::OpenStandardInput()
$lenBytes = New-Object byte[] 4
$read = $stdin.Read($lenBytes, 0, 4)
if ($read -lt 4) { exit 0 }

$msgLen = [BitConverter]::ToInt32($lenBytes, 0)
if ($msgLen -le 0 -or $msgLen -gt 1048576) { exit 0 }

$msgBytes = New-Object byte[] $msgLen
$offset = 0
while ($offset -lt $msgLen) {
    $chunk = $stdin.Read($msgBytes, $offset, $msgLen - $offset)
    if ($chunk -le 0) { break }
    $offset += $chunk
}

$msgJson = [System.Text.Encoding]::UTF8.GetString($msgBytes) | ConvertFrom-Json

function Send-NativeResponse($obj) {
    $json = $obj | ConvertTo-Json -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $out = [Console]::OpenStandardOutput()
    $outLen = [BitConverter]::GetBytes([int]$bytes.Length)
    $out.Write($outLen, 0, 4)
    $out.Write($bytes, 0, $bytes.Length)
    $out.Flush()
}

if ($msgJson.action -eq 'run_update') {
    try {
        $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "`"$updateBat`" --silent" -WorkingDirectory $appDir -WindowStyle Hidden -Wait -PassThru
        if ($proc.ExitCode -eq 0) {
            Send-NativeResponse @{ success = $true; message = 'Updated successfully' }
        } else {
            Send-NativeResponse @{ success = $false; error = ('Updater exited with code ' + $proc.ExitCode) }
        }
    } catch {
        Send-NativeResponse @{ success = $false; error = $_.Exception.Message }
    }
} else {
    Send-NativeResponse @{ success = $false; error = 'Unknown action' }
}
