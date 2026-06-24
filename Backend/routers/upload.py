"""
PCAP Upload endpoint — POST /upload-pcap
"""

import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, UploadFile

logger = logging.getLogger("shadownet.upload")

router = APIRouter()

ALLOWED_EXTENSIONS = {".pcap", ".pcapng"}
MAX_FILE_SIZE = 100 * 1024 * 1024  # 100 MB


@router.post("/upload-pcap")
async def upload_pcap(request: Request, file: UploadFile):
    """
    Accept a .pcap or .pcapng file upload.

    Validates extension, reads content, stores in uploads directory,
    and returns upload metadata.
    """
    # Validate extension
    filename = file.filename or "unknown"
    suffix = Path(filename).suffix.lower()

    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type '{suffix}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # Read content
    content = await file.read()
    file_size = len(content)

    if file_size == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    if file_size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({file_size:,} bytes). Max: {MAX_FILE_SIZE:,} bytes",
        )

    # Generate unique ID and save
    file_id = uuid.uuid4().hex[:12]
    upload_dir: Path = request.app.state.upload_dir
    upload_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{file_id}{suffix}"
    stored_path = upload_dir / stored_name

    stored_path.write_bytes(content)
    logger.info("Saved upload: %s (%d bytes) -> %s", filename, file_size, stored_path)

    return {
        "file_id": file_id,
        "filename": filename,
        "stored_name": stored_name,
        "size_bytes": file_size,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
