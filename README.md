# Studio IVR

**Studio IVR** is a client-side web application born out of a very practical need: simplifying and speeding up the preparation, conversion, and optimization of audio files for telephone systems and IVR platforms directly in the browser, without installing desktop software or uploading files to external servers.

> **Want to give it a quick try?** Open the **[Studio IVR live instance](https://studio-ivr.heysimoon.dev)** (everything runs locally in your browser, so no audio files ever leave your device).

## Why and how it was built

This project was created to test the real-world capabilities of **Google AI Studio's Build Mode**, without ever delegating the application's architecture to AI. Every single step was guided methodically, defining requirements, user flows, technical constraints, and UX details, to see how far a structured, human-led approach can take AI-assisted development to build a reliable, fast, and clean tool.

## Language and feature requests

The application was originally designed and built in **Italian** and will remain so by default. However, the **Issues** tab is intentionally left open: if you actually use the tool and need English localization or specific features or improvements without modifying the code yourself, feel free to open an issue. Whenever I have spare time, I will do my best to review requests and bundle them into a future release.

## Running locally and self-hosting

Even though all audio processing happens **100% client-side**, **Studio IVR** is an `npm`-based application and requires a standard build and deploy step to serve the static bundle (`dist/index.html` and compiled assets).

### Local development

```bash
git clone https://github.com/HeySiMoon/studio-ivr.git
cd studio-ivr
npm install
npm run dev
```

### Production build and static hosting

To host your own instance (on Cloudflare Pages, Vercel, Netlify, Nginx, etc.):

```bash
npm install
npm run build
```

Deploy the generated `dist/` folder to any static hosting provider.

## Repository management and development

Since this is a **purely demonstrative portfolio project**, it does not follow a traditional open-source collaborative workflow:

- **No pull requests:** External PRs are not accepted on this repository, though the **Issues** tab remains open for feedback and feature requests.
- **Version-based commits:** Instead of granular micro-commits, the repository history consists of consolidated commits for each version, bundling together all the updates and refinements introduced in that release.

## License

This project is distributed under the **GNU AGPLv3** license (full text available in the [`LICENSE`](./LICENSE) file).

This license was chosen specifically because of how this repository is maintained: since direct modifications and Pull Requests are not accepted here, anyone who needs immediate customizations for their own workflow is free to **fork** the repository and develop it independently under the terms of the license.
