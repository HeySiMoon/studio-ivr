# Studio IVR

**Studio IVR** is a client-side web application for preparing, converting, and optimizing audio files for telephone systems and IVR platforms directly in the browser. All audio processing runs locally without uploading files to external servers.

> **Try it:** Open the **[Studio IVR live instance](https://studio-ivr.heysimoon.dev)** (everything runs locally in your browser).

## Why and how it was built

This project was created to test the real-world capabilities of **Google AI Studio's Build Mode**, without ever delegating the application's architecture to AI. Every single step was guided methodically, defining requirements, user flows, technical constraints, and UX details, to see how far a structured, human-led approach can take AI-assisted development to build a reliable, fast, and clean tool.

The project has since transitioned from Build Mode to standard AI-assisted development.

## Language and feature requests

The application was originally designed and built in **Italian** and will remain so by default. However, the **Issues** tab is intentionally left open: if you actually use the tool and need English localization or specific features or improvements without modifying the code yourself, feel free to open an issue. Whenever I have spare time, I will do my best to review requests and bundle them into a future release.

## Features

- **Single studio mode**: Create one IVR message with company name, voice, background music, and export settings
- **Batch CSV mode**: Process multiple messages from a CSV file with columns for company, song, and optional text
- **Voice sources**: Gemini TTS with six voices (Kore, Orus, Aoede, Charon, Fenrir, Leda), local audio files, or simulated silence
- **Music sources**: iTunes search with preview playback, or local audio files
- **Audio processing**: FFmpeg WASM runs in the browser for mixing, ducking, fade-in/out, and codec conversion
- **Export formats**: WAV with pcm_s16le (Asterisk, FreePBX, 3CX) or pcm_alaw (G.711 A-law) codecs
- **Mixing controls**: Intro duration, fade-in, music volume, voice ducking, fade-out, simulated voice duration, file suffix
- **TTS caching**: Reuses previously generated Gemini voices for identical text, voice, and style combinations
- **Batch ZIP download**: Export all completed messages as a single archive

## Running locally and self-hosting

Studio IVR is an `npm`-based application that requires a build step to serve the static bundle.

### Local development

```bash
git clone https://github.com/HeySiMoon/studio-ivr.git
cd studio-ivr
npm install
npm run dev
```

### Production build and static hosting

```bash
npm install
npm run build
```

Deploy the generated `dist/` folder to any static hosting provider (Cloudflare Pages, Vercel, Netlify, Nginx, etc.).

## Repository management

This is a demonstrative portfolio project and does not follow a traditional open-source collaborative workflow:

- **No pull requests**: External PRs are not accepted, though the Issues tab remains open for feedback and feature requests
- **Version-based commits**: History primarily consists of consolidated commits per version, though granular micro-commits may occur

## License

This project is distributed under the **GNU AGPLv3** license (full text available in the [`LICENSE`](./LICENSE) file). The license permits forking and independent development for custom workflows.
