// Google Cloud Vision API OCR Service for Urdu text extraction

const VISION_API_URL = 'https://vision.googleapis.com/v1/images:annotate';

export interface VisionOCRResult {
  text: string;
  confidence: number;
  error?: string;
}

/**
 * Extract text from an image using Google Cloud Vision API
 * Supports Urdu, Arabic, and English text detection
 */
export async function extractTextWithVision(
  imageData: string,
  apiKey: string
): Promise<VisionOCRResult> {
  try {
    // Remove the data URL prefix to get raw base64
    const base64Image = imageData.replace(/^data:image\/[a-z]+;base64,/, '');

    const requestBody = {
      requests: [
        {
          image: {
            content: base64Image,
          },
          features: [
            {
              type: 'DOCUMENT_TEXT_DETECTION', // Better for handwritten + printed text
              maxResults: 1,
            },
          ],
          imageContext: {
            languageHints: ['ur', 'ar', 'en'], // Urdu, Arabic, English
          },
        },
      ],
    };

    console.log('Sending request to Google Cloud Vision API...');

    const response = await fetch(`${VISION_API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Google Vision API error:', errorData);
      throw new Error(
        errorData.error?.message || `API request failed with status ${response.status}`
      );
    }

    const data = await response.json();
    console.log('Google Vision API response:', data);

    const annotations = data.responses?.[0];

    if (annotations?.error) {
      throw new Error(annotations.error.message);
    }

    // Get full text annotation (best for multi-language documents)
    const fullTextAnnotation = annotations?.fullTextAnnotation;
    if (fullTextAnnotation) {
      const text = fullTextAnnotation.text || '';
      const confidence = fullTextAnnotation.pages?.[0]?.confidence || 0;
      console.log('Extracted Urdu text:', text);
      console.log('Confidence:', confidence);
      return { text, confidence };
    }

    // Fallback to simple text annotations
    const textAnnotations = annotations?.textAnnotations;
    if (textAnnotations && textAnnotations.length > 0) {
      const text = textAnnotations[0].description || '';
      console.log('Extracted text (fallback):', text);
      return { text, confidence: 0.8 };
    }

    return { text: '', confidence: 0, error: 'No text found in image' };
  } catch (error: any) {
    console.error('Vision OCR error:', error);
    return {
      text: '',
      confidence: 0,
      error: error.message || 'Failed to process image with Google Vision API',
    };
  }
}

/**
 * Validate the Google Cloud Vision API key
 */
export async function validateApiKey(apiKey: string): Promise<boolean> {
  if (!apiKey || apiKey.trim().length < 10) {
    return false;
  }
  // Simple validation - actual validation happens on first API call
  return true;
}
