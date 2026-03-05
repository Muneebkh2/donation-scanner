"""
Urdu OCR Backend Server
Uses Google Cloud Vision API (primary) + EasyOCR (fallback) for Urdu donation receipt text extraction.
Extracts 4 key label-value pairs:
  - نمبر شمار (receipt number)
  - تاریخ (date)
  - محترم جناب (donor name)
  - مبلغ ہندسوں میں (amount in numbers)
"""

import os
import io
import re
import base64
import json
import hashlib
from datetime import datetime
from dotenv import load_dotenv
import requests as http_requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image, ImageEnhance, ImageFilter
import easyocr
import numpy as np

# Load .env file
load_dotenv()

app = Flask(__name__)
CORS(app)

# Training data directory
TRAINING_DATA_DIR = os.path.join(os.path.dirname(__file__), 'training_data')
TRAINING_IMAGES_DIR = os.path.join(TRAINING_DATA_DIR, 'images')
TRAINING_LABELS_FILE = os.path.join(TRAINING_DATA_DIR, 'labels.jsonl')
os.makedirs(TRAINING_IMAGES_DIR, exist_ok=True)

# Google Cloud Vision API key (set via env var or passed in request)
GOOGLE_API_KEY = os.environ.get('GOOGLE_VISION_API_KEY', '')

# Initialize EasyOCR reader with Urdu + English + Arabic (fallback)
print("Loading EasyOCR models for Urdu, Arabic, English...")
reader = easyocr.Reader(['ur', 'ar', 'en'], gpu=False)
print("EasyOCR models loaded successfully!")

if GOOGLE_API_KEY:
    print(f"Google Vision API key loaded (length: {len(GOOGLE_API_KEY)})")
else:
    print("No Google Vision API key set. Set GOOGLE_VISION_API_KEY env var or pass api_key in request.")


def decode_base64_image(base64_string):
    """Decode base64 image string to PIL Image"""
    if ',' in base64_string:
        base64_string = base64_string.split(',')[1]
    image_bytes = base64.b64decode(base64_string)
    image = Image.open(io.BytesIO(image_bytes))
    return image


def get_base64_content(base64_string):
    """Get raw base64 content without data URL prefix"""
    if ',' in base64_string:
        return base64_string.split(',')[1]
    return base64_string


def preprocess_image(image):
    """Enhance image for better OCR on handwritten + printed text"""
    if image.mode != 'RGB':
        image = image.convert('RGB')
    
    w, h = image.size
    if w < 1000:
        scale = 1500 / w
        image = image.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    
    enhancer = ImageEnhance.Contrast(image)
    image = enhancer.enhance(1.5)
    
    enhancer = ImageEnhance.Sharpness(image)
    image = enhancer.enhance(2.0)
    
    return image


# ============================================================
# Google Cloud Vision API OCR
# ============================================================

def ocr_with_google_vision(base64_image, api_key):
    """Extract text using Google Cloud Vision API - best for handwritten Urdu"""
    url = f'https://vision.googleapis.com/v1/images:annotate?key={api_key}'
    
    body = {
        "requests": [{
            "image": {"content": base64_image},
            "features": [{"type": "DOCUMENT_TEXT_DETECTION", "maxResults": 1}],
            "imageContext": {"languageHints": ["ur", "ar", "en"]}
        }]
    }
    
    print("Calling Google Cloud Vision API...")
    response = http_requests.post(url, json=body, timeout=30)
    
    if response.status_code != 200:
        error_msg = response.json().get('error', {}).get('message', f'HTTP {response.status_code}')
        print(f"Google Vision API error: {error_msg}")
        return None
    
    data = response.json()
    annotations = data.get('responses', [{}])[0]
    
    if 'error' in annotations:
        print(f"Google Vision API annotation error: {annotations['error']['message']}")
        return None
    
    # Get full text from DOCUMENT_TEXT_DETECTION
    full_text_annotation = annotations.get('fullTextAnnotation', {})
    text = full_text_annotation.get('text', '')
    
    if not text:
        # Fallback to textAnnotations
        text_annotations = annotations.get('textAnnotations', [])
        if text_annotations:
            text = text_annotations[0].get('description', '')
    
    confidence = full_text_annotation.get('pages', [{}])[0].get('confidence', 0.9) if full_text_annotation else 0
    
    print(f"Google Vision result ({len(text)} chars): {text[:300]}...")
    return {'text': text, 'confidence': confidence}


