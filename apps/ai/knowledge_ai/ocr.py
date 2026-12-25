import base64
import binascii
import subprocess

SIGNATURES = (b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")
TIMEOUT_SECONDS = 60


def read_text(image_base64: str) -> str:
    """The text of a PNG or JPEG, read by tesseract. The image is piped through, never written to disk."""
    try:
        image = base64.b64decode(image_base64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Not a base64 image") from exc
    if not image.startswith(SIGNATURES):
        raise ValueError("Only PNG and JPEG images can be read")
    result = subprocess.run(
        ["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "6"],
        input=image,
        capture_output=True,
        timeout=TIMEOUT_SECONDS,
        check=True,
    )
    return result.stdout.decode("utf-8", errors="replace").strip()
