#!/usr/bin/env python3
"""
One-command retrain script for D2 Aerospace Component Handling Inspection (Part A4).
Trains on saved Collection Mode runs grouped by session and writes a versioned bundle + evaluation report.
Usage:
  python3 scripts/retrain_from_collections.py
"""

import argparse
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from python.ml.collection import DEFAULT_COLLECTIONS_DIR, retrain_from_collections


def main():
    parser = argparse.ArgumentParser(description="Retrain D2 model on saved collection runs grouped by session.")
    parser.add_argument("--collections-dir", default=DEFAULT_COLLECTIONS_DIR, help="Directory with saved run JSON/CSV files.")
    parser.add_argument("--version", default=None, help="Optional explicit version tag for new bundle.")
    args = parser.parse_args()

    result = retrain_from_collections(collections_dir=args.collections_dir, version_tag=args.version, root_dir=ROOT)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
