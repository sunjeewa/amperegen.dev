(() => {
  'use strict';

  /* ---------- 1. Two-state Color Scheme Toggle (System vs Override) ---------- */
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const themeBtn = document.getElementById('theme-toggle');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function readStoredScheme() {
    try {
      const val = localStorage.getItem('color-scheme');
      return val === 'dark' || val === 'light' ? val : null;
    } catch (_) {
      return null;
    }
  }

  function applyScheme(value) {
    if (metaScheme) {
      metaScheme.content = value ?? 'light dark';
    }
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const systemScheme = darkQuery.matches ? 'dark' : 'light';
      const currentRendered = readStoredScheme() ?? systemScheme;
      const target = currentRendered === 'dark' ? 'light' : 'dark';

      if (target === systemScheme) {
        try { localStorage.removeItem('color-scheme'); } catch (_) {}
        applyScheme(null);
      } else {
        try { localStorage.setItem('color-scheme', target); } catch (_) {}
        applyScheme(target);
      }
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === 'color-scheme') {
      applyScheme(readStoredScheme());
    }
  });

  /* ---------- 2. Responsive Header Popover <-> Inline Nav ---------- */
  const header = document.getElementById('site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  let lastCollapsedWidth = 0;

  function isPopoverOpen(el) {
    try {
      return el.matches(':popover-open');
    } catch (_) {
      return false;
    }
  }

  function syncNavLayout(forceMeasure) {
    if (!header || !inner || !menu) return;
    const wasWide = header.classList.contains('is-wide');
    const width = header.clientWidth;

    if (!forceMeasure && !wasWide && width <= lastCollapsedWidth) {
      return;
    }

    const wasOpen = !wasWide && isPopoverOpen(menu);
    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');

    const fits = inner.scrollWidth <= inner.clientWidth + 1;

    if (fits) {
      lastCollapsedWidth = 0;
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      lastCollapsedWidth = width;
      if (wasOpen && typeof menu.showPopover === 'function') {
        try { menu.showPopover(); } catch (_) {}
      }
    }

    requestAnimationFrame(() => header.classList.remove('is-measuring'));
  }

  if (header && inner && menu) {
    // Close mobile popover when jumping to an in-page section
    menu.addEventListener('click', (event) => {
      if (event.target.closest('a') && menu.hasAttribute('popover') && isPopoverOpen(menu)) {
        try { menu.hidePopover(); } catch (_) {}
      }
    });

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => syncNavLayout(false));
      ro.observe(header);
      ro.observe(menu);
    }
    syncNavLayout(true);
  }

  /* ---------- 3. Hero One-Liner Install Switcher ---------- */
  const installCommands = {
    windows: 'irm https://amperegen.dev/install.ps1 | iex',
    linux: 'curl -fsSL https://amperegen.dev/install.sh | sh',
  };

  const heroInstallCode = document.getElementById('hero-install-cmd');
  for (const radio of document.querySelectorAll('input[name="install-os"]')) {
    radio.addEventListener('change', () => {
      if (radio.checked && heroInstallCode) {
        heroInstallCode.textContent = installCommands[radio.value];
      }
    });
  }

  /* ---------- 4. GPU / VRAM Recipe Picker ---------- */
  const recipes = {
    '3060': {
      title: 'Qwen4-35B-A3B-FITQ2-1.75bpw + DFlash2',
      note: 'Fits a 35B MoE model into 8.4 GB GPU weights with 69K–79K KV context and 93.3% HumanEval pass@1. Requires >=32 GB system RAM for pinned CPU PLE offload.',
      vram: '8.4 GB',
      kv: '69K–79K tok',
      speed: '153 avg / 244 peak tok/s',
      links: [
        { label: 'Morrowmake/Qwen4-35B-A3B-FITQ2-1.75bpw', href: 'https://huggingface.co/Morrowmake/Qwen4-35B-A3B-FITQ2-1.75bpw' },
        { label: 'RadixArk/Qwen4-35B-A3B-Dflash2', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-Dflash2' },
      ],
      windows:
        'amperegen.exe `\n' +
        '  --model-path C:\\models\\Qwen4-35B-A3B-FITQ2-1.75bpw `\n' +
        '  --draft-path C:\\models\\Qwen4-35B-A3B-Dflash2 `\n' +
        '  --ple-offload cpu --ple-fp8 on --embed-offload cpu `\n' +
        '  --no-vision --kv-pool-gb 0.7 --max-running-requests 1 `\n' +
        '  --prefix-cache-slots 0 --chunked-prefill-size 1024 `\n' +
        '  --context-length 65536 --host 0.0.0.0 --port 8000',
      linux:
        'amperegen \\\n' +
        '  --model-path /path/to/Qwen4-35B-A3B-FITQ2-1.75bpw \\\n' +
        '  --draft-path /path/to/Qwen4-35B-A3B-Dflash2 \\\n' +
        '  --ple-offload cpu --ple-fp8 on --embed-offload cpu \\\n' +
        '  --no-vision --kv-pool-gb 0.8 --max-running-requests 2 \\\n' +
        '  --prefix-cache-slots 4 --chunked-prefill-size 1024 \\\n' +
        '  --context-length 131072 --host 0.0.0.0 --port 8000',
    },
    '4090': {
      title: 'Qwen4-35B-A3B-NVFP4 + DFlash2 (Auto 24 GB Profile)',
      note: 'Zero manual memory flags needed: automatically enables CPU PLE offload, FP8 dense weights (21.0 GB VRAM), and auto-sizes 135K KV tokens (add --dense-fp8 full for 185K).',
      vram: '21.0 GB',
      kv: '135K–185K tok',
      speed: '470 avg / 757 peak tok/s',
      links: [
        { label: 'RadixArk/Qwen4-35B-A3B-NVFP4', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-NVFP4' },
        { label: 'RadixArk/Qwen4-35B-A3B-Dflash2', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-Dflash2' },
      ],
      windows:
        'amperegen.exe `\n' +
        '  --model-path C:\\models\\Qwen4-35B-A3B-NVFP4 `\n' +
        '  --draft-path C:\\models\\Qwen4-35B-A3B-Dflash2 `\n' +
        '  --context-length 131072 --host 0.0.0.0 --port 8000',
      linux:
        'amperegen \\\n' +
        '  --model-path /path/to/Qwen4-35B-A3B-NVFP4 \\\n' +
        '  --draft-path /path/to/Qwen4-35B-A3B-Dflash2 \\\n' +
        '  --context-length 131072 --host 0.0.0.0 --port 8000',
    },
    '5090': {
      title: 'Muse-Glimmer-1.5-30B-NVFP4 + 50L Vision + DFlash2 b=16',
      note: '18.4 GiB total weights fit 100% in VRAM with zero CPU offload. Automatically engages native Blackwell sm_120a FP4 Tensor Cores for +31–82% faster prefill and 1,049 tok/s peak decode.',
      vram: '18.4 GiB',
      kv: '428K tok',
      speed: '414 avg / 1,049 peak tok/s',
      links: [
        { label: 'Qwen4-35B-A3B-NVFP4 (577 avg / 21.6K PP)', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-NVFP4' },
      ],
      windows:
        'amperegen.exe `\n' +
        '  --model-path C:\\models\\Muse-Glimmer-1.5-30B-NVFP4 `\n' +
        '  --draft-path C:\\models\\Muse-Glimmer-1.5-30B-NVFP4-assistant `\n' +
        '  --vision on --context-length 200000 --kv-pool-gb 6 `\n' +
        '  --prefix-cache-slots 8 --host 0.0.0.0 --port 8000',
      linux:
        'amperegen \\\n' +
        '  --model-path /path/to/Muse-Glimmer-1.5-30B-NVFP4 \\\n' +
        '  --draft-path /path/to/Muse-Glimmer-1.5-30B-NVFP4-assistant \\\n' +
        '  --vision on --context-length 200000 --kv-pool-gb 6 \\\n' +
        '  --prefix-cache-slots 8 --host 0.0.0.0 --port 8000',
    },
    '170hx': {
      title: 'Qwen4-35B-A3B-NVFP4 + DFlash2 (100% Full VRAM)',
      note: 'Keeps the full 20.5 GB FP8 PLE table in HBM2e (--ple-offload gpu auto-enabled on >=56 GB GPUs) with 1.58M FP8 KV pool and 63 ms 8K warm prefix TTFT.',
      vram: '42.5 GiB',
      kv: '1.58M tok',
      speed: '410 avg / 662 peak tok/s',
      links: [
        { label: 'RadixArk/Qwen4-35B-A3B-NVFP4', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-NVFP4' },
        { label: 'RadixArk/Qwen4-35B-A3B-Dflash2', href: 'https://huggingface.co/RadixArk/Qwen4-35B-A3B-Dflash2' },
      ],
      windows:
        'amperegen.exe `\n' +
        '  --model-path C:\\models\\Qwen4-35B-A3B-NVFP4 `\n' +
        '  --draft-path C:\\models\\Qwen4-35B-A3B-Dflash2 `\n' +
        '  --ple-offload gpu --kv-pool-gb 16 --prefix-cache-slots 16 `\n' +
        '  --chunked-prefill-size 8192 --context-length 524288 `\n' +
        '  --host 0.0.0.0 --port 8000',
      linux:
        'amperegen \\\n' +
        '  --model-path /path/to/Qwen4-35B-A3B-NVFP4 \\\n' +
        '  --draft-path /path/to/Qwen4-35B-A3B-Dflash2 \\\n' +
        '  --ple-offload gpu --kv-pool-gb 16 --prefix-cache-slots 16 \\\n' +
        '  --chunked-prefill-size 8192 --context-length 524288 \\\n' +
        '  --host 0.0.0.0 --port 8000',
    },
  };

  const elTitle = document.getElementById('recipe-title');
  const elNote = document.getElementById('recipe-note');
  const elVram = document.getElementById('recipe-vram');
  const elKv = document.getElementById('recipe-kv');
  const elSpeed = document.getElementById('recipe-speed');
  const elCmd = document.getElementById('recipe-cmd');
  const elLinks = document.getElementById('recipe-links');

  function renderRecipe() {
    const gpu = document.querySelector('input[name="gpu-profile"]:checked')?.value ?? '3060';
    const os = document.querySelector('input[name="recipe-os"]:checked')?.value ?? 'windows';
    const r = recipes[gpu];
    if (!r) return;

    if (elTitle) elTitle.textContent = r.title;
    if (elNote) elNote.textContent = r.note;
    if (elVram) elVram.textContent = r.vram;
    if (elKv) elKv.textContent = r.kv;
    if (elSpeed) elSpeed.textContent = r.speed;
    if (elCmd) elCmd.textContent = r[os];

    if (elLinks) {
      elLinks.textContent = 'Weights: ';
      r.links.forEach((item, idx) => {
        if (idx > 0) elLinks.append(document.createTextNode(' + '));
        const a = document.createElement('a');
        a.href = item.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = item.label;
        elLinks.append(a);
      });
    }
  }

  for (const input of document.querySelectorAll('input[name="gpu-profile"], input[name="recipe-os"]')) {
    input.addEventListener('change', renderRecipe);
  }

  /* ---------- 5. Copy-to-Clipboard with Live Region Feedback ---------- */
  const announcer = document.getElementById('live-announcer');

  function announce(message) {
    if (!announcer) return;
    announcer.textContent = '';
    requestAnimationFrame(() => {
      announcer.textContent = message;
    });
  }

  for (const btn of document.querySelectorAll('.copy-btn')) {
    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.copyTarget;
      const target = targetId ? document.getElementById(targetId) : null;
      const text = target?.textContent?.trim();
      if (!text) return;

      const label = btn.querySelector('.copy-label');
      try {
        await navigator.clipboard.writeText(text);
        btn.classList.add('copied');
        if (label) label.textContent = 'Copied';
        announce('Command copied to clipboard.');
        setTimeout(() => {
          btn.classList.remove('copied');
          if (label) label.textContent = 'Copy';
        }, 1800);
      } catch (_) {
        announce('Clipboard unavailable. Select and copy the command manually.');
      }
    });
  }

  /* ---------- 6. HUD Video 2x Speed + prefers-reduced-motion ---------- */
  const hudVideo = document.getElementById('hud-video');
  if (hudVideo) {
    hudVideo.defaultPlaybackRate = 2.0;
    hudVideo.playbackRate = 2.0;
    hudVideo.addEventListener('loadedmetadata', () => {
      hudVideo.playbackRate = 2.0;
    });
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function syncVideoMotion(isReduced) {
    if (!isReduced) return;
    for (const v of document.querySelectorAll('video[autoplay]')) {
      v.removeAttribute('autoplay');
      v.pause();
    }
  }
  syncVideoMotion(reducedMotion.matches);
  reducedMotion.addEventListener('change', (e) => syncVideoMotion(e.matches));
})();
