#!/usr/bin/env python3
"""Inspect and configure the Backblaze B2 backup bucket without printing any key.

Runs inside the `b2-admin` Compose service, which loads /etc/talk/talk.env, so the
key never passes through a terminal or a transcript.

  b2_admin.py info                     capabilities of the key, the bucket's lock and lifecycle settings
  b2_admin.py lock DAYS                every new file is locked in compliance mode for DAYS days
  b2_admin.py lifecycle DAYS           hidden (deleted) file versions are removed DAYS days after hiding
  b2_admin.py check [PREFIX]           show the lock on the first few files under PREFIX
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request


def call(url, body=None, auth=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None)
    if auth:
        req.add_header("Authorization", auth)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        detail = json.load(e) if e.headers.get("Content-Type", "").startswith("application/json") else {}
        sys.exit("B2 refused (%s): %s" % (e.code, detail.get("message", detail.get("code", ""))))


def authorize():
    kid, key = os.environ["B2_KEY_ID"], os.environ["B2_APPLICATION_KEY"]
    basic = "Basic " + base64.b64encode(("%s:%s" % (kid, key)).encode()).decode()
    return call("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", auth=basic)


def bucket(acct):
    api = acct["apiInfo"]["storageApi"]
    name = os.environ["B2_BUCKET"]
    res = call(api["apiUrl"] + "/b2api/v3/b2_list_buckets",
               {"accountId": acct["accountId"], "bucketName": name}, acct["authorizationToken"])
    if not res["buckets"]:
        sys.exit("Bucket %s not visible to this key." % name)
    return api, res["buckets"][0]


def show(api, b, acct):
    lock = b.get("fileLockConfiguration", {})
    print(json.dumps({
        "capabilities": sorted(acct["apiInfo"]["storageApi"].get("capabilities") or acct["apiInfo"]["storageApi"].get("allowed", {}).get("capabilities", [])),
        "bucket": b["bucketName"],
        "bucketType": b["bucketType"],
        "s3ApiUrl": api["s3ApiUrl"],
        "fileLock": lock.get("value", lock),
        "lifecycleRules": b.get("lifecycleRules"),
        "defaultServerSideEncryption": (b.get("defaultServerSideEncryption") or {}).get("value"),
    }, indent=2))


def update(acct, b, **fields):
    api = acct["apiInfo"]["storageApi"]
    body = {"accountId": acct["accountId"], "bucketId": b["bucketId"], **fields}
    return call(api["apiUrl"] + "/b2api/v3/b2_update_bucket", body, acct["authorizationToken"])


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    acct = authorize()
    api, b = bucket(acct)
    cmd = sys.argv[1]
    if cmd == "info":
        show(api, b, acct)
    elif cmd == "lock":
        days = int(sys.argv[2])
        b = update(acct, b, defaultRetention={"mode": "compliance", "period": {"duration": days, "unit": "days"}})
        show(api, b, acct)
    elif cmd == "lifecycle":
        days = int(sys.argv[2])
        rules = [{"fileNamePrefix": "", "daysFromHidingToDeleting": days, "daysFromUploadingToHiding": None}]
        b = update(acct, b, lifecycleRules=rules)
        show(api, b, acct)
    elif cmd == "check":
        prefix = sys.argv[2] if len(sys.argv) > 2 else ""
        res = call(api["apiUrl"] + "/b2api/v3/b2_list_file_names",
                   {"bucketId": b["bucketId"], "prefix": prefix, "maxFileCount": 5}, acct["authorizationToken"])
        for f in res["files"]:
            r = (f.get("fileRetention") or {}).get("value") or {}
            print(f["fileName"], r.get("mode"), r.get("retainUntilTimestamp"))
    elif cmd == "encrypt":
        b = update(acct, b, defaultServerSideEncryption={"mode": "SSE-B2", "algorithm": "AES256"})
        show(api, b, acct)
    else:
        sys.exit(__doc__)


main()
