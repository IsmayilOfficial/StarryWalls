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

export function getLocalCalendarDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildDailyWindowsTaskScript(
  appOrigin: string,
  stylePreset: string,
  width: number,
  height: number,
  blendInspiration = true
): string {
  const safeStyle = stylePreset.replace(/"/g, '`"');
  return `# StarryWalls — Daily Auto-Wallpaper Companion Script
# Schedule this script daily with Windows Task Scheduler to refresh your desktop wallpaper automatically.

$ErrorActionPreference = "Stop"
$apiUrl = "${appOrigin}/api/generate-wallpaper"
$destDir = Join-Path $env:USERPROFILE "Pictures\\StarryWalls\\Daily"
New-Item -ItemType Directory -Force -Path $destDir | Out-Null

$body = @{
  prompt = "Poetic seasonal night sky over quiet horizons"
  stylePreset = "${safeStyle}"
  deviceCategory = "windows"
  targetWidth = ${width}
  targetHeight = ${height}
  autoEnhance = $true
  blendInspiration = $${blendInspiration ? "true" : "false"}
} | ConvertTo-Json -Depth 3

$response = Invoke-RestMethod -Uri $apiUrl -Method Post -ContentType "application/json" -Body $body
if (-not $response -or -not $response.imageDataUrl) {
  throw "StarryWalls did not return an image. Ensure the StarryWalls server is running at $apiUrl."
}

$parts = $response.imageDataUrl -split ",", 2
if ($parts.Length -lt 2) {
  throw "Unexpected image data format from StarryWalls."
}
$bytes = [Convert]::FromBase64String($parts[1])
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
Write-Host "Applied today's StarryWalls wallpaper: $todayFile" -ForegroundColor Cyan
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

const DISCORD_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com",
]);

const DISCORD_WEBHOOK_PATH_REGEX =
  /^\/api\/(?:v\d+\/)?webhooks\/\d{17,22}\/[A-Za-z0-9_-]{20,120}\/?$/;

export function isValidDiscordWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      DISCORD_HOSTS.has(parsed.hostname.toLowerCase()) &&
      DISCORD_WEBHOOK_PATH_REGEX.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export function buildDiscordMarkdownTemplate(params: {
  title: string;
  stylePreset: string;
  width: number;
  height: number;
  prompt: string;
  caption?: string;
  palette?: string[];
  cloudUrl?: string;
}): string {
  const lines: string[] = [
    `**${params.title}** — *StarryWalls Atelier*`,
  ];

  if (params.caption?.trim()) {
    lines.push(`> ${params.caption.trim()}`);
  }

  lines.push("");
  lines.push(`• **Style:** ${params.stylePreset}`);
  lines.push(`• **Resolution:** ${params.width} × ${params.height} px`);

  if (params.palette && params.palette.length > 0) {
    lines.push(
      `• **Palette:** ${params.palette
        .slice(0, 5)
        .map((hex) => `\`${hex}\``)
        .join(" · ")}`
    );
  }

  if (params.prompt.trim()) {
    lines.push(`• **Prompt:** \`${params.prompt.trim().slice(0, 260)}\``);
  }

  if (params.cloudUrl) {
    lines.push(`• **Public Link:** ${params.cloudUrl}`);
  }

  return lines.join("\n");
}

export function buildPinterestPinDescription(params: {
  title: string;
  stylePreset: string;
  width: number;
  height: number;
  caption?: string;
  tags?: string[];
  palette?: string[];
}): string {
  const parts: string[] = [];
  parts.push(`${params.title} — ${params.stylePreset} Wallpaper (${params.width}×${params.height})`);

  const cleanCaption = params.caption?.trim();
  if (cleanCaption) {
    parts.push(cleanCaption);
  }

  if (params.palette && params.palette.length > 0) {
    parts.push(`Palette: ${params.palette.slice(0, 5).join(" ")}`);
  }

  const tagTokens = (params.tags ?? [])
    .slice(0, 6)
    .map((t) => `#${t.replace(/[^a-zA-Z0-9_-]/g, "")}`)
    .filter((t) => t.length > 1);
  if (tagTokens.length > 0) {
    parts.push(tagTokens.join(" "));
  } else if (!cleanCaption?.includes("#StarryWalls")) {
    parts.push("#StarryWalls #WallpaperArt");
  }

  return parts.join(" | ").slice(0, 500);
}

export function buildPinterestPinUrl(params: {
  pageUrl: string;
  mediaUrl?: string;
  description: string;
}): string {
  const pinUrl = new URL("https://www.pinterest.com/pin/create/button/");
  pinUrl.searchParams.set("url", params.pageUrl);
  if (params.mediaUrl) {
    pinUrl.searchParams.set("media", params.mediaUrl);
  }
  pinUrl.searchParams.set("description", params.description.slice(0, 500));
  return pinUrl.toString();
}

export interface DailyConsistencyPoint {
  dateKey: string;
  dayLabel: string;
  fullDateLabel: string;
  count: number;
  isToday: boolean;
}

export function buildLast7DaysConsistencyData(params: {
  dailyRunHistory?: Record<string, number>;
  lastRunDate?: string | null;
  galleryItems?: Array<{ createdAt: string; isDailyAuto?: boolean }>;
  referenceDate?: Date;
}): DailyConsistencyPoint[] {
  const ref = params.referenceDate ?? new Date();
  const galleryCounts = new Map<string, number>();

  for (const item of params.galleryItems ?? []) {
    if (!item.isDailyAuto) continue;
    const createdDate = new Date(item.createdAt);
    if (Number.isNaN(createdDate.getTime())) continue;
    const key = getLocalCalendarDateKey(createdDate);
    galleryCounts.set(key, (galleryCounts.get(key) ?? 0) + 1);
  }

  const points: DailyConsistencyPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - offset);
    const dateKey = getLocalCalendarDateKey(d);
    const historyCount = params.dailyRunHistory?.[dateKey] ?? 0;
    const galleryCount = galleryCounts.get(dateKey) ?? 0;
    const legacyFallback =
      params.lastRunDate === dateKey && historyCount === 0 && galleryCount === 0 ? 1 : 0;
    const count = Math.max(historyCount, galleryCount, legacyFallback);

    points.push({
      dateKey,
      dayLabel: d.toLocaleDateString(undefined, { weekday: "short" }),
      fullDateLabel: d.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      count,
      isToday: offset === 0,
    });
  }
  return points;
}
