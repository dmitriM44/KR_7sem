# Run in a separate PowerShell process from the repository root, after npm run build.
param([string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference = 'Stop'
function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Failed: $Program (exit $LASTEXITCODE)" }
}
$qaDir = Join-Path ([IO.Path]::GetTempPath()) ('dsl_qa_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $qaDir | Out-Null
$cluster = Join-Path $qaDir 'data'
$passwordFile = Join-Path $qaDir 'init-password'
$env:PGPASSWORD = [guid]::NewGuid().ToString('N')
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$started = $false
try {
    [IO.File]::WriteAllText($passwordFile, $env:PGPASSWORD)
    Invoke-Checked "$PgBin/initdb.exe" @('-D',$cluster,'-U','dslqa','-A','scram-sha-256',"--pwfile=$passwordFile",'--encoding=UTF8','--locale=C')
    Remove-Item -LiteralPath $passwordFile
    Invoke-Checked "$PgBin/pg_ctl.exe" @('-D',$cluster,'-l',"$qaDir/postgres.log",'-o',"-h 127.0.0.1 -p $port",'-w','start')
    $started = $true
    foreach ($name in @('dsl_demo_regression','dsl_demo_control')) {
        Invoke-Checked "$PgBin/createdb.exe" @('-h','127.0.0.1','-p',"$port",'-U','dslqa',$name)
        $env:DATABASE_URL = "postgresql://dslqa:$($env:PGPASSWORD)@127.0.0.1:$port/$name"
        Invoke-Checked '.\node_modules\.bin\prisma.cmd' @('migrate','deploy')
        Invoke-Checked '.\node_modules\.bin\prisma.cmd' @('migrate','status')
        if ($name -eq 'dsl_demo_regression') {
            $env:DSL_DEMO_SEED = '1'
            Invoke-Checked '.\node_modules\.bin\ts-node.cmd' @('src/db/seed.ts') | Out-Null
            Invoke-Checked 'node' @('scripts/backend-check.cjs')
        } else {
            Invoke-Checked 'node' @('scripts/backend-check.cjs','--demo')
        }
    }
} finally {
    if ($started) { Invoke-Checked "$PgBin/pg_ctl.exe" @('-D',$cluster,'-w','stop','-m','fast') }
    $resolved = (Resolve-Path -LiteralPath $qaDir).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and
        [IO.Path]::GetFileName($resolved) -match '^dsl_qa_[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
