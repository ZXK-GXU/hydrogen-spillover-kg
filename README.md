# Evidence-Aware Knowledge Graph and Descriptor Auditing for Hydrogen Spillover Catalysis

Public data, auditing overlays, controlled DFT benchmark archive, and zero-dependency bilingual interactive explorer accompanying the manuscript *Evidence-Aware Knowledge Graph and Descriptor Auditing for Hydrogen Spillover Catalysis*.

## Repository Structure

```text
hydrogen-spillover-kg/
├── index.html                 # GitHub Pages entry redirect -> explorer/index_en.html
├── .nojekyll                  # Serves static assets directly on GitHub Pages
├── explorer/                  # Web-hosted & offline bilingual Explorer (CSP: connect-src 'none')
│   ├── index_en.html          # English interface (GitHub Pages or direct local launch)
│   ├── index.html             # Chinese interface
│   ├── app.js, styles.css
│   ├── data/bundle.js         # Quotation-redacted window.HSA_DATA bundle (Schema hsa-viewer-2)
│   ├── tools/                 # Static build and snapshot redaction scripts
│   └── tests/test_site.py     # Automated integrity checks
├── data/
│   ├── kg_tables/             # Four-layer structured knowledge-graph tables (370 papers, copyright-redacted)
│   ├── overlays/              # P1-P6 second-read audit verdicts, 143 immutable overlays, data dictionary
│   ├── figures/               # Machine-readable source CSVs for Figures 2-6
│   └── calibration/           # OpenAlex calibration (TableS12) and Figure 6b G1/G2 sensitivity (TableS14)
├── dft/                       # Controlled VASP 6.4.1 + VTST 4.1 Pd4/TiO2(110) benchmark
│   ├── dft_demo_results.json  # Work functions, CI-NEB barriers, harmonic frequencies, 298.15 K Gibbs energies
│   ├── locpot_planar_avg.json # Planar-averaged electrostatic potential V(z) - E_F curves
│   └── contcars/              # Relaxed VASP 5 CONTCAR geometries (pristine and VO: IS, TS, FS)
├── DATA_POLICY.md             # Copyright compliance and public redaction policy
├── LICENSE                    # MIT License (code) and CC-BY-4.0 (structured datasets)
└── CHECKSUMS.sha256           # SHA-256 integrity manifest for all release files
```

## Quick Start: Online (GitHub Pages) or Offline Explorer

### Option 1: Host Online via GitHub Pages (1-Minute Setup)
1. Upload the contents of `hydrogen-spillover-kg/` to a public GitHub repository.
2. Open **Settings → Pages → Build and deployment**, set **Source** to **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
3. Within ~1 minute, the interactive bilingual explorer is live at `https://<username>.github.io/<repo>/` (automatically opening `explorer/index_en.html`).

### Option 2: Run Completely Offline
No server, build step, or internet connection is required.
1. Download or clone this repository.
2. Open `index.html` or `explorer/index_en.html` (English) / `explorer/index.html` (Chinese) directly in Chrome, Edge, Firefox, or Safari.
3. Both online and offline modes enforce `Content-Security-Policy: connect-src 'none'` (zero third-party network calls) and verify all 76 headline manuscript numbers directly from `explorer/data/bundle.js`.

## Key Dataset Statistics

- **Curated Corpus**: 370 validated papers (`HSP_0001`–`HSP_0374`, 2009–2026; 347 research articles, 23 reviews), calibrated against the 2,573-paper OpenAlex `hydrogen-spillover` baseline (`r = 0.990`, `p = 4.28e-14`).
- **Four-Layer Graph**: 1,806 material systems, 1,704 claims (1,037 own-work, 667 cited), 3,759 quantitative measurements (5,463 indexed records), 2,934 evidence items, and 8,437 verified page anchors.
- **Epistemic Auditing**: 455 indicator records audited into 331 intrinsic acceptor observations (72.7%) and 124 external surrogates (27.3%), recalibrating 69 own-work claims (`L3+`: 41.2% → 35.9%).
- **Controlled DFT Benchmark**: Spin-polarized PBE+U (`Ueff = 3.5 eV`, Ti 3d) + DFT-D3(BJ) and VTST 4.1 CI-NEB calculations on pristine `Pd4/TiO2(110)` and oxygen-vacant `Pd4/TiO2-x(110)` (vacuum-plateau std ≤ 0.00064 eV).

## Copyright and Redaction Policy

No copyrighted publisher PDFs or verbatim copyrighted text excerpts are included in this public release. All structured records trace back to published articles exclusively via stable corpus IDs (`HSP_0001`–`HSP_0374`), DOIs, page numbers, and cryptographic file hashes. See `DATA_POLICY.md` for details.

## Integrity Verification

Verify file checksums from the repository root:

```bash
sha256sum -c CHECKSUMS.sha256
```

## License

- Source code (`explorer/`, scripts): **MIT License**.
- Structured datasets, overlays, and DFT benchmark outputs (`data/`, `dft/`): **CC-BY-4.0**.
