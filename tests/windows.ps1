# Run with Windows PowerShell in STA. Check the actual release without opening
# a window, entering Program.Main, or loading a user's WebView profile.
param([string]$Executable = (Join-Path $PSScriptRoot '..\release\FocusTimer.exe'))
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
function Assert-FocusClock([bool]$Condition, [string]$Description) {
    if (-not $Condition) { throw $Description }
}
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Executable).Path))
$snapshot = $assembly.GetType('FocusTimer.Snapshot', $true)
$clock = [Activator]::CreateInstance($snapshot, $true)
$clock.mode = 'stopwatch'
Assert-FocusClock ($clock.ValidClock() -and -not $clock.CanReset) 'Invalid fresh stopwatch'
Assert-FocusClock ($clock.Display(0) -eq '00:00:00' -and -not $clock.Finished(0)) 'Stopwatch rang at zero'
$clock.since = 10000
$clock.elapsedMs = 850
Assert-FocusClock ($clock.Elapsed(10150) -eq 1 -and $clock.CanReset) 'Incorrect fractional carry'
$elapsed = $clock.Elapsed(360010150)
Assert-FocusClock ($clock.Display($elapsed) -eq '100:00:01' -and -not $clock.Finished($elapsed)) 'Stopwatch was capped'
$clock.editing = $true
Assert-FocusClock (-not $clock.CanReset) 'Reset available during editing'
$clock.editing = $false
$clock.since = $null
$clock.elapsedMs = 0
$clock.canUndoReset = $true
Assert-FocusClock ($clock.ValidClock() -and $clock.CanReset) 'Undo unavailable after reset'
$clock.mode = 'countdown'
$clock.seconds = 60
Assert-FocusClock (-not $clock.ValidClock()) 'Undo leaked into countdown'
$clock.canUndoReset = $false
$clock.since = 10000
Assert-FocusClock ($clock.ValidClock() -and -not $clock.CanReset) 'Invalid countdown'
Assert-FocusClock ($clock.Display($clock.Elapsed(69999)) -eq '00:00:01') 'Countdown expired early'
Assert-FocusClock ($clock.Finished($clock.Elapsed(70000)) -and $clock.Elapsed(90000) -eq 60) 'Countdown did not stop'

Add-Type -AssemblyName PresentationFramework
$stream = $assembly.GetManifestResourceStream('Capsule.xaml')
try { $panel = [Windows.Markup.XamlReader]::Load($stream) } finally { $stream.Dispose() }
foreach ($name in 'Remaining','ElapsedLabel','LogTime','ResetWatch','Toggle','Arc','Glyph') {
    Assert-FocusClock ($null -ne $panel.FindName($name)) "Missing capsule control $name"
}
Write-Output 'Native stopwatch, countdown and embedded capsule checks passed.'
