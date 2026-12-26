[CmdletBinding()]
param(
    [ValidateSet("all", "cursor", "codex", "claude")]
    [string]$Target = "all",

    [ValidateSet("copy", "link")]
    [string]$Mode = "copy",

    [switch]$SkipExisting
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$SkillsSource = Join-Path $RepoRoot "skills"
$skills = @(Get-ChildItem -LiteralPath $SkillsSource -Directory | Where-Object {
    Test-Path -LiteralPath (Join-Path $_.FullName "SKILL.md") -PathType Leaf
})
if ($skills.Count -eq 0) {
    throw "No skills found in $SkillsSource"
}

function Install-Item {
    param(
        [string]$SourcePath,
        [string]$DestPath,
        [string]$InstallMode
    )

    if (Test-Path -LiteralPath $DestPath) {
        if ($SkipExisting) {
            Write-Host "[SKIP] $DestPath"
            return
        }
        $existing = Get-Item -LiteralPath $DestPath -Force
        if ($existing.PSIsContainer -and ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            # Windows PowerShell can recurse into the source when removing a directory link.
            [IO.Directory]::Delete($DestPath)
        } else {
            Remove-Item -LiteralPath $DestPath -Recurse -Force
        }
    }

    if ($InstallMode -eq "link") {
        New-Item -ItemType SymbolicLink -Path $DestPath -Target $SourcePath | Out-Null
        Write-Host "[LINK] $DestPath -> $SourcePath"
    } else {
        Copy-Item -LiteralPath $SourcePath -Destination $DestPath -Recurse -Force
        Write-Host "[COPY] $SourcePath -> $DestPath"
    }
}

function Sync-Target {
    param(
        [string]$Name,
        [string]$SkillsDestRoot
    )

    Write-Host "`n=== Syncing to $Name ($Mode) ===" -ForegroundColor Cyan

    New-Item -ItemType Directory -Path $SkillsDestRoot -Force | Out-Null

    foreach ($skill in $skills) {
        $dest = Join-Path $SkillsDestRoot $skill.Name
        Install-Item -SourcePath $skill.FullName -DestPath $dest -InstallMode $Mode
    }
}

$targets = @()
if ($Target -eq "all" -or $Target -eq "cursor") {
    $targets += @{
        Name   = "Cursor"
        Skills = Join-Path $HOME ".cursor\skills"
    }
}
if ($Target -eq "all" -or $Target -eq "codex") {
    $targets += @{
        Name   = "Codex"
        Skills = Join-Path $HOME ".agents\skills"
    }
}
if ($Target -eq "all" -or $Target -eq "claude") {
    $targets += @{
        Name   = "Claude Code"
        Skills = Join-Path $HOME ".claude\skills"
    }
}

foreach ($t in $targets) {
    Sync-Target -Name $t.Name -SkillsDestRoot $t.Skills
}

Write-Host "`nDone." -ForegroundColor Green
