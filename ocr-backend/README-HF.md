---
title: Urdu Donation Receipt OCR
emoji: 📄
colorFrom: purple
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# Urdu Donation Receipt OCR Backend

Flask API for extracting structured data from Urdu donation receipt images using Google Cloud Vision API (primary) + EasyOCR (fallback).

## Endpoints

- `POST /ocr` - Process an image and extract receipt fields
- `GET /health` - Health check
- `GET /training-stats` - Training data statistics
- `POST /training-data/correct` - Submit corrections for training data
