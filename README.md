# StarryWalls — AI Wallpaper Atelier

> *A single-page AI wallpaper studio painted in the nocturnal cobalt, ultramarine, and luminous star-gold palette of Vincent van Gogh—built for Windows desktops and Android phones.*

StarryWalls pairs a server-side Google Gemini pipeline (`@google/genai`) with a real-time client-side HTML5 Canvas finishing engine. Describe a sky or scene (or let the studio surprise you with live weather and daily cultural motifs), refine it into an art-directed prompt, smart-crop and upscale it to exact device pixel dimensions, polish icon readability with blur and ambient dimming, and apply it directly on Windows or Android.

---

## Walkthrough Video

![StarryWalls Live Walkthrough](docs/media/starrywalls-walkthrough.gif)

- **Full HD MP4 Walkthrough**: [Watch `docs/media/starrywalls-walkthrough.mp4`](docs/media/starrywalls-walkthrough.mp4)

<video src="docs/media/starrywalls-walkthrough.mp4" controls width="100%" poster="docs/media/01-studio-dark-desktop.png">
  Your browser does not support embedded video. Download or view the walkthrough at <code>docs/media/starrywalls-walkthrough.mp4</code>.
</video>

---

## Visual Tour & Feature Explanations

### 1. Studio Workspace (Dark Cobalt Theme)
![StarryWalls Studio — Dark Mode Desktop Preview](docs/media/01-studio-dark-desktop.png)

The Studio places your wallpaper preview at center stage (`lg:col-span-8`) alongside a calm atelier control column (`lg:col-span-4`):
- **Describe Your Vision + Surprise Me**: Enter a short idea or click **Surprise me** to generate a poetic single-sentence scene tailored to the active style preset.
- **Auto-Enhance & Refine Text**: Before generating, `gemini-4-hydrogen` expands short ideas into detailed art-director prompts specifying composition, lighting, color palette, lens/brushwork texture, and `"no text, no watermark"`. Click **Refine text** to inspect or edit the expanded prompt prior to generation.
- **8 Painterly & Visual Styles**: *Van Gogh Swirls*, *Impressionist*, *Cyberpunk*, *Minimal Gradient*, *Anime Landscape*, *Dark OLED*, *Abstract 3D*, and *Photoreal Nature*.
- **One-Click Device Targets**:
  - **Windows**: `1920×1080` (FHD 16:9), `2560×1440` (QHD 16:9), `3840×2160` (4K UHD 16:9), `3440×1440` (Ultrawide 21:9)
  - **Android**: `1080×2400` (20:9), `1440×3120` (QHD+ 19.5:9), `1080×1920` (16:9)
  - **Custom**: Any width and height from `256×256` up to `7680×4320`
- **Live Canvas Post-Processing & Export**: Adjust **Icon Readability Blur** (`0–24px`), **Ambient Dimming** (`0–70%`), **Crop Pan X/Y**, and **Soft Vignette** in real time, then export exact pixel dimensions as **PNG**, **JPG**, or **WebP**.

---

### 2. Android Portrait Safe-Zone Framing
![StarryWalls Studio — Android Safe-Zone Guide](docs/media/02-studio-android-safezone.png)

Mobile wallpapers often lose their focal point behind the lockscreen clock or bottom navigation dock. When any **Android** (or portrait custom) target is selected:
- The AI prompt automatically prioritizes middle-third framing with calm negative space at the top and bottom.
- The Studio renders a toggleable **Safe-Zone Guide** showing the **Top 22% Clock Zone**, **Middle 55% Subject Safe Zone**, and **Bottom 16% App Dock / Navigation Bar**, letting you verify and adjust **Crop Pan X/Y** before exporting.

---

### 3. Light Gallery Theme (WCAG AA Contrast)
![StarryWalls Studio — Light Theme](docs/media/03-studio-light-theme.png)

Switch effortlessly between the **Night** ultramarine canvas and the **Light** Provençal gallery paper theme via the top-right toggle. Preferences persist in `localStorage`, and Tailwind v4 `@custom-variant dark` rules ensure crisp contrast across every surface, slider, and button.

---

### 4. Atelier Gallery (History, Favorites & Remixing)
![StarryWalls Atelier Gallery](docs/media/04-atelier-gallery.png)

Every generated wallpaper—alongside four curated starter artworks—is stored locally in **IndexedDB** (`starrywalls_atelier_db`) so large high-resolution assets persist cleanly across reloads without hitting `localStorage` quotas:
- Filter by **All**, **Favorites**, **Desktop**, or **Mobile**.
- Lazy-loaded thumbnails with `Open in Studio`, **Favorite**, **Variation** (image-to-image remixing using the selected piece as visual reference), **Regenerate**, and instant **PNG** download.

---

### 5. Set as Wallpaper (Windows PowerShell & Android Share)
![StarryWalls Set as Wallpaper Guide](docs/media/05-set-wallpaper-guide.png)

- **Windows 11 / 10**: Download your exact-resolution PNG together with a custom-generated **`StarryWalls-SetWallpaper.ps1`** script. Right-clicking and choosing **Run with PowerShell** copies the image into `%USERPROFILE%\Pictures\StarryWalls` and invokes `SystemParametersInfo` (`SPI_SETDESKWALLPAPER`) to apply it immediately.
- **Android**: On supported mobile browsers, **Share to Wallpaper Picker** uses the Web Share API (`navigator.share` with a `File` payload) to hand the full-resolution PNG directly to Google Photos or Android's **Wallpaper & style** picker, with a direct PNG download fallback.

---

