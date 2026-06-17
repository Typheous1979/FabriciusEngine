# Dev/CI container for Fabricius Engine.
# Node 24 LTS (matches .nvmrc and package.json "engines"), plus git and the GitHub CLI (gh).
# This is the canonical verification environment — see CLAUDE.md and README.md.
FROM node:24-bookworm-slim

# Base tooling: git (loop commits), curl/gnupg/ca-certificates (for the gh apt repo), then gh itself.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates curl gnupg \
  && mkdir -p -m 755 /etc/apt/keyrings \
  && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
       -o /etc/apt/keyrings/githubcli-archive-keyring.gpg \
  && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
       > /etc/apt/sources.list.d/github-cli.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends gh \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /workspaces/FabriciusEngine
