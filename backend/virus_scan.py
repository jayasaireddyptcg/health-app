"""Optional fail-closed PDF scan before AI processing (ClamAV / clamscan)."""
from __future__ import annotations

import logging
import subprocess
import tempfile
from pathlib import Path

from config import get_settings

log = logging.getLogger("prana")


class VirusScanError(Exception):
    """Positive or failed scan — caller should reject upload."""


def scan_pdf_bytes(pdf_bytes: bytes) -> None:
    s = get_settings()
    if not s.VIRUS_SCAN_ENABLED:
        return
    binary = (s.CLAMSCAN_BINARY or "").strip()
    if not binary:
        raise VirusScanError("VIRUS_SCAN_ENABLED but CLAMSCAN_BINARY is empty")

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(pdf_bytes)
        path = tmp.name
    try:
        proc = subprocess.run(
            [binary, "--no-summary", path],
            capture_output=True,
            text=True,
            timeout=120,
        )
        if proc.returncode == 1:
            raise VirusScanError("Malware detected in upload")
        if proc.returncode not in (0,):
            log.warning("clamscan exit %s stderr=%s", proc.returncode, proc.stderr[:500])
            raise VirusScanError("Virus scan failed")
    finally:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            pass
