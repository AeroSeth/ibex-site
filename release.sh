#!/bin/sh
# Stamp a new version on every local file link so browsers and Cloudflare fetch fresh copies.
# Run before each commit that changes js/ or style.css.
V=$(cat js/*.js style.css | sha256sum | cut -c1-8)
sed -i -E "s/\?v=[a-z0-9]+/?v=$V/g" index.html
echo "Stamped $V"
