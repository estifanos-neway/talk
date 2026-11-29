#!/bin/sh
# Prints the email-check link Talk would have emailed, signed with the container's own secret (never printed).
# usage: vlink.sh <container> <email> <userId> [callbackURL]
C=$1; E=$2; U=$3; CB=${4:-/check-email?verified=1}
sudo docker exec -e E="$E" -e U="$U" -e CB="$CB" -w /app "$C" node --input-type=module -e '
const { signJWT } = await import("/app/node_modules/better-auth/dist/crypto/jwt.mjs");
const t = await signJWT({ email: process.env.E.toLowerCase(), userId: process.env.U }, process.env.BETTER_AUTH_SECRET, 3600);
console.log(`${process.env.BETTER_AUTH_URL}/api/auth/verify-email?token=${t}&callbackURL=${encodeURIComponent(process.env.CB)}`);'
