#!/usr/bin/env sh
# Downloads the multi-page text PDF used by e2e tests (not redistributed in this repo).
set -e
cd "$(dirname "$0")/fixtures"
[ -f attention.pdf ] || curl -fsSL -o attention.pdf https://arxiv.org/pdf/1706.03762
