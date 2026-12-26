param(
    [ValidateSet('home','quote')][string]$Task = 'home',
    [switch]$Check
)
$ErrorActionPreference = 'Stop'
$kotlinc = (Get-Command kotlinc.bat -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $kotlinc) {
    $kotlinc = (Get-Item "$env:ProgramFiles\Android\Android Studio*\plugins\Kotlin\kotlinc\bin\kotlinc.bat" -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
}
if (-not $kotlinc) { throw 'Cannot find kotlinc.bat. Add Kotlin/JVM to PATH.' }
$kotlinHome = Split-Path -Parent (Split-Path -Parent $kotlinc)
$lib = Join-Path $kotlinHome 'lib\kotlin-stdlib.jar'
$gradle = if ($env:GRADLE_USER_HOME) { $env:GRADLE_USER_HOME } else { Join-Path $HOME '.gradle' }
$jars = foreach ($name in 'kotlinx-coroutines-core-jvm','kotlinx-coroutines-test-jvm') {
    $path = Join-Path $gradle "caches\modules-2\files-2.1\org.jetbrains.kotlinx\$name\1.7.3\*\$name-1.7.3.jar"
    $jar = Get-Item -Path $path -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $jar) { throw "Missing $name 1.7.3 in the local Gradle cache." }
    $jar.FullName
}
$out = Join-Path ([IO.Path]::GetTempPath()) ("load-" + [guid]::NewGuid().ToString('N') + ".jar")
try {
    & java -cp "$kotlinHome\lib\*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler `
        -kotlin-home $kotlinHome (Join-Path $PSScriptRoot 'Load.kt') -classpath ($jars -join ';') -d $out
    if ($LASTEXITCODE -ne 0) { throw 'Compilation failed.' }
    $params = @($Task)
    if ($Check) { $params += '--check' }
    & java -cp ((@($out, $lib) + $jars) -join ';') LoadKt @params
    if ($LASTEXITCODE -ne 0) { throw 'Test failed.' }
} finally {
    if (Test-Path -LiteralPath $out -PathType Leaf) { Remove-Item -LiteralPath $out }
}
