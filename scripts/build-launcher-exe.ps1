#Requires -Version 5.1
<#
.SYNOPSIS
  Compila PlanningToolLauncher.exe (launcher Windows) senza dipendenze esterne.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$outExe = Join-Path $Root "PlanningToolLauncher.exe"
$srcFile = Join-Path $env:TEMP "PlanningToolLauncher.cs"

$cs = @'
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    static int Main()
    {
        try
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            string script = Path.Combine(exeDir, "scripts", "pilot-launch.ps1");
            if (!File.Exists(script))
            {
                MessageBox.Show(
                    "File mancante:\n" + script +
                    "\n\nAvvia questo .exe dalla cartella del progetto Planning Tool.",
                    "Planning Tool",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 2;
            }

            string cmd = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.System),
                "cmd.exe");

            // Visible console; pause on failure so the user can read errors.
            string args =
                "/c title Planning Tool && " +
                "powershell -NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" " +
                "& if errorlevel 1 (echo. & echo AVVIO BLOCCATO - premi un tasto & pause >nul & exit /b 1)";

            var psi = new ProcessStartInfo
            {
                FileName = cmd,
                Arguments = args,
                WorkingDirectory = exeDir,
                UseShellExecute = true,
            };

            using (var p = Process.Start(psi))
            {
                if (p == null)
                {
                    MessageBox.Show(
                        "Impossibile avviare il launcher.",
                        "Planning Tool",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return 3;
                }
                p.WaitForExit();
                if (p.ExitCode != 0)
                {
                    MessageBox.Show(
                        "Avvio bloccato: verifica o test falliti (codice " + p.ExitCode + ").\n" +
                        "Controlla la finestra nera con i dettagli, correggi, poi rilancia.",
                        "Planning Tool - test non superati",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning);
                }
                return p.ExitCode;
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, "Planning Tool", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
'@

Set-Content -Path $srcFile -Value $cs -Encoding ASCII

$cscCandidates = @(
  "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
  "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)
$csc = $cscCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $csc) {
  throw "Compilatore C# non trovato (csc.exe)."
}

Get-Process -Name "PlanningToolLauncher" -ErrorAction SilentlyContinue |
  Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 400

Write-Host "Compilazione con: $csc"
$tmpOut = Join-Path $Root "PlanningToolLauncher.new.exe"
if (Test-Path $tmpOut) { Remove-Item $tmpOut -Force }
& $csc /nologo /target:winexe /optimize+ /r:System.Windows.Forms.dll /out:"$tmpOut" "$srcFile"
if ($LASTEXITCODE -ne 0) { throw "Compilazione launcher fallita." }
Move-Item -Force $tmpOut $outExe

Write-Host "Creato: $outExe" -ForegroundColor Green
