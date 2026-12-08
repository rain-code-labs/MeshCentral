<div align="center">

# MeshCentral Custom UI

**English** · [简体中文](./README.zh-CN.md)

Three themes, Simplified Chinese page templates, and Windows agent signing fixes for MeshCentral.

[![Version](https://img.shields.io/badge/version-1.3.1%2Bcustom-blue.svg)](#)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.21.1-339933?logo=node.js&logoColor=white)](#)
[![Docker](https://img.shields.io/badge/docker-ready-2496ED?logo=docker&logoColor=white)](#)
[![License](https://img.shields.io/badge/license-Apache--2.0-green.svg)](LICENSE)

[Screenshots](#screenshots) · [Features](#features) · [Quick start](#quick-start) · [Repository layout](#repository-layout) · [Documentation](#documentation)

</div>

## Overview

This is an unofficial fork of [MeshCentral v1.3.1](https://github.com/Ylianst/MeshCentral), a self-hosted platform for managing remote devices from a web browser. MeshCentral provides remote desktop sessions, terminal access, file management, power controls, and Intel AMT support. This fork focuses on the web interface and Windows agent code signing. It uses the upstream permission model, database schema, remote control protocols, and application messages.

| | Upstream v1.3.1 | This fork |
|---|---|---|
| Package version | 1.3.1 | 1.3.1, with the changes described below |
| Appearance | Original interface | Three additional themes and an option to use the original styling |
| Simplified Chinese | Partial coverage | Translations for 24 page templates, including labels for date pickers and searchable drop-downs |
| Windows agent signing | Chinese site titles can trigger an ASN.1 encoding error. The default timestamp endpoint is obsolete. | Fixes description encoding and handles restricted writes in containers. Timestamping is optional. |
| Runtime and templates | Node.js 20 or later and `express-handlebars` 7.x | Node.js 22.21.1 or later and `express-handlebars` 8.x |

## Screenshots

![The three themes side by side: cloud (云白), grove (雾松), and midnight (深空)](docs/images/themes.png)

| Sign-in page (cloud) | Device list (cloud) |
|:---:|:---:|
| ![Sign-in page in the cloud theme](docs/images/login.png) | ![Device list in the cloud theme](docs/images/dashboard.png) |

The browser saves the selected theme in `localStorage` under `meshcentral.appearance.v1`. Tabs on the same site synchronize automatically. Select the fourth option (原始界面, original interface) to return to the upstream styling. The fork's updated default images still appear in that mode.

## Features

| Feature | Implementation |
|---|---|
| Themes | The `cloud`, `grove`, and `midnight` themes use CSS custom properties scoped to `html[data-mc-appearance]`. |
| Simplified Chinese | The 24 templates in `views/translations/*_zh-chs.handlebars` preserve the original template structure and program constants. |
| Third-party controls | The interface uses the public APIs of its dependencies. Bootstrap, Select2, flatpickr, OpenLayers, noVNC, and xterm.js retain their upstream code. |
| Authenticode | The signing fixes cover UTF-16BE text encoding, a fallback for positional writes in containers, and the obsolete default timestamp service. |
| Docker build | One build command packages this fork's application code with the official image's Node.js runtime and entrypoint. |
| Deployment checks | `deploy/verify-db.cjs` checks NeDB record IDs against a backup. The deployment script can roll back to the previous image if a check fails. |

## Quick start

### Docker (recommended)

Run these commands from the repository root.

```bash
./deploy/build.sh meshcentral:custom
cp deploy/compose.example.yml compose.yml
mkdir -p meshcentral-data meshcentral-files meshcentral-web meshcentral-backups
```

Review the image tag and port mappings in `compose.yml` before starting. The **container** HTTPS port must match `settings.port` in `config.json`. Use the **host** port in your browser.

```bash
docker compose up -d
```

On first startup, MeshCentral creates its configuration, self-signed certificates, and database in `meshcentral-data`. Open `https://<host>:<host-port>/`. When upgrading, replace the image and retain all four bind-mounted directories.

### Local Node.js installation

Use Node.js **22.21.1 or later**, as specified in [package.json](package.json). From the repository root, run:

```bash
npm install
node meshcentral.js
```

The default configuration path is `./meshcentral-data/config.json`. Run `node meshcentral.js --help` to list the available options. If your configuration enables minified assets, see [Known limitations](#known-limitations) before starting the server.

## Repository layout

```text
.
├── Dockerfile                  # Packages this application in the upstream image
├── deploy/
│   ├── build.sh                # Builds the image
│   ├── deploy.sh               # Validates, backs up, switches images, and verifies
│   ├── compose.example.yml     # Compose example with four bind mounts
│   └── verify-db.cjs           # Checks NeDB record IDs against a backup
├── docs/
│   ├── appearance.md           # UI changes and verification results
│   └── signing-fix.patch       # Agent signing fixes in git apply format
├── tools/
│   └── generate-chinese.cjs    # Regenerates the Simplified Chinese templates
├── agents/  amt/  bin/  emails/  public/  rdp/  translate/  views/
├── meshcentral.js              # Server entry point
├── web*.js / db.js / ...       # Server modules
└── package.json
```

## Interface customization

- **Switch themes.** Use the appearance button (外观) in the lower-right corner of the sign-in page or the management interface. Standalone desktop, terminal, VNC, and shared sessions hide the button to leave the session controls accessible.
- **Edit the appearance.** The 24 page templates load `public/styles/appearance.css` (about 75 KB) and `public/scripts/appearance.js` (about 10 KB).
- **Regenerate the Chinese templates.** Follow the setup instructions in the [template generator guide](tools/README.md), then run `node generate-chinese.cjs` from `tools/`. The generator checks template structure to preserve comments, placeholders, event handlers, and program constants. The Docker build uses the generated templates already in the repository.
- **Localize widgets.** The date picker and searchable drop-downs receive their Chinese labels through the libraries' public APIs.

## Windows agent code signing

The [Authenticode patch](docs/signing-fix.patch) addresses three issues encountered when signing Windows agents inside a container.

| Issue | Fix |
|---|---|
| A Chinese signing description could produce a PKCS#7 field whose declared length differed from its encoded length. | Encode each UTF-16 code unit in big-endian order. |
| Some container policies reject `pwrite` with `EPERM`, preventing the signer from writing the PE checksum. | Fall back to a read–modify–write operation when the positional write is denied. |
| The old default timestamp endpoint at `timestamp.comodoca.com` returned HTTP 404. | By default the signer works without an external timestamp authority. An administrator can configure a timestamp server. |

To apply the patch to another compatible v1.3.1 source tree, run `git apply docs/signing-fix.patch` with the patch available at that path.

**Optional Windows publisher trust.** MeshCentral signs agents using a certificate from its own deployment. Signature generation and client trust are separate steps. If your policy calls for trusting the publisher, obtain `root-cert-public.crt` from the `meshcentral-data` directory on **your own server**, verify the certificate, and import it on the client from an elevated PowerShell session:

```powershell
Import-Certificate -FilePath .\root-cert-public.crt -CertStoreLocation Cert:\LocalMachine\TrustedPublisher
```

This command adds the certificate to **Trusted Publishers**. Windows evaluates certificate chain trust separately. Adding a root to **Trusted Root Certification Authorities** grants machine-wide trust to certificates it issues. This repository does not distribute a deployment's root certificate.

## Operations

| Task | Procedure |
|---|---|
| Daily backups | Archive `meshcentral-data` under `meshcentral-backups` and set a retention count appropriate for your deployment. |
| Upgrade | Build the new image with `./deploy/build.sh`. On the deployment host, run `bash deploy.sh <new-image> <current-image>` from the script directory. Stage A tests a copy of the data while the service is running. Stage B stops the service for backup. Check the paths in the [deployment guide](deploy/README.md) and the ports in [deploy.sh](deploy/deploy.sh) against your installation first. |
| Rollback | On failure, `deploy.sh` attempts to restore the previous image. For manual recovery, follow the [deployment guide](deploy/README.md). |
| Data checks | Run `node deploy/verify-db.cjs <backup-db> <current-db>` with the two NeDB files. It groups records by type and reports missing and newly added IDs. |

## Known limitations

- The Docker build needs network access to `ghcr.io/ylianst/meshcentral:latest` and the npm registry used in the Dockerfile. Pin the base image by digest when reproducible builds matter.
- The build creates the Chinese `-min` template variants by copying the translated templates. Minifying those templates separately can reduce the initial page size.
- Git excludes generated files such as `public/scripts/*-min.js`. Docker generates them during the build. For a local installation using `minify=true`, generate the assets with the translation tool before starting the server (from the repository root, `node translate/translate.js minifyall`). Missing assets can produce HTTP 404 responses.
- Upstream upgrades require manual merging. The original customization spans 91 files, including 24 view templates, 24 Chinese templates, the appearance CSS and JavaScript, `remote-vnc.html`, `authenticode.js`, and `meshcentral.js`.

## Documentation

- [Appearance changes and verification notes (Chinese)](docs/appearance.md)
- [Deployment scripts and rollback procedures (Chinese)](deploy/README.md)
- [Simplified Chinese template generator (Chinese)](tools/README.md)
- [Upstream MeshCentral documentation](https://ylianst.github.io/MeshCentral/)

## Credits and license

This fork is based on [Ylianst/MeshCentral](https://github.com/Ylianst/MeshCentral) and is distributed under the [Apache License 2.0](LICENSE). Third-party components, including noVNC, Bootstrap, jQuery, Select2, flatpickr, OpenLayers, and xterm.js, are copyright their respective authors. Review the security and compliance requirements that apply to remote administration in your environment.
