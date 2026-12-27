from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from backend.config import STORAGE_DIR

STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local").lower()  # "local" | "s3"
S3_BUCKET = os.getenv("S3_BUCKET", "").strip()
S3_REGION = os.getenv("S3_REGION", "us-east-1").strip()
S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL", "").strip() or None


def get_storage_info() -> dict:
    """Report active medical image storage backend transparently."""
    if STORAGE_BACKEND == "s3" and S3_BUCKET:
        return {
            "backend": "s3",
            "bucket": S3_BUCKET,
            "region": S3_REGION,
            "persistent_cloud": True,
        }
    return {
        "backend": "local",
        "path": str(STORAGE_DIR),
        "persistent_cloud": False,
        "note": (
            "Using persistent local volume storage. For multi-instance cloud hosting, "
            "set STORAGE_BACKEND=s3, S3_BUCKET, and credentials (AWS S3 / Cloudflare R2 / MinIO)."
        ),
    }


def upload_bytes_optional_s3(rel_key: str, content: bytes, content_type: str = "application/octet-stream") -> Optional[str]:
    """Mirror uploaded assets to S3-compatible storage when configured."""
    if STORAGE_BACKEND != "s3" or not S3_BUCKET:
        return None
    try:
        import boto3  # type: ignore

        client = boto3.client("s3", region_name=S3_REGION, endpoint_url=S3_ENDPOINT_URL)
        client.put_object(Bucket=S3_BUCKET, Key=rel_key, Body=content, ContentType=content_type)
        return f"s3://{S3_BUCKET}/{rel_key}"
    except Exception:
        return None
