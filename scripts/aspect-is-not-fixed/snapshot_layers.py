"""Export a public Layers repository collection for an offline explorer build."""

import argparse
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

from lairs.atproto.identity import IdentityResolver
from lairs.atproto.pds import PdsClient


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("account", help="Public AT Protocol handle or DID")
    parser.add_argument("collection", help="Published pub.layers.* lexicon NSID")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if not args.collection.startswith("pub.layers."):
        parser.error("Choose a pub.layers.* collection")
    with IdentityResolver() as resolver:
        resolution = resolver.resolve(args.account)
    endpoint = urlsplit(resolution.pds_endpoint)
    if endpoint.scheme != "https" or not endpoint.hostname:
        parser.error("The public PDS must use HTTPS")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    snapshot = None
    try:
        with (
            PdsClient(resolution.pds_endpoint) as client,
            NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.output.parent, delete=False) as stream,
        ):
            snapshot = Path(stream.name)
            count = 0
            for record in client.list_records(resolution.did, args.collection):
                row = json.loads(record.model_dump_json())
                if row.get("value", {}).get("$type") != args.collection:
                    raise ValueError(f"Unexpected record type for {record.uri}")
                stream.write(json.dumps(row, ensure_ascii=False) + "\n")
                count += 1
            if count == 0:
                raise ValueError("The selected public collection returned no records")
        os.replace(snapshot, args.output)
        print(f"Wrote {count} public records from {resolution.did}")
    finally:
        if snapshot is not None:
            snapshot.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
