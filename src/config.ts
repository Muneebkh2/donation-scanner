// Backend URL configuration
// In development: uses localhost:7860
// In production: set REACT_APP_OCR_BACKEND_URL env var to your Hugging Face Spaces URL

export const OCR_BACKEND_URL =
  process.env.REACT_APP_OCR_BACKEND_URL || 'http://localhost:7860';
