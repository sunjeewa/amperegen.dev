# amperegen.dev

Static website and one-liner installer scripts (`install.sh`, `install.ps1`) for **[amperegen](https://github.com/sunjeewa/amperegen)** — deployed via GitHub Pages.

## Local Preview

```bash
python3 -m http.server 8080
# Open http://127.0.0.1:8080
```

## GitHub Pages DNS Setup (`amperegen.dev`)

Configure these DNS records at your registrar for the apex domain `amperegen.dev`:

| Type | Host | Value |
|---|---|---|
| `A` | `@` | `185.199.108.153` |
| `A` | `@` | `185.199.109.153` |
| `A` | `@` | `185.199.110.153` |
| `A` | `@` | `185.199.111.153` |
| `CNAME` | `www` | `sunjeewa.github.io` |

Then in GitHub **Settings → Pages**:
- Source: **Deploy from a branch** → `main` / `/ (root)`
- Custom domain: `amperegen.dev`
- Enable **Enforce HTTPS** once DNS propagates.
