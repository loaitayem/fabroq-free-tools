#!/bin/bash
# The tests want the page beside them as "tool". A folder of their own, nothing is written here.
H=$(cd "$(dirname "$0")" && pwd); D=$(mktemp -d); cp -R "$H/tests" "$H/verify.cjs" "$D/"; cp -R "$H/../../under-the-bar" "$D/tool"; cd "$D" && node --test tests/ && node verify.cjs