def group_text_into_lines(results, y_threshold=30):
    """
    Group OCR results into lines based on vertical position (y-coordinate).
    Results on a similar y-position are considered to be on the same line.
    Within each line, sort by x-position (right-to-left for Urdu).
    """
    if not results:
        return []
    
    # Extract (bbox, text, confidence) with center y
    items = []
    for bbox, text, confidence in results:
        # bbox is [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
        center_y = (bbox[0][1] + bbox[2][1]) / 2
        center_x = (bbox[0][0] + bbox[2][0]) / 2
        items.append({
            'text': text,
            'confidence': confidence,
            'center_y': center_y,
            'center_x': center_x,
            'bbox': bbox
        })
    
    # Sort by vertical position
    items.sort(key=lambda x: x['center_y'])
    
    # Group into lines
    lines = []
    current_line = [items[0]]
    
    for item in items[1:]:
        if abs(item['center_y'] - current_line[-1]['center_y']) < y_threshold:
            current_line.append(item)
        else:
            lines.append(current_line)
            current_line = [item]
    lines.append(current_line)
    
    # Sort each line by x-position (left to right)
    for line in lines:
        line.sort(key=lambda x: x['center_x'])
    
    return lines


def extract_donation_fields(lines):
    """
    Extract the 4 key donation receipt fields by matching printed labels
    to their handwritten values based on spatial proximity.
    
    Labels (printed):
      - نمبر شمار / نمبر (receipt number)
      - تاریخ (date)
      - محترم جناب (donor name)
      - مبلغ ہندسوں میں (amount)
    """
    extracted = {
        'receipt_number': None,
        'date': None,
        'donor_name': None,
        'amount': None,
    }
    
    # Build full text lines for matching
    full_lines = []
    for line in lines:
        line_text = ' '.join([item['text'] for item in line])
        full_lines.append(line_text)
        print(f"  Line: {line_text}")
    
    full_text = '\n'.join(full_lines)
    
    # --- Extract نمبر شمار (Receipt Number) ---
    for line_text in full_lines:
        if 'نمبر' in line_text or 'شمار' in line_text:
            numbers = re.findall(r'\d+', line_text)
            if numbers:
                extracted['receipt_number'] = numbers[0]
                print(f"  ✓ Receipt number: {extracted['receipt_number']}")
                break
    
    # --- Extract تاریخ (Date) ---
    for line_text in full_lines:
        if 'تاریخ' in line_text or 'تارتخ' in line_text or 'تاريخ' in line_text:
            # Look for date pattern on this line
            date_match = re.search(r'(\d{1,2}[/\-\.]\d{1,2}[/\-\.]\d{2,4})', line_text)
            if date_match:
                extracted['date'] = date_match.group(1)
                print(f"  ✓ Date: {extracted['date']}")
                break
    
    # If date not found on label line, search all lines
    if not extracted['date']:
        for line_text in full_lines:
            date_match = re.search(r'(\d{1,2}[/\-\.]\d{1,2}[/\-\.]\d{2,4})', line_text)
            if date_match:
                extracted['date'] = date_match.group(1)
                print(f"  ✓ Date (from scan): {extracted['date']}")
                break
    
    # --- Extract محترم جناب (Donor Name) ---
    for i, line_text in enumerate(full_lines):
        if 'محترم' in line_text or 'جناب' in line_text:
            # The name is the text after محترم جناب on this line
            # Remove the label keywords to get the name
            name = line_text
            for keyword in ['محترم', 'جناب']:
                name = name.replace(keyword, '')
            name = name.strip()
            # Remove numbers and non-letter chars
            name = re.sub(r'\d+', '', name)
            name = re.sub(r'[^\u0600-\u06FF\s]', '', name)
            name = name.strip()
            
            if len(name) > 2:
                extracted['donor_name'] = name
                print(f"  ✓ Donor name: {extracted['donor_name']}")
                break
    
    # --- Extract مبلغ ہندسوں میں (Amount) ---
    for line_text in full_lines:
        if 'مبلغ' in line_text or 'ہندسوں' in line_text or 'ھندسوں' in line_text:
            numbers = re.findall(r'\d+', line_text)
            # Take the largest number (most likely the amount)
            if numbers:
                amounts = [int(n) for n in numbers if int(n) >= 100]
                if amounts:
                    extracted['amount'] = max(amounts)
                    print(f"  ✓ Amount: {extracted['amount']}")
                    break
    
    # Fallback: find any large number as amount
    if not extracted['amount']:
        all_numbers = re.findall(r'\d+', full_text)
        amounts = [int(n) for n in all_numbers if int(n) >= 1000]
        if amounts:
            extracted['amount'] = max(amounts)
            print(f"  ✓ Amount (fallback): {extracted['amount']}")
    
    return extracted, full_text


