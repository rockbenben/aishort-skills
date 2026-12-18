#Requires -Version 7.4
param([Parameter(Mandatory)][string]$Report)

$ErrorActionPreference = 'Stop'
$source = (Resolve-Path -LiteralPath $Report).Path
$templates = Join-Path $PSScriptRoot '../templates'
$root = [IO.Directory]::CreateTempSubdirectory('wpf-startup-audit-')
try {
    $project = New-Item -ItemType Directory -Path (Join-Path $root.FullName 'audit')
    Copy-Item -LiteralPath (Join-Path $templates 'ElevatedStartup.cs') -Destination $root.FullName
    Copy-Item -LiteralPath (Join-Path $templates 'ElevatedStartup.Tests/ElevatedStartup.Tests.csproj.txt') -Destination (Join-Path $project.FullName 'Audit.csproj')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'StartupReadback.cs') -Destination (Join-Path $project.FullName 'Program.cs')
    Push-Location $project.FullName
    try {
        dotnet run -c Release -- $source
        if ($LASTEXITCODE) { throw 'Startup readback failed' }
    } finally { Pop-Location }
} finally {
    if ($root.Parent.FullName -eq [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath()) -and
        $root.Name.StartsWith('wpf-startup-audit-')) {
        Remove-Item -LiteralPath $root.FullName -Recurse -Force
    }
}
