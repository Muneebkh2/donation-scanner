FROM python:3.10-slim

# Prevent HF Spaces from injecting its own requirements
ENV GRADIO_SERVER_NAME=""
ENV HF_HUB_DISABLE_TELEMETRY=1

WORKDIR /app

# Install system dependencies for EasyOCR
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Remove any HF-injected requirements to prevent conflicts
RUN rm -f /tmp/requirements.txt

# Install CPU-only torch first (smaller, no CUDA, no conflicts)
RUN pip install --no-cache-dir \
    torch \
    torchvision \
    --index-url https://download.pytorch.org/whl/cpu

# Install remaining dependencies directly (no requirements file for HF to hijack)
RUN pip install --no-cache-dir \
    easyocr \
    flask==3.1.0 \
    flask-cors==5.0.0 \
    Pillow==11.1.0 \
    requests

# Pre-download EasyOCR models so cold start is faster
RUN python -c "import easyocr; easyocr.Reader(['ur', 'ar', 'en'], gpu=False)"

# Copy app code
COPY server.py .
RUN mkdir -p training_data/images

EXPOSE 7860

CMD ["python", "server.py"]
