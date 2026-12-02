/**
 * Helpers for setting wallpapers on Windows (PowerShell script)
 * and Android (Web Share API / direct image picker).
 */

export function buildWindowsWallpaperScript(filename: string): string {
  return `# StarryWalls — Windows Desktop Wallpaper Setter
# Place this script in the same folder as "${filename}" (for example, Downloads) and right-click -> Run with PowerShell.

$imagePath = Join-Path $PSScriptRoot "${filename}"
if (-not (Test-Path $imagePath)) {
  Write-Host "Could not find ${filename} next to this script. Make sure both files are in the same folder." -ForegroundColor Yellow
  exit 1
}

$destDir = Join-Path $env:USERPROFILE "Pictures\\StarryWalls"
New-Item -ItemType Directory -Force -Path $destDir | Out-Null
$destPath = Join-Path $destDir "${filename}"
Copy-Item -Path $imagePath -Destination $destPath -Force

Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class StarryWallsNative {
  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@

[StarryWallsNative]::SystemParametersInfo(20, 0, $destPath, 3) | Out-Null
Write-Host "StarryWalls wallpaper applied from $destPath" -ForegroundColor Cyan
`;
}

export function buildDailyWindowsTaskScript(
  appOrigin: string,
  stylePreset: string,
  width: number,
  height: number
): string {
  return `# StarryWalls — Daily Auto-Wallpaper Companion Script
# Schedule this script daily with Windows Task Scheduler to refresh your desktop wallpaper automatically.

$apiUrl = "${appOrigin}/api/generate-wallpaper"
$destDir = Join-Path $env:USERPROFILE "Pictures\\StarryWalls\\Daily"
New-Item -ItemType Directory -Force -Path $destDir | Out-Null

$body = @{
  prompt = "Poetic seasonal night sky over quiet horizons"
  stylePreset = "${stylePreset}"
  deviceCategory = "windows"
  targetWidth = ${width}
  targetHeight = ${height}
  autoEnhance = $true
  blendInspiration = $true
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri $apiUrl -Method Post -ContentType "application/json" -Body $body
$base64 = ($response.imageDataUrl -split ",")[1]
$bytes = [Convert]::FromBase64String($base64)
$todayFile = Join-Path $destDir ("starrywalls-" + (Get-Date -Format "yyyy-MM-dd") + ".png")
[IO.File]::WriteAllBytes($todayFile, $bytes)

Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class StarryWallsDaily {
  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@

[StarryWallsDaily]::SystemParametersInfo(20, 0, $todayFile, 3) | Out-Null
Write-Host "Applied today's StarryWalls wallpaper: $todayFile"
`;
}

export function downloadTextFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function canUseNativeImageShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export async function shareImageBlobToAndroid(blob: Blob, filename: string, title: string): Promise<boolean> {
  if (!canUseNativeImageShare()) return false;
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({
    title: `${title} — StarryWalls`,
    text: "Set as wallpaper on Android",
    files: [file],
  });
  return true;
}

export function buildDefaultSocialCaption(
  title: string,
  stylePreset: string,
  width: number,
  height: number
): string {
  const styleTag = stylePreset.replace(/[^a-zA-Z0-9]/g, "");
  return `Painted "${title}" in ${stylePreset} (${width}×${height}) with StarryWalls. Under swirling cobalt skies and golden starlight. #StarryWalls #AIWallpaper #${styleTag} #DigitalArt`;
}

export async function shareWallpaperViaWebShare(
  blob: Blob,
  filename: string,
  title: string,
  caption: string
): Promise<{ shared: boolean; mode: "files" | "text" | "unsupported" }> {
  if (!canUseNativeImageShare()) {
    return { shared: false, mode: "unsupported" };
  }

  const file = new File([blob], filename, { type: blob.type || "image/png" });
  const supportsFiles =
    typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  if (supportsFiles) {
    await navigator.share({
      title: `${title} — StarryWalls`,
      text: caption,
      files: [file],
    });
    return { shared: true, mode: "files" };
  }

  await navigator.share({
    title: `${title} — StarryWalls`,
    text: caption,
  });
  return { shared: true, mode: "text" };
}
