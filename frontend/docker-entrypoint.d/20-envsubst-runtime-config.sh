#!/bin/sh
set -eu

HTML_DIR=/usr/share/nginx/html

: "${API_BASE_URL:=http://localhost:3000}"
export API_BASE_URL

envsubst '${API_BASE_URL}' < "$HTML_DIR/assets/env.js" > /tmp/env.js
mv /tmp/env.js "$HTML_DIR/assets/env.js"

# Public URL of the site (ex: https://palettop.fr), written into the pages for the crawlers.
# Unset, the share image and card tags (the image needs an absolute URL) are removed and the JSON-LD url falls back
# to window.location.origin at runtime.
# Files are rewritten in place (cat >), not renamed: the nginx user owns them but not their
# root-owned folder, where it cannot create or rename a file.
for page in index.csr.html index.html friendly-match/index.html regles-palet-breton/index.html \
    regles-palet-vendeen/index.html organiser-concours-palet/index.html; do
    [ -f "$HTML_DIR/$page" ] || continue

    if [ -n "${SITE_URL:-}" ]; then
        export SITE_URL
        envsubst '${SITE_URL}' < "$HTML_DIR/$page" > /tmp/page.html
        # A public page is its own canonical address. The other routes share index.csr.html.
        if [ "$page" != "index.csr.html" ] && ! grep -q 'rel="canonical"' /tmp/page.html; then
            path="${page%index.html}"
            sed -i "s#</head>#<link rel=\"canonical\" href=\"${SITE_URL}/${path%/}\"></head>#" /tmp/page.html
        fi
    else
        sed -e '/property="og:image/d' -e '/name="twitter:card"/d' "$HTML_DIR/$page" > /tmp/page.html
    fi
    cat /tmp/page.html > "$HTML_DIR/$page"

    # The service worker checks each page against its hash in ngsw.json: a file changed after
    # the build would look corrupted and disable the offline mode. The hash is brought up to date.
    if [ -f "$HTML_DIR/ngsw.json" ]; then
        hash=$(sha1sum "$HTML_DIR/$page" | cut -d ' ' -f 1)
        sed "s#\"/$page\": \"[0-9a-f]*\"#\"/$page\": \"$hash\"#" "$HTML_DIR/ngsw.json" > /tmp/ngsw.json
        cat /tmp/ngsw.json > "$HTML_DIR/ngsw.json"
    fi
done
