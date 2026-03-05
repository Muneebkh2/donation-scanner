import React, { useState, useEffect } from 'react';
import { Loader2, AlertCircle, Server, CheckCircle, Edit3 } from 'lucide-react';
import { ParsedData } from '../types';
import { DataParser } from '../utils/dataParser';
import { OCR_BACKEND_URL } from '../config';

interface ExtractedFields {
  receipt_number: string;
  date: string;
  donor_name: string;
  amount: string;
}

interface OCRProcessorProps {
  imageData: string;
  onOCRComplete: (parsedData: ParsedData) => void;
}

export const OCRProcessor: React.FC<OCRProcessorProps> = ({ imageData, onOCRComplete }) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);

  // Review step state
  const [showReview, setShowReview] = useState(false);
  const [reviewFields, setReviewFields] = useState<ExtractedFields>({
    receipt_number: '', date: '', donor_name: '', amount: '',
  });
  const [originalFields, setOriginalFields] = useState<ExtractedFields | null>(null);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [rawText, setRawText] = useState('');
  const [method, setMethod] = useState('');

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch(`${OCR_BACKEND_URL}/health`);
        setBackendAvailable(response.ok);
      } catch {
        setBackendAvailable(false);
      }
    };
    checkBackend();
  }, []);

  const parseDate = (dateStr: string): string => {
    if (!dateStr) return new Date().toISOString().split('T')[0];
    const parts = dateStr.split(/[/\-.]/);
    if (parts.length === 3) {
      let [p1, p2, p3] = parts;
      let day = p1, month = p2, year = p3;
      if (year.length === 1) year = '20' + year + '5';
      else if (year.length === 2) year = parseInt(year) < 50 ? '20' + year : '19' + year;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    return new Date().toISOString().split('T')[0];
  };

  const processWithBackend = async () => {
    if (!backendAvailable) {
      setError('OCR backend is not available. Please check if the server is running.');
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProgress(0);
    setStatus('Connecting to OCR backend...');

    try {
      setProgress(30);
      setStatus('Processing image with OCR...');

      const ocrResponse = await fetch(`${OCR_BACKEND_URL}/ocr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData }),
      });

      if (!ocrResponse.ok) {
        throw new Error(`OCR request failed: ${ocrResponse.status}`);
      }

      const result = await ocrResponse.json();
      setProgress(80);
      setStatus('Parsing extracted data...');

      if (!result.text?.trim() && !result.extracted) {
        throw new Error('No text could be extracted from the image');
      }

      setProgress(100);
      setRawText(result.text || '');
      setConfidence((result.confidence || 0) * 100);
      setMethod(result.method || '');
      setSampleId(result.sample_id || null);

      // If we have extracted fields, show review step
      if (result.extracted) {
        setReviewFields({
          receipt_number: result.extracted.receipt_number || '',
          date: result.extracted.date || '',
          donor_name: result.extracted.donor_name || '',
          amount: result.extracted.amount || '',
        });
        setOriginalFields({
          receipt_number: result.extracted.receipt_number || '',
          date: result.extracted.date || '',
          donor_name: result.extracted.donor_name || '',
          amount: result.extracted.amount || '',
        });
        setShowReview(true);
        setStatus('Review and confirm extracted data');
      } else {
        // Fallback to text parsing
        const parsedData: ParsedData = DataParser.parseTextToRecords(result.text);
        if (parsedData.records.length > 0) {
          onOCRComplete(parsedData);
        } else {
          throw new Error('Could not parse any donation records from the extracted text');
        }
      }
    } catch (error: any) {
      console.error('OCR processing error:', error);
      setError(error.message || 'Failed to process image');
    } finally {
      setIsProcessing(false);
      setProgress(0);
      setStatus('');
    }
  };

  const handleConfirmReview = async () => {
    try {
      // Send corrections to backend if fields were changed
      if (originalFields && sampleId) {
        const hasChanges = Object.keys(reviewFields).some(
          key => reviewFields[key as keyof ExtractedFields] !== originalFields[key as keyof ExtractedFields]
        );

        if (hasChanges) {
          await fetch(`${OCR_BACKEND_URL}/training-data/correct`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sample_id: sampleId,
              corrections: reviewFields,
            }),
          });
        }
      }

      // Create record from reviewed fields
      const record = {
        id: Date.now().toString(),
        date: parseDate(reviewFields.date),
        description: `Donation from ${reviewFields.donor_name}`,
        type: 'income' as const,
        amount: parseFloat(reviewFields.amount) || 0,
        category_id: 1,
        attachment_url: imageData,
        created_by: 1,
        receipt_number: reviewFields.receipt_number,
      };

      const parsedData: ParsedData = {
        records: [record],
        confidence: confidence / 100,
        rawText: rawText,
      };

      onOCRComplete(parsedData);
      setShowReview(false);
    } catch (error) {
      console.error('Error saving corrections:', error);
      // Continue anyway
      const record = {
        id: Date.now().toString(),
        date: parseDate(reviewFields.date),
        description: `Donation from ${reviewFields.donor_name}`,
        type: 'income' as const,
        amount: parseFloat(reviewFields.amount) || 0,
        category_id: 1,
        attachment_url: imageData,
        created_by: 1,
        receipt_number: reviewFields.receipt_number,
      };

      const parsedData: ParsedData = {
        records: [record],
        confidence: confidence / 100,
        rawText: rawText,
      };

      onOCRComplete(parsedData);
      setShowReview(false);
    }
  };

  const updateReviewField = (field: keyof ExtractedFields, value: string) => {
    setReviewFields(prev => ({ ...prev, [field]: value }));
  };

  if (showReview) {
    return (
      <div className="w-full max-w-2xl mx-auto p-6">
        <div className="bg-white rounded-xl shadow-lg border border-gray-100">
          <div className="p-6 border-b border-gray-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-full p-2">
                <Edit3 className="text-white" size={20} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Review Extracted Data</h3>
                <p className="text-sm text-gray-600">
                  Confidence: {confidence.toFixed(1)}% • Method: {method}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Receipt Number (نمبر شمار)
              </label>
              <input
                type="text"
                value={reviewFields.receipt_number}
                onChange={(e) => updateReviewField('receipt_number', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Enter receipt number"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date (تاریخ)
              </label>
              <input
                type="text"
                value={reviewFields.date}
                onChange={(e) => updateReviewField('date', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="DD/MM/YYYY"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Donor Name (نام)
              </label>
              <input
                type="text"
                value={reviewFields.donor_name}
                onChange={(e) => updateReviewField('donor_name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Enter donor name"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Amount (رقم)
              </label>
              <input
                type="text"
                value={reviewFields.amount}
                onChange={(e) => updateReviewField('amount', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Enter amount"
              />
            </div>
          </div>

          <div className="p-6 border-t border-gray-100 flex gap-3">
            <button
              onClick={() => setShowReview(false)}
              className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirmReview}
              className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 flex items-center justify-center gap-2"
            >
              <CheckCircle size={16} />
              Confirm & Save
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto p-6">
      <div className="bg-white rounded-xl shadow-lg border border-gray-100">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-full p-2">
                <Server className="text-white" size={20} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">OCR Processing</h3>
                <p className="text-sm text-gray-600">Extract data from receipt image</p>
              </div>
            </div>
            
            {backendAvailable === false && (
              <div className="flex items-center gap-2 text-red-600 bg-red-50 px-3 py-1 rounded-full">
                <AlertCircle size={16} />
                <span className="text-sm font-medium">Backend Offline</span>
              </div>
            )}
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-center gap-2 text-red-800">
                <AlertCircle size={16} />
                <span className="font-medium">Error</span>
              </div>
              <p className="text-red-700 text-sm mt-1">{error}</p>
            </div>
          )}

          {isProcessing && (
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-3">
                <Loader2 className="animate-spin text-blue-600" size={20} />
                <span className="text-gray-700 font-medium">{status}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-gradient-to-r from-blue-500 to-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <button
            onClick={processWithBackend}
            disabled={isProcessing || !backendAvailable}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-6 py-3 rounded-lg hover:from-blue-700 hover:to-blue-800 disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 disabled:transform-none"
          >
            {isProcessing ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Processing...
              </>
            ) : (
              <>
                <Server size={20} />
                Process with OCR
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
