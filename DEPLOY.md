# Free Deployment Guide (Hugging Face + Vercel)

## Step 1: Deploy Backend to Hugging Face Spaces (FREE)

### 1a. Create Hugging Face Account
- Go to https://huggingface.co and sign up (free)

### 1b. Create a New Space
- Go to https://huggingface.co/new-space
- **Space name**: `urdu-ocr` (or any name you like)
- **SDK**: Select **Docker**
- **Hardware**: **CPU basic** (free)
- Click **Create Space**

### 1c. Upload Backend Files
Upload these files from `ocr-backend/` folder to your Space:

```
server.py              → server.py
requirements-hf.txt   → requirements.txt  (rename!)
Dockerfile             → Dockerfile
README-HF.md          → README.md  (rename!)
```

You can upload via the Hugging Face web UI (Files tab → Upload) or use git:

```bash
# Clone your new space
git clone https://huggingface.co/spaces/YOUR_USERNAME/urdu-ocr
cd urdu-ocr

# Copy files
cp /path/to/ocr-backend/server.py .
cp /path/to/ocr-backend/requirements-hf.txt requirements.txt
cp /path/to/ocr-backend/Dockerfile .
cp /path/to/ocr-backend/README-HF.md README.md

# Push
git add -A
git commit -m "Deploy OCR backend"
git push
```

### 1d. Set Google Vision API Key (Optional)
In your Space → Settings → **Repository secrets**:
- Add secret: `GOOGLE_VISION_API_KEY` = your API key

### 1e. Wait for Build
The first build takes ~5-10 minutes (downloads EasyOCR models).
Your backend URL will be: `https://YOUR_USERNAME-urdu-ocr.hf.space`

Test it: `https://YOUR_USERNAME-urdu-ocr.hf.space/health`

---

## Step 2: Deploy Frontend to Vercel (FREE)

### 2a. Push Code to GitHub
```bash
cd donation-book-scanner
git init
git add -A
git commit -m "Initial commit"
# Create a repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/donation-book-scanner.git
git push -u origin main
```

### 2b. Deploy on Vercel
- Go to https://vercel.com and sign up with GitHub (free)
- Click **Add New → Project**
- Import your `donation-book-scanner` repo
- **Framework Preset**: Create React App
- **Environment Variables**: Add:
  - `REACT_APP_OCR_BACKEND_URL` = `https://YOUR_USERNAME-urdu-ocr.hf.space`
- Click **Deploy**

Your app will be live at: `https://donation-book-scanner.vercel.app`

---

## Local Development

For local dev, run the backend with port 7860:
```bash
cd ocr-backend
PORT=7860 python server.py
```

Frontend (in another terminal):
```bash
cd donation-book-scanner
npm start
```

The frontend defaults to `http://localhost:7860` when no env var is set.

---

## Notes
- **HF Spaces free tier**: 2 vCPU, 16GB RAM. Sleeps after ~15 min of inactivity. First request after sleep takes ~2-3 min (cold start).
- **Vercel free tier**: Unlimited deploys, custom domain, auto-HTTPS.
- **Google Vision API**: 1,000 free OCR/month. Without it, EasyOCR is used (less accurate for handwritten Urdu).
