# github-jtc

A JTC-style GitHub frontend PoC.

The `jtc` in the name stands for _Japanese Traditional Company_, a label for the dense, old-school enterprise UI style this frontend imitates.

## Screenshots

![Screenshot 1](.github/img/img-001.png)
![Screenshot 2](.github/img/img-002.png)
![Screenshot 3](.github/img/img-003.png)
![Screenshot 4](.github/img/img-004.png)

## Deploy

This repository assumes the following deployment split:

- GitHub Pages: frontend hosting
- Cloudflare Worker: GitHub App `code -> access token` exchange

### GitHub repository variables

- `APP_CLIENT_ID`
  GitHub App Client ID
- `APP_EXCHANGE_URL`
  Example:
  `https://github-jtc-auth-broker.<subdomain>.workers.dev/api/auth/github/exchange`
- `PAGES_BASE_PATH` optional
  Base path override when deploying somewhere other than a standard project site.
  If unset, it is derived from the repository name.
- `PAGES_BASE_URL` optional
  Full Pages URL used to derive the Worker's `ALLOWED_ORIGINS`.
- `WORKER_ALLOWED_ORIGINS` optional
  Comma-separated list of allowed origins for the Worker when you want to override
  auto-detection explicitly. Use origin values only, for example
  `https://conao3.github.io,http://localhost:5174`.
- `APP_REDIRECT_URI` optional
  Set this only if you want to hard-code the GitHub App callback URL.

### Cloudflare Worker runtime secrets

Configure `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, and `ALLOWED_ORIGINS` directly in the Cloudflare Worker settings for `github-jtc-auth-broker` (Variables and secrets). GitHub Actions requires no Cloudflare or app client secrets.

### GitHub App settings

- Callback URL:
  `https://<owner>.github.io/<repo>/login/callback`
  For a user or organization site, use `https://<owner>.github.io/login/callback`.

### Workflows

- `.github/workflows/build.yml`
  Builds the site on pushes to `master` and on pull requests
- `.github/workflows/deploy-pages.yml`
  Builds the site and deploys it to GitHub Pages in the `github-pages` environment
- `.github/workflows/deploy-worker.yml`
  Pushes `master` to the `deploy` branch in the `production` environment; Cloudflare Workers Builds deploys `workers/github-auth-broker` from the `deploy` branch

Both deploy workflows run only by manual dispatch from `master`, which is the only branch the `github-pages` and `production` environments allow:

```sh
gh workflow run deploy-pages.yml --ref master
gh workflow run deploy-worker.yml --ref master
```
