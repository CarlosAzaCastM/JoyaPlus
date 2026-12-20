from __future__ import annotations

import re
import uuid
from functools import lru_cache
from typing import Iterator

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.config import get_settings

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

ALLOWED_MIME_TO_EXT: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

SAFE_FILENAME_RE = re.compile(r"^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$")


def detect_image_mime(data: bytes) -> str | None:
    if len(data) >= 3 and data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@lru_cache
def get_s3_client():
    settings = get_settings()
    if not settings.s3_configured:
        raise RuntimeError(
            "Almacenamiento S3 no configurado. Define S3_ENDPOINT_URL, S3_BUCKET_NAME, "
            "S3_ACCESS_KEY_ID y S3_SECRET_ACCESS_KEY."
        )
    return boto3.client(
        "s3",
        endpoint_url=settings.S3_ENDPOINT_URL,
        region_name=settings.S3_REGION or "auto",
        aws_access_key_id=settings.S3_ACCESS_KEY_ID,
        aws_secret_access_key=settings.S3_SECRET_ACCESS_KEY,
        config=Config(signature_version="s3v4"),
    )


def upload_product_image(data: bytes, declared_content_type: str | None) -> tuple[str, str, str]:
    """Validate and upload a product image to S3. Returns (key, filename, resolved_url)."""
    if not data:
        raise ValueError("El archivo de imagen está vacío.")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("La imagen excede el tamaño máximo permitido de 5 MB.")

    detected_mime = detect_image_mime(data)
    declared = (declared_content_type or "").lower().strip()

    if detected_mime is None or detected_mime not in ALLOWED_MIME_TO_EXT:
        raise ValueError("Formato de imagen no permitido. Usa JPG, PNG o WebP.")
    if declared and declared not in ALLOWED_MIME_TO_EXT:
        raise ValueError("Tipo MIME no permitido. Usa image/jpeg, image/png o image/webp.")

    ext = ALLOWED_MIME_TO_EXT[detected_mime]
    filename = f"{uuid.uuid4().hex}.{ext}"
    key = f"productos/{filename}"

    settings = get_settings()
    client = get_s3_client()
    client.put_object(
        Bucket=settings.S3_BUCKET_NAME,
        Key=key,
        Body=data,
        ContentType=detected_mime,
    )

    if settings.S3_PUBLIC_BASE_URL.strip():
        resolved_url = f"{settings.S3_PUBLIC_BASE_URL.strip().rstrip('/')}/{key}"
    else:
        resolved_url = f"/api/media/productos/{filename}"

    return key, filename, resolved_url


def fetch_product_image_stream(filename: str) -> tuple[Iterator[bytes], str, int | None, str | None]:
    """Fetch a product image from S3 and return (chunk_iterator, content_type, content_length, etag)."""
    if not SAFE_FILENAME_RE.match(filename):
        raise ValueError("Nombre de archivo inválido.")

    settings = get_settings()
    client = get_s3_client()
    key = f"productos/{filename}"

    try:
        response = client.get_object(Bucket=settings.S3_BUCKET_NAME, Key=key)
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code in ("NoSuchKey", "404", "NotFound"):
            raise FileNotFoundError("Imagen no encontrada.") from exc
        raise

    body = response["Body"]
    content_type = response.get("ContentType") or "application/octet-stream"
    content_length = response.get("ContentLength")
    etag = response.get("ETag")

    def iter_chunks() -> Iterator[bytes]:
        try:
            for chunk in body.iter_chunks(chunk_size=65536):
                if chunk:
                    yield chunk
        finally:
            body.close()

    return iter_chunks(), content_type, content_length, etag


def delete_object_by_key(key: str) -> None:
    settings = get_settings()
    client = get_s3_client()
    client.delete_object(Bucket=settings.S3_BUCKET_NAME, Key=key)