### 6. Daily Auto-Wallpaper & Live Internet Inspiration
![StarryWalls Daily Auto-Wallpaper](docs/media/06-daily-auto-wallpaper.png)

- **Internet-Powered Inspiration (`/api/inspiration`)**: Automatically fetches live weather from **Arles, Provence** (Vincent van Gogh's studio town) via Open-Meteo, blends the astronomical season, and pairs it with the daily featured motif from the Wikipedia REST feed (cached for 30 minutes with graceful seasonal fallback).
- **Daily Auto-Refresh**: Enable automatic daily generation on app visit for your preferred style and resolution, click **Paint Today's Wallpaper** anytime, or download **`StarryWalls-Daily.ps1`** to schedule hands-free daily Windows desktop refreshes with Windows Task Scheduler.

---

## Architecture Overview

```text
starrywalls/
├── server.ts                       # Express + Vite server, rate limiting, security headers & routes
├── server/
│   ├── geminiClient.ts             # Shared server-side @google/genai client (API key never sent to browser)
│   ├── inspiration.ts              # Open-Meteo weather (Arles) + Wikipedia daily featured feed + 30m cache
│   ├── safety.ts                   # Prompt length/type validation & harmful/copyrighted-character filtering
│   └── wallpaperService.ts         # Exponential-backoff retries, gemini-4-hydrogen enhancement, image generation
├── src/
│   ├── App.tsx                     # Root workspace state, theme sync, and Daily Auto trigger
│   ├── index.css                   # Tailwind v4 setup, @custom-variant dark, typography & brushstroke textures
│   ├── components/
│   │   ├── Header.tsx              # 3-zone top navigation bar + theme switcher
│   │   ├── PreviewStage.tsx        # Real-time HTML5 Canvas preview, safe-zone overlay, and PNG/JPG/WebP export
│   │   ├── ControlPanel.tsx        # Prompt box, Surprise me, 8 style presets, device targets & sliders
│   │   ├── GalleryView.tsx         # Lazy-loaded IndexedDB gallery with filters, variations & favorites
│   │   ├── SetWallpaperView.tsx    # Windows PowerShell script builder & Android Share picker flow
│   │   ├── DailyAutoView.tsx       # Live sky inspiration inspector & daily scheduler configuration
│   │   └── LightboxModal.tsx       # Fullscreen ESC-dismissible wallpaper inspection modal
│   ├── constants/presets.ts        # Style metadata, Windows/Android resolution presets & curated starters
│   ├── services/
│   │   ├── api.ts                  # Typed fetch client for /api/* endpoints
│   │   ├── imageProcessor.ts       # Smart cover-crop, bicubic upscaling, Gaussian blur, dim scrim & Blob export
│   │   └── storage.ts              # IndexedDB persistence for wallpapers & localStorage for preferences
│   ├── types/wallpaper.ts          # Shared TypeScript interfaces
│   └── utils/wallpaperHelpers.ts   # PowerShell (.ps1) script generators & Android Web Share helpers
├── docs/media/                     # Live screenshots & walkthrough video/GIF
├── .env.example                    # Environment variable template
└── package.json                    # Scripts and dependencies
```

---

## API Reference

| Method | Endpoint | Purpose | Model / Source |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check | Express |
| `GET` | `/api/inspiration` | Live Arles weather, season & daily featured topic (`?refresh=1` bypasses 30m cache) | Open-Meteo + Wikipedia REST |
| `POST` | `/api/surprise` | Generates a poetic 1-sentence wallpaper idea for the active style | `gemini-4-hydrogen` |
| `POST` | `/api/enhance-prompt` | Validates prompt & expands it into an art-directed prompt + poetic title | `gemini-4-hydrogen` |
| `POST` | `/api/generate-wallpaper` | Validates input, optionally auto-enhances, and generates or varies a wallpaper image | `gemini-3.1-flash-lite-image` (or `gemini-nano-banana-2.1` in 4K mode) |

---

## Setup & Run Instructions

### Prerequisites
- **Node.js** `>= 20` (tested on Node `22.x`)
- A **Gemini API Key** configured in `.env` (image generation models require a billing-enabled key; prompt refinement, surprise ideas, live inspiration, and Canvas post-processing work out of the box)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Gemini API key:
```bash
cp .env.example .env
```
```env
# Required for Gemini AI API calls (kept strictly server-side)
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

# Public URL of the running app
APP_URL="http://localhost:3000"
```

### 3. Run in Development
Starts the Express API server with Vite middleware on port `3000`:
```bash
npm run dev
```
Visit **http://localhost:3000** in your browser.

### 4. Type-Check, Build, and Run in Production
```bash
npm run lint
npm run build
npm start
```

---

## Roadmap for Version 2

1. **Cloud Gallery & Palette Sync**: Optional user accounts with cloud storage so favorites, generation history, and post-processing presets sync seamlessly across Windows PCs and Android devices.
2. **Native Android Companion App**: A lightweight Android app powered by `WorkManager` that fetches `/api/generate-wallpaper` each morning and updates lockscreen and homescreen wallpapers automatically.
3. **Multi-Monitor Span & Asymmetric Cropping**: Split panoramic artworks cleanly across dual or triple monitor arrays with bezel compensation and mixed-orientation support.
4. **Animated Looping Night Skies**: Export subtle looping WebM/MP4 canvases where Van Gogh stars shimmer and clouds drift slowly for desktop live-wallpaper engines.
5. **Material You & Windows Accent Extraction**: Extract dominant cobalt, ultramarine, and ochre-gold color tokens from every generated wallpaper to export matching Windows Accent and Android Material You palettes.
