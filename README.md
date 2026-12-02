# StarryWalls — AI Wallpaper Atelier

StarryWalls is a single-page web application with an Express backend that generates high-resolution, device-tailored AI wallpapers for Windows PCs and Android phones in the spirit of Vincent van Gogh's night skies.

## Features

- **Prompt Studio & Surprise Me**: Write a scene idea or let Gemini (`gemini-4-hydrogen`) dream up poetic concepts tailored to your selected style.
- **Auto-Enhance**: Automatically expands brief ideas into detailed art-director prompts (composition, brushwork/lens, lighting, color palette, safe-zone framing, `"no text, no watermark"`).
- **Internet-Powered Inspiration**: Blends live weather from Arles, Provence (Open-Meteo), seasonal sky context, and daily featured Wikipedia topics into prompts.
- **8 Painterly & Visual Styles**: Van Gogh Swirls, Impressionist, Cyberpunk, Minimal Gradient, Anime Landscape, Dark OLED, Abstract 3D, Photoreal Nature.
- **Exact Device Targets**:
  - **Windows**: `1920×1080`, `2560×1440`, `3840×2160`, `3440×1440` (Ultrawide)
  - **Android**: `1080×2400`, `1440×3120`, `1080×1920` with live lockscreen clock and bottom navigation safe-zone guides
  - **Custom**: Any resolution from `256×256` up to `7680×4320`
- **Client-Side Canvas Post-Processing**: Smart focal-point cropping, high-quality upscaling to exact target pixels, icon readability blur, ambient dimming, soft vignette, and export as **PNG**, **JPG**, or **WebP**.
- **Atelier Gallery & Persistence**: IndexedDB-backed history, favorites filtering, one-click variations, and prompt regeneration.
- **Set as Wallpaper & Daily Auto**: Windows PowerShell setter script (`.ps1`), Android native Web Share sheet integration, and Daily Auto-Wallpaper scheduling.

## Project Structure

```text
├── server.ts                  # Express + Vite server, rate limiting, and API routes
├── server/
│   ├── geminiClient.ts        # Server-side @google/genai initialization
│   ├── inspiration.ts         # Live Open-Meteo weather + Wikipedia daily topic fetcher
│   ├── safety.ts              # Input validation and safe prompt filtering
│   └── wallpaperService.ts    # Prompt enhancement, retries, and Gemini image generation
├── src/
│   ├── App.tsx                # Root application, themes, and navigation state
│   ├── components/            # Modular UI (Header, PreviewStage, ControlPanel, GalleryView, SetWallpaperView, DailyAutoView, LightboxModal)
│   ├── constants/presets.ts   # Style presets, device targets, and starter artworks
│   ├── services/
│   │   ├── api.ts             # Frontend API client
│   │   ├── imageProcessor.ts  # HTML5 Canvas smart crop, blur/dim, and PNG/JPG/WebP export
│   │   └── storage.ts         # IndexedDB gallery & localStorage settings persistence
│   ├── types/wallpaper.ts     # Shared TypeScript interfaces
│   └── utils/wallpaperHelpers.ts # Windows PowerShell & Android Share helpers
└── .env.example               # Environment variable template
```

## Setup & Run Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```

3. **Run in development**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Build and run in production**:
   ```bash
   npm run build
   npm start
   ```

## Ideas for Version 2

1. **Cloud Gallery Sync & Collections**: User accounts with cloud storage so favorites and custom palettes sync across Windows desktop and Android phone automatically.
2. **Android Companion Widget / Live Wallpaper App**: A lightweight Android app wrapping the `/api/generate-wallpaper` endpoint with WorkManager to update lockscreen and homescreen wallpapers silently every dawn.
3. **Multi-Monitor Span & Dual-Screen Splicing**: Automatically split a single panoramic artwork across asymmetric dual or triple monitor setups (e.g., 4K center + vertical side monitor).
4. **Live Animated Shaders & Video Wallpapers**: Export subtle looping WebM/MP4 or Wallpaper Engine scenes where Van Gogh stars shimmer and clouds drift slowly.
5. **Palette Extractor & Material You Sync**: Extract dominant cobalt/gold color tokens from each generated wallpaper to export Windows Accent Color and Android Material You theme palettes alongside the image.
