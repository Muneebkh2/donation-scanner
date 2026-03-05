# Donation Book Scanner

A web app to scan Urdu donation receipt images and extract structured data (receipt number, date, donor name, amount) using OCR. Supports single and batch image processing with an editable review step before saving.

## Features

- **Urdu OCR**: Google Cloud Vision API (best accuracy) with EasyOCR fallback
- **Single & Batch Processing**: Process one image or upload multiple at once
- **Editable Review**: Correct any OCR mistakes before saving — corrections are stored as training data
- **Duplicate Detection**: Automatically skips receipts with duplicate receipt numbers (نمبر شمار)
- **Receipt # Column**: Track receipt numbers alongside date, donor, and amount
- **CSV Export**: Export records in CSV format
- **Training Data Collection**: Every OCR result + correction is saved for future custom model training
- **Mobile-Friendly**: Responsive UI, works on phone browsers

## Tech Stack

- **Frontend**: React 19, TypeScript, TailwindCSS, Lucide icons
- **Backend**: Python Flask, EasyOCR, Google Cloud Vision API
- **Build Tool**: Create React App

---

## Running Locally

### Prerequisites

- **Node.js** 16+ and **npm**
- **Python** 3.10+

### 1. Clone the project

```bash
git clone <your-repo-url>
cd donation-book-scanner
```

### 2. Install & start the Python OCR backend

```bash
cd ocr-backend

# Create virtual environment (first time only)
python3 -m venv venv

# Activate it
source venv/bin/activate        # Linux/Mac
# venv\Scripts\activate          # Windows

# Install dependencies (first time only)
pip install -r requirements.txt

# Start the backend server
python3 server.py
```

The backend runs at **http://localhost:5000**. You should see:

```
Loading EasyOCR models for Urdu, Arabic, English...
EasyOCR models loaded successfully!
Starting Urdu OCR server on port 5000...
```

> **Note:** First startup downloads ~1GB of EasyOCR models. This only happens once.

### 3. Install & start the React frontend

Open a **new terminal**:

```bash
cd donation-book-scanner
npm install        # first time only
npm start
```

The frontend opens at **http://localhost:3000**.

---

## Google Vision API Key (Optional, Recommended)

Google Vision gives much better results for handwritten Urdu text. Free tier: **1,000 requests/month**.

### How to get a key:
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a project (or use existing)
3. Enable **Cloud Vision API**
4. Go to **Credentials** → Create **API Key**

### How to use it:
- **Option A (UI)**: Click "Set Google Vision API Key" button in the app
- **Option B (env var)**: Set before starting the backend:
  ```bash
  GOOGLE_VISION_API_KEY=your_key_here python3 server.py
  ```

Without a key, the app uses EasyOCR (less accurate for handwritten Urdu but fully free and offline).

---

## Usage

1. **Upload Image(s)**: Use camera or upload receipt image(s)
2. **Process**: Click "Process with Google Vision OCR" (or EasyOCR)
3. **Review & Correct**: OCR results appear in editable fields — fix any mistakes (e.g. receipt 201 → 401)
4. **Confirm & Save**: Click to save the record. Corrections are automatically stored as training data
5. **Export**: Click "Export CSV" to download all records

### Batch Mode
- Upload multiple images at once
- All are processed sequentially
- Review all results, click any row to edit
- Click "Confirm & Save All" when done

### Duplicate Detection
If a receipt number already exists in your records, it will be flagged as a duplicate and skipped automatically.

---

## Project Structure

```
donation-book-scanner/
├── src/
│   ├── components/
│   │   ├── OCRProcessor.tsx       # Single image OCR with review step
│   │   ├── BatchOCRProcessor.tsx  # Batch OCR with review step
│   │   ├── CameraCapture.tsx      # Camera/upload UI
│   │   └── DataTable.tsx          # Records table with edit/export
│   ├── config.ts                  # Backend URL configuration
│   ├── types.ts                   # TypeScript interfaces
│   ├── utils/
│   │   ├── dataParser.ts          # Text parsing utilities
│   │   └── storage.ts             # localStorage helpers
│   └── App.tsx                    # Main app component
├── ocr-backend/
│   ├── server.py                  # Flask API server
│   ├── requirements.txt           # Python dependencies
│   ├── training_data/
│   │   ├── images/                # Saved receipt images
│   │   └── labels.jsonl           # OCR results + corrections
│   ├── Dockerfile                 # For Hugging Face Spaces deployment
│   └── requirements-hf.txt       # Lean deps for cloud deployment
├── DEPLOY.md                      # Free deployment guide (HF + Vercel)
└── package.json
```

## API Endpoints (Backend)

| Endpoint | Method | Description |
|---|---|---|
| `/health` | GET | Health check, shows OCR engine status |
| `/ocr` | POST | Process image, extract receipt fields |
| `/training-stats` | GET | Training data statistics |
| `/training-data/correct` | POST | Submit field corrections |

---

## Deployment

See [DEPLOY.md](./DEPLOY.md) for free deployment instructions using **Hugging Face Spaces** (backend) + **Vercel** (frontend).

---

## Troubleshooting

### Backend won't start
- Make sure you activated the virtual environment: `source venv/bin/activate`
- If port 5000 is busy: `PORT=5001 python3 server.py` (update `src/config.ts` too)

### OCR not accurate
- Use Google Vision API key for best handwritten Urdu results
- Ensure good lighting and clear focus when photographing receipts
- Use the review step to correct mistakes — this also improves future training data

### Camera not working
- Grant camera permissions in your browser
- HTTPS required in production (localhost works without it)
- Try uploading an image file instead

## License

MIT
