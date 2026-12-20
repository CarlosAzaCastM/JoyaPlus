from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse

from app.services.storage import (
    MAX_IMAGE_BYTES,
    fetch_product_image_stream,
    upload_product_image,
)

router = APIRouter(tags=["Media y Uploads"])


@router.post("/api/uploads/imagen", status_code=status.HTTP_201_CREATED)
async def upload_imagen_producto(file: UploadFile = File(...)) -> dict[str, str]:
    try:
        data = await file.read(MAX_IMAGE_BYTES + 1)
    finally:
        await file.close()

    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La imagen excede el tamaño máximo permitido de 5 MB.",
        )

    try:
        key, filename, imagen_url = upload_product_image(data, file.content_type)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Error al subir imagen al almacenamiento: {exc}",
        ) from exc

    return {
        "key": key,
        "filename": filename,
        "imagen_url": imagen_url,
    }


@router.get("/api/media/productos/{filename}")
def get_producto_media(filename: str) -> StreamingResponse:
    try:
        stream, content_type, content_length, etag = fetch_product_image_stream(filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Error al leer imagen del almacenamiento: {exc}",
        ) from exc

    headers: dict[str, str] = {
        "Cache-Control": "public, max-age=86400",
    }
    if content_length is not None:
        headers["Content-Length"] = str(content_length)
    if etag:
        headers["ETag"] = etag

    return StreamingResponse(stream, media_type=content_type, headers=headers)
