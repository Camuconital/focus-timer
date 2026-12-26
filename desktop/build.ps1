# Windows x64 build. A .NET Framework 4.8 runtime and Visual Studio's Roslyn compiler are sufficient.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# npm can inherit a PowerShell 7 module path when it launches Windows PowerShell.
# Load the built-in utilities belonging to the current host explicitly.
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1')
function Get-FocusTimerSha256([string] $FileName) {
    $digest = [System.Security.Cryptography.SHA256]::Create()
    try {
        return [BitConverter]::ToString($digest.ComputeHash([IO.File]::ReadAllBytes($FileName))).Replace('-','').ToLowerInvariant()
    } finally { $digest.Dispose() }
}
$root = Split-Path -Parent $PSScriptRoot
$fw = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$vswhere = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path -LiteralPath $vswhere)) { throw 'Visual Studio Build Tools with Roslyn is required.' }
$installPath = & $vswhere -latest -products '*' -requires Microsoft.Component.MSBuild -property installationPath
if (-not $installPath) { throw 'Missing Microsoft.Component.MSBuild' }
$csc = Join-Path $installPath 'MSBuild\Current\Bin\Roslyn\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw 'Roslyn csc.exe not found.' }
Push-Location $root
try {
    if (-not (Test-Path -LiteralPath 'release\FocusTimer.html')) { throw 'Run npm run build first.' }
    $version = '1.0.4402.50'
    $expected = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
    $cache = Join-Path $root '.packages'
    $sdk = Join-Path $cache "microsoft.web.webview2-$version"
    $package = Join-Path $cache "webview2-$version.zip"
    New-Item -ItemType Directory -Force -Path $cache,$sdk,'desktop\obj','release' | Out-Null
    if (-not (Test-Path -LiteralPath $package)) {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $endpoint = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
        Invoke-WebRequest -Uri $endpoint -OutFile $package -UseBasicParsing
    }
    if ((Get-FocusTimerSha256 $package) -ne $expected) {
        throw 'The Microsoft WebView2 SDK package does not match the pinned release.'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip=[IO.Compression.ZipFile]::OpenRead($package)
    try {
        foreach ($name in @('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.Wpf.dll',
            'runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')) {
            $entry = $zip.GetEntry($name)
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $sdk $entry.Name), $true)
        }
    } finally { $zip.Dispose() }

    $flags = @('/nologo','/noconfig','/nostdlib+','/deterministic+','/optimize+','/langversion:latest',
        '/platform:x64','/codepage:65001',"/r:$fw\mscorlib.dll","/r:$fw\System.dll",
        "/r:$fw\System.Core.dll","/r:$fw\System.Drawing.dll")
    & $csc @flags '/target:exe' '/out:desktop\obj\IconBuilder.exe' 'desktop\IconBuilder.cs'
    if ($LASTEXITCODE -ne 0) { throw 'Icon builder compilation failed' }
    & '.\desktop\obj\IconBuilder.exe' 'desktop\obj\FocusTimer.ico'
    if ($LASTEXITCODE -ne 0) { throw 'Icon generation failed' }

    $build = $flags + @('/target:winexe','/out:release\FocusTimer.exe',
        '/win32icon:desktop\obj\FocusTimer.ico','/win32manifest:desktop\app.manifest',
        "/r:$fw\System.Windows.Forms.dll","/r:$fw\System.Web.Extensions.dll","/r:$fw\System.Xml.dll",
        "/r:$fw\System.Xaml.dll","/r:$fw\System.Runtime.Serialization.dll","/r:$fw\System.Net.Http.dll",
        "/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll","/r:$fw\WPF\PresentationFramework.dll",
        "/r:$sdk\Microsoft.Web.WebView2.Core.dll","/r:$sdk\Microsoft.Web.WebView2.Wpf.dll",
        "/resource:$sdk\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll",
        "/resource:$sdk\Microsoft.Web.WebView2.Wpf.dll,Microsoft.Web.WebView2.Wpf.dll",
        "/resource:$sdk\WebView2Loader.dll,WebView2Loader.dll","/resource:$sdk\LICENSE.txt,WebView2License",
        "/resource:$sdk\NOTICE.txt,WebView2Notice",'/resource:desktop\Capsule.xaml,Capsule.xaml',
        '/resource:release\FocusTimer.html,index.html','desktop\Program.cs','desktop\MainWindow.cs','desktop\Capsule.cs')
    & $csc @build
    if ($LASTEXITCODE -ne 0) { throw 'Windows app compilation failed' }
    $files = @('FocusTimer.exe', 'FocusTimer.html')
    $sums = foreach ($name in $files) {
        $hash = Get-FocusTimerSha256 (Join-Path $root "release\$name")
        $hash + '  ' + $name
    }
    [IO.File]::WriteAllText((Join-Path $root 'release\SHA256SUMS.txt'), ($sums -join "`n") + "`n", [Text.Encoding]::ASCII)
    Get-Item 'release\FocusTimer.exe' | Select-Object Name,Length
} finally { Pop-Location }
