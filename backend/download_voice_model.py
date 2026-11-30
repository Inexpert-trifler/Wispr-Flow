"""Download the pinned multilingual Whisper model and verify it before use."""
import hashlib
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin"
EXPECTED = "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2"

if __name__ == "__main__":
    target = Path(__file__).resolve().parent / ".voice/ggml-large-v3-turbo-q5_0.bin"
    target.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
        temporary = Path(tmp.name)
    try:
        digest = hashlib.sha256()
        with urlopen(URL, timeout=120) as stream, temporary.open("wb") as out:
            while chunk := stream.read(1024 * 1024):
                out.write(chunk)
                digest.update(chunk)
        if digest.hexdigest() != EXPECTED:
            raise ValueError("Voice model checksum did not match.")
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
