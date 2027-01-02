# Security and data handling

The web app reads selected files locally; no API key or account is required. Keep sensitive game data local. Prefer the standalone HTML for offline use. Running the command-line tools reads files you specify and writes reports where you request. Do not run untrusted game code or point the importer at a directory with unrelated secrets.

Use the repository's issue process for ordinary defects, and avoid including private game data or secret tokens. Describe a reproducible miniature fictional example. Numerical, schema and resource limits are documented in docs/analysis.md. No security audit or absolute absence of defects is claimed.