@app.route('/ocr', methods=['POST'])
def process_ocr():
    """Process a donation receipt image and extract structured data"""
    try:
        data = request.get_json()
        
        if not data or 'image' not in data:
            return jsonify({'error': 'No image data provided'}), 400
        
        # Check for API key (from request body or env var)
        api_key = data.get('api_key', '') or GOOGLE_API_KEY
        
        raw_image_b64 = data['image']
        base64_content = get_base64_content(raw_image_b64)
        
        # Decode image for preprocessing / EasyOCR
        image = decode_base64_image(raw_image_b64)
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        print(f"Processing image: {image.size[0]}x{image.size[1]}")
        
        ocr_text = ''
        ocr_confidence = 0
        method = 'none'
        
        # ---- PRIMARY: Google Cloud Vision API ----
        if api_key:
            print("Trying Google Cloud Vision API (primary)...")
            vision_result = ocr_with_google_vision(base64_content, api_key)
            if vision_result and vision_result['text'].strip():
                ocr_text = vision_result['text']
                ocr_confidence = vision_result['confidence']
                method = 'google_vision'
                print(f"Google Vision succeeded! ({len(ocr_text)} chars)")
            else:
                print("Google Vision returned no text, falling back to EasyOCR")
        else:
            print("No Google Vision API key, using EasyOCR directly")
        
        # ---- FALLBACK: EasyOCR ----
        if not ocr_text.strip():
            print("Running EasyOCR (fallback)...")
            processed = preprocess_image(image)
            img_array = np.array(processed)
            results = reader.readtext(img_array, detail=1, paragraph=False)
            
            if results:
                # Sort by vertical position
                results.sort(key=lambda x: x[0][0][1] if isinstance(x[0], list) else 0)
                ocr_text = '\n'.join([r[1] for r in results])
                ocr_confidence = sum(r[2] for r in results) / len(results)
                method = 'easyocr'
                print(f"EasyOCR result ({len(results)} regions): {ocr_text[:200]}...")
        
        if not ocr_text.strip():
            return jsonify({'error': 'No text could be extracted from the image'}), 400
        
        # ---- EXTRACT DONATION FIELDS FROM OCR TEXT ----
        print(f"\nOCR Text ({method}):\n{ocr_text}\n")
        
        lines = ocr_text.split('\n')
        lines = [l.strip() for l in lines if l.strip()]
        
        extracted = extract_fields_from_text(lines)
        
        print(f"\n=== EXTRACTION RESULTS ===")
        print(f"Receipt #: {extracted['receipt_number']}")
        print(f"Date: {extracted['date']}")
        print(f"Donor: {extracted['donor_name']}")
        print(f"Amount: {extracted['amount']}")
        
        # Build structured text for the frontend parser
        structured_text = ''
        if extracted['receipt_number']:
            structured_text += f"نمبر شمار {extracted['receipt_number']}\n"
        if extracted['date']:
            structured_text += f"تاریخ {extracted['date']}\n"
        if extracted['donor_name']:
            structured_text += f"محترم جناب {extracted['donor_name']}\n"
        if extracted['amount']:
            structured_text += f"مبلغ ہندسوں میں {extracted['amount']}\n"
        
        if not structured_text.strip():
            structured_text = ocr_text
        
        # ---- SAVE TRAINING DATA ----
        sample_id = save_training_sample(image, ocr_text, extracted, method, ocr_confidence)
        
        return jsonify({
            'text': structured_text,
            'raw_text': ocr_text,
            'extracted': extracted,
            'confidence': ocr_confidence,
            'method': method,
            'sample_id': sample_id,
        })
        
    except Exception as e:
        print(f"OCR error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


def extract_fields_from_text(lines):
    """Extract 4 key donation fields from OCR text lines.
    
    Handles cases where:
    - Date may be on a separate line from تاریخ label
    - Date year may be single digit (e.g. 06/02/2 means 06/02/25)
    - Name may be on a separate line before/after محترم جناب label
    - Amount line may have extra characters like 1500/4
    """
    extracted = {
        'receipt_number': None,
        'date': None,
        'donor_name': None,
        'amount': None,
    }
    
    full_text = '\n'.join(lines)
    
    for line in lines:
        print(f"  Line: {line}")
    
    # Date regex: supports 1-4 digit year (handles OCR cutting off digits)
    date_regex = r'(\d{1,2}[/\-\.]\d{1,2}[/\-\.]\d{1,4})'
    
    # --- Extract نمبر شمار (Receipt Number) ---
    for line in lines:
        if 'نمبر' in line or 'شمار' in line:
            numbers = re.findall(r'\d+', line)
            if numbers:
                extracted['receipt_number'] = numbers[0]
                print(f"  ✓ Receipt number: {extracted['receipt_number']}")
                break
    
    # --- Extract تاریخ (Date) ---
    # First: look for date on the same line as تاریخ label
    for i, line in enumerate(lines):
        if 'تاریخ' in line or 'تارتخ' in line or 'تاريخ' in line:
            date_match = re.search(date_regex, line)
            if date_match:
                extracted['date'] = date_match.group(1)
                print(f"  ✓ Date (on label line): {extracted['date']}")
                break
            # Date might be on the NEXT line (OCR split the label and value)
            if i + 1 < len(lines):
                date_match = re.search(date_regex, lines[i + 1])
                if date_match:
                    extracted['date'] = date_match.group(1)
                    print(f"  ✓ Date (next line after label): {extracted['date']}")
                    break
            # Date might be on the PREVIOUS line
            if i - 1 >= 0:
                date_match = re.search(date_regex, lines[i - 1])
                if date_match:
                    extracted['date'] = date_match.group(1)
                    print(f"  ✓ Date (prev line before label): {extracted['date']}")
                    break
    
    # Fallback: search all lines for any date-like pattern
    if not extracted['date']:
        for line in lines:
            date_match = re.search(date_regex, line)
            if date_match:
                extracted['date'] = date_match.group(1)
                print(f"  ✓ Date (scan all lines): {extracted['date']}")
                break
    
    # Fix short year: if year part is 1 digit, it's likely truncated
    if extracted['date']:
        parts = re.split(r'[/\-\.]', extracted['date'])
        if len(parts) == 3 and len(parts[2]) == 1:
            # Single digit year like "2" - likely "25" truncated
            # Keep as-is but log it; frontend will handle
            print(f"  ⚠ Short year detected: {parts[2]}")
    
    # --- Extract محترم جناب (Donor Name) ---
    # The name could be on the same line as محترم جناب, or on an adjacent line
    donor_line_idx = None
    for i, line in enumerate(lines):
        if 'محترم' in line or 'جناب' in line:
            donor_line_idx = i
            break
    
    if donor_line_idx is not None:
        # First try: extract name from the label line itself
        label_line = lines[donor_line_idx]
        name_on_label = label_line
        for keyword in ['محترم', 'جناب']:
            name_on_label = name_on_label.replace(keyword, '')
        name_on_label = re.sub(r'\d+', '', name_on_label)
        name_on_label = re.sub(r'[^\u0600-\u06FF\s]', '', name_on_label)
        name_on_label = name_on_label.strip()
        
        # Check previous line for name with صاحب (common pattern)
        name_prev_line = ''
        if donor_line_idx > 0:
            prev = lines[donor_line_idx - 1]
            prev_clean = re.sub(r'\d+', '', prev)
            prev_clean = re.sub(r'[^\u0600-\u06FF\s]', '', prev_clean)
            prev_clean = prev_clean.strip()
            if 'صاحب' in prev_clean and len(prev_clean) > 3:
                name_prev_line = prev_clean
        
        # Check next line for name with صاحب
        name_next_line = ''
        if donor_line_idx + 1 < len(lines):
            nxt = lines[donor_line_idx + 1]
            nxt_clean = re.sub(r'\d+', '', nxt)
            nxt_clean = re.sub(r'[^\u0600-\u06FF\s]', '', nxt_clean)
            nxt_clean = nxt_clean.strip()
            if 'صاحب' in nxt_clean and len(nxt_clean) > 3:
                name_next_line = nxt_clean
        
        # Pick the best name: prefer one with صاحب, then longest
        candidates = []
        if name_prev_line:
            candidates.append(('prev', name_prev_line))
        if name_on_label and len(name_on_label) > 2:
            candidates.append(('label', name_on_label))
        if name_next_line:
            candidates.append(('next', name_next_line))
        
        # Prefer candidates with صاحب
        sahib_candidates = [(src, n) for src, n in candidates if 'صاحب' in n]
        if sahib_candidates:
            # Pick the one with صاحب that has the most content
            best = max(sahib_candidates, key=lambda x: len(x[1]))
            extracted['donor_name'] = best[1]
            print(f"  ✓ Donor name ({best[0]} line, has صاحب): {extracted['donor_name']}")
        elif candidates:
            best = max(candidates, key=lambda x: len(x[1]))
            extracted['donor_name'] = best[1]
            print(f"  ✓ Donor name ({best[0]} line): {extracted['donor_name']}")
    
    # --- Extract مبلغ ہندسوں میں (Amount) ---
    for line in lines:
        if 'مبلغ' in line or 'ہندسوں' in line or 'ھندسوں' in line or 'میلان' in line:
            # Extract numbers, handling cases like "1500/4" -> take 1500
            numbers = re.findall(r'\d+', line)
            if numbers:
                amounts = [int(n) for n in numbers if int(n) >= 100]
                if amounts:
                    extracted['amount'] = max(amounts)
                    print(f"  ✓ Amount: {extracted['amount']}")
                    break
    
    # Fallback: find any large number as amount
    if not extracted['amount']:
        all_numbers = re.findall(r'\d+', full_text)
        amounts = [int(n) for n in all_numbers if int(n) >= 1000]
        if amounts:
            extracted['amount'] = max(amounts)
            print(f"  ✓ Amount (fallback): {extracted['amount']}")
    
    return extracted


# ============================================================
# Training Data Collection
# ============================================================

def save_training_sample(image, ocr_text, extracted, method, confidence):
    """Save image + OCR result as a training sample for future model training"""
    try:
        # Create unique ID from image content hash
        img_bytes = io.BytesIO()
        image.save(img_bytes, format='PNG')
        img_hash = hashlib.md5(img_bytes.getvalue()).hexdigest()[:12]
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        sample_id = f"{timestamp}_{img_hash}"
        
        # Save image
        img_path = os.path.join(TRAINING_IMAGES_DIR, f"{sample_id}.png")
        image.save(img_path, format='PNG')
        
        # Save label data as JSONL (one JSON per line)
        label = {
            'id': sample_id,
            'image': f"images/{sample_id}.png",
            'timestamp': datetime.now().isoformat(),
            'method': method,
            'confidence': confidence,
            'raw_text': ocr_text,
            'extracted': extracted,
            'corrected': None,  # User can correct later
        }
        
        with open(TRAINING_LABELS_FILE, 'a', encoding='utf-8') as f:
            f.write(json.dumps(label, ensure_ascii=False) + '\n')
        
        # Count total samples
        total = sum(1 for _ in open(TRAINING_LABELS_FILE, 'r', encoding='utf-8'))
        print(f"  💾 Training sample saved: {sample_id} (total: {total})")
        
        return sample_id
    except Exception as e:
        print(f"  ⚠ Failed to save training sample: {e}")
        return None


@app.route('/training-stats', methods=['GET'])
def training_stats():
    """Get training dataset statistics"""
    try:
        total_samples = 0
        corrected_samples = 0
        methods = {}
        
        if os.path.exists(TRAINING_LABELS_FILE):
            with open(TRAINING_LABELS_FILE, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    sample = json.loads(line)
                    total_samples += 1
                    if sample.get('corrected'):
                        corrected_samples += 1
                    m = sample.get('method', 'unknown')
                    methods[m] = methods.get(m, 0) + 1
        
        return jsonify({
            'total_samples': total_samples,
            'corrected_samples': corrected_samples,
            'methods': methods,
            'ready_for_training': total_samples >= 50,
            'recommendation': (
                'Need at least 50 samples to start training. Keep scanning!'
                if total_samples < 50 else
                f'You have {total_samples} samples! Ready to fine-tune a model.'
            )
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/training-data/correct', methods=['POST'])
def correct_training_sample():
    """Submit a correction for a training sample (improves future model quality)"""
    try:
        data = request.get_json()
        sample_id = data.get('sample_id')
        corrected = data.get('corrected')  # {receipt_number, date, donor_name, amount}
        
        if not sample_id or not corrected:
            return jsonify({'error': 'sample_id and corrected fields required'}), 400
        
        if not os.path.exists(TRAINING_LABELS_FILE):
            return jsonify({'error': 'No training data found'}), 404
        
        # Read all samples, update the matching one
        updated = False
        lines = []
        with open(TRAINING_LABELS_FILE, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                sample = json.loads(line)
                if sample['id'] == sample_id:
                    sample['corrected'] = corrected
                    updated = True
                lines.append(json.dumps(sample, ensure_ascii=False))
        
        if updated:
            with open(TRAINING_LABELS_FILE, 'w', encoding='utf-8') as f:
                f.write('\n'.join(lines) + '\n')
            print(f"  ✏️ Training sample corrected: {sample_id}")
            return jsonify({'status': 'corrected', 'sample_id': sample_id})
        else:
            return jsonify({'error': f'Sample {sample_id} not found'}), 404
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    total_samples = 0
    if os.path.exists(TRAINING_LABELS_FILE):
        total_samples = sum(1 for _ in open(TRAINING_LABELS_FILE, 'r', encoding='utf-8'))
    
    return jsonify({
        'status': 'ok',
        'easyocr': True,
        'google_vision': bool(GOOGLE_API_KEY),
        'languages': ['ur', 'ar', 'en'],
        'training_samples': total_samples,
    })


if __name__ == '__main__':
    # Default 7860 for consistency with frontend, override with PORT env var if needed
    port = int(os.environ.get('PORT', 7860))
    print(f"Starting Urdu OCR server on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=False)
