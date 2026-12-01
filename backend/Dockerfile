FROM debian:bookworm-slim AS speech
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git cmake g++ make
RUN git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp.git /src \
    && cmake -S /src -B /build -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DWHISPER_BUILD_TESTS=OFF -DGGML_OPENMP=OFF \
    && cmake --build /build --target whisper-cli -j2

FROM python:3.11-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=speech /build/bin/whisper-cli /usr/local/bin/whisper-cli

WORKDIR /app

COPY download_voice_model.py .
RUN python download_voice_model.py

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
