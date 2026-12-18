param(
    [Parameter(Mandatory, Position=0)][string]$Project,
    [switch]$Profiles
)

$ErrorActionPreference = 'Stop'
$file = Get-Item -LiteralPath $Project
if ($file.Extension -ne '.csproj' -or $file.PSIsContainer) { throw 'Expected an application .csproj' }
$sdk = dotnet --version
if ($LASTEXITCODE -or $sdk -notmatch '^10\.0\.\d+$') { throw "Expected stable .NET 10 SDK, got $sdk" }

function Read-BuildProperties([string]$Profile) {
    $options = @('-p:Configuration=Release', '-getProperty:UseWPF,TargetFramework,RuntimeIdentifier,SelfContained,PublishDir')
    if ($Profile) { $options += "-p:PublishProfile=$Profile" }
    $output = dotnet msbuild $file.FullName @options
    if ($LASTEXITCODE) { throw "MSBuild evaluation failed for $Profile" }
    $properties = (ConvertFrom-Json -InputObject ($output -join "`n")).Properties
    if ($properties.UseWPF -ne 'true' -or $properties.TargetFramework -notmatch '^net10\.0-windows(?:\d+(?:\.\d+)*)?$') {
        throw "Expected UseWPF=true and net10.0-windows for $Profile, got $($properties.UseWPF) and $($properties.TargetFramework)"
    }
    return $properties
}

$base = Read-BuildProperties ''
Write-Output "SDK $sdk, WPF $($base.TargetFramework)"
if ($Profiles) {
    $destinations = @{}
    foreach ($rid in 'win-x64', 'win-arm64') {
        foreach ($suffix in '', '-needs-dotnet10') {
            $profile = $rid + $suffix
            $source = Join-Path $file.DirectoryName "Properties/PublishProfiles/$profile.pubxml"
            if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Missing $source" }
            $props = Read-BuildProperties $profile
            $selfContained = ($suffix -eq '').ToString()
            if ($props.RuntimeIdentifier -ne $rid -or $props.SelfContained -ne $selfContained) {
                throw "$profile requires RuntimeIdentifier=$rid and SelfContained=$selfContained"
            }
            if (-not $props.PublishDir) { throw "Missing PublishDir for $profile" }
            $directory = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath($props.PublishDir, $file.DirectoryName))
            if ($destinations.ContainsKey($directory)) { throw "$profile and $($destinations[$directory]) share PublishDir $directory" }
            $destinations[$directory] = $profile
            Write-Output "$profile -> $directory"
        }
    }
}
