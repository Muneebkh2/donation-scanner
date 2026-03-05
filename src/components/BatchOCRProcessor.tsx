import React, { useState, useEffect } from 'react';
import { Loader2, CheckCircle, Image as ImageIcon, XCircle, SkipForward, Edit3, Save } from 'lucide-react';
import { DonationRecord, ParsedData } from '../types';
import { OCR_BACKEND_URL } from '../config';

interface EditableFields {
  receipt_number: string;
  date: string;
  donor_name: string;
  amount: string;
}

interface ImageResult {
  status: 'pending' | 'processing' | 'done' | 'duplicate' | 'error';
  fields: EditableFields;
  originalFields: EditableFields;
  error?: string;
  sample_id?: string;
  confidence?: number;
  rawText?: string;
}

interface BatchOCRProcessorProps {
  imageDatas: string[];
  existingRecords: DonationRecord[];
  onBatchComplete: (allParsedData: ParsedData[]) => void;
}

export const BatchOCRProcessor: React.FC<BatchOCRProcessorProps> = ({
  imageDatas,
  existingRecords,
  onBatchComplete,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrDone, setOcrDone] = useState(false);
  const [imageResults, setImageResults] = useState<ImageResult[]>(
    imageDatas.map(() => ({
      status: 'pending',
      fields: { receipt_number: '', date: '', donor_name: '', amount: '' },
      originalFields: { receipt_number: '', date: '', donor_name: '', amount: '' },
    }))
  );
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${OCR_BACKEND_URL}/health`);
        setBackendAvailable(res.ok);
      } catch {
        setBackendAvailable(false);
      }
    };
    check();
  }, []);

  const getExistingReceiptNumbers = (): Set<string> => {
    const nums = new Set<string>();
    existingRecords.forEach((r) => {
      if (r.receipt_number) nums.add(r.receipt_number);
    });
    return nums;
  };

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
    return dateStr;
  };

  const processImages = async () => {
    setIsProcessing(true);
    setOcrDone(false);
    const existingNums = getExistingReceiptNumbers();
    const newNums = new Set<string>();

    const updatedResults: ImageResult[] = imageDatas.map(() => ({
      status: 'pending' as const,
      fields: { receipt_number: '', date: '', donor_name: '', amount: '' },
      originalFields: { receipt_number: '', date: '', donor_name: '', amount: '' },
    }));
    setImageResults([...updatedResults]);

    for (let i = 0; i < imageDatas.length; i++) {
      updatedResults[i] = { ...updatedResults[i], status: 'processing' };
      setImageResults([...updatedResults]);

      try {
        const response = await fetch(`${OCR_BACKEND_URL}/ocr`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: imageDatas[i] }),
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || `Server error: ${response.status}`);
        }

        const result = await response.json();
        const ext = result.extracted || {};
        const fields: EditableFields = {
          receipt_number: ext.receipt_number || '',
          date: ext.date || '',
          donor_name: ext.donor_name || '',
          amount: String(ext.amount || ''),
        };

        // Check for duplicate receipt number
        const receiptNum = ext.receipt_number;
        if (receiptNum && (existingNums.has(receiptNum) || newNums.has(receiptNum))) {
          updatedResults[i] = {
            status: 'duplicate',
            fields,
            originalFields: { ...fields },
            sample_id: result.sample_id,
            confidence: result.confidence,
            rawText: result.text,
          };
          setImageResults([...updatedResults]);
          continue;
        }

        if (receiptNum) newNums.add(receiptNum);

        updatedResults[i] = {
          status: 'done',
          fields,
          originalFields: { ...fields },
          sample_id: result.sample_id,
          confidence: result.confidence,
          rawText: result.text,
        };
        setImageResults([...updatedResults]);

      } catch (err: any) {
        updatedResults[i] = {
          ...updatedResults[i],
          status: 'error',
          error: err.message || 'OCR failed',
        };
        setImageResults([...updatedResults]);
      }
    }

    setIsProcessing(false);
    setOcrDone(true);
  };

  const updateField = (idx: number, field: keyof EditableFields, value: string) => {
    setImageResults((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], fields: { ...updated[idx].fields, [field]: value } };
      return updated;
    });
  };

  const handleConfirmAll = async () => {
    const allParsedData: ParsedData[] = [];
    const existingNums = getExistingReceiptNumbers();
    const batchNums = new Set<string>();

    for (let i = 0; i < imageResults.length; i++) {
      const r = imageResults[i];
      if (r.status === 'error') continue;

      const fields = r.fields;
      // Re-check duplicates after user edits
      if (fields.receipt_number && (existingNums.has(fields.receipt_number) || batchNums.has(fields.receipt_number))) {
        continue; // skip duplicates
      }
      if (fields.receipt_number) batchNums.add(fields.receipt_number);

      const date = parseDate(fields.date);
      const record: DonationRecord = {
        id: `donation-${Date.now()}-${i}`,
        receipt_number: fields.receipt_number || undefined,
        date,
        description: fields.donor_name || 'Unknown',
        type: 'income',
        amount: parseFloat(fields.amount) || 0,
        category_id: 1,
        created_by: 1,
      };

      allParsedData.push({
        records: [record],
        confidence: (r.confidence || 0.8) * 100,
        rawText: r.rawText || '',
      });

      // Send corrections to training data if edited
      if (r.sample_id) {
        const changed =
          fields.receipt_number !== r.originalFields.receipt_number ||
          fields.date !== r.originalFields.date ||
          fields.donor_name !== r.originalFields.donor_name ||
          fields.amount !== r.originalFields.amount;

        if (changed) {
          try {
            await fetch(`${OCR_BACKEND_URL}/training-data/correct`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sample_id: r.sample_id,
                corrected: {
                  receipt_number: fields.receipt_number,
                  date: fields.date,
                  donor_name: fields.donor_name,
                  amount: parseFloat(fields.amount) || 0,
                },
              }),
            });
          } catch (e) {
            console.warn('Failed to save correction:', e);
          }
        }
      }
    }

    onBatchComplete(allParsedData);
  };

  const doneCount = imageResults.filter((r) => r.status === 'done').length;
  const dupCount = imageResults.filter((r) => r.status === 'duplicate').length;
  const errCount = imageResults.filter((r) => r.status === 'error').length;
  const processedCount = doneCount + dupCount + errCount;
  const progress = imageDatas.length > 0 ? Math.round((processedCount / imageDatas.length) * 100) : 0;

  // ===== START BUTTON =====
  if (!isProcessing && !ocrDone) {
    return (
      <div className="w-full max-w-2xl mx-auto">
        <button
          onClick={processImages}
          disabled={!backendAvailable}
          className={`w-full px-6 py-3 rounded-lg transition-colors flex items-center justify-center gap-2 text-base font-medium ${
            backendAvailable
              ? 'bg-purple-600 text-white hover:bg-purple-700'
              : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          <ImageIcon size={20} />
          Process {imageDatas.length} Image{imageDatas.length > 1 ? 's' : ''} with Urdu OCR
        </button>
        {backendAvailable === false && (
          <p className="text-red-500 text-xs text-center mt-2">
            OCR Backend not running. <code className="bg-gray-100 px-1 rounded">cd ocr-backend && python server.py</code>
          </p>
        )}
      </div>
    );
  }

  // ===== PROCESSING + REVIEW =====
  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {/* Progress header */}
        <div className="p-4 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-blue-50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-700">
              {ocrDone ? 'Review & Correct Results' : `Processing ${processedCount}/${imageDatas.length}`}
            </span>
            {!ocrDone && <span className="text-xs text-gray-500">{progress}%</span>}
          </div>
          {!ocrDone && (
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div className="bg-purple-600 h-2 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
          )}
          {ocrDone && (
            <div className="flex gap-3 text-xs">
              {doneCount > 0 && <span className="text-green-600 font-medium">{doneCount} extracted</span>}
              {dupCount > 0 && <span className="text-yellow-600 font-medium">{dupCount} duplicates</span>}
              {errCount > 0 && <span className="text-red-600 font-medium">{errCount} errors</span>}
              <span className="text-gray-500 ml-auto">Click any row to edit</span>
            </div>
          )}
        </div>

        {/* Per-image results */}
        <div className="divide-y divide-gray-50 max-h-[60vh] overflow-y-auto">
          {imageResults.map((result, idx) => (
            <div key={idx}>
              {/* Summary row */}
              <div
                className={`flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors ${
                  result.status === 'duplicate' ? 'bg-yellow-50' :
                  result.status === 'error' ? 'bg-red-50' :
                  result.status === 'done' ? '' : ''
                }`}
                onClick={() => {
                  if (ocrDone && (result.status === 'done' || result.status === 'duplicate')) {
                    setEditingIdx(editingIdx === idx ? null : idx);
                  }
                }}
              >
                {/* Status icon */}
                <div className="flex-shrink-0">
                  {result.status === 'pending' && (
                    <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">{idx + 1}</div>
                  )}
                  {result.status === 'processing' && <Loader2 size={20} className="text-purple-600 animate-spin" />}
                  {result.status === 'done' && <CheckCircle size={20} className="text-green-600" />}
                  {result.status === 'duplicate' && <SkipForward size={20} className="text-yellow-600" />}
                  {result.status === 'error' && <XCircle size={20} className="text-red-500" />}
                </div>

                {/* Thumbnail */}
                <img src={imageDatas[idx]} alt={`${idx + 1}`} className="w-10 h-10 rounded object-cover border border-gray-200 flex-shrink-0" />

                {/* Info */}
                <div className="flex-1 min-w-0">
                  {result.status === 'pending' && <span className="text-sm text-gray-400">Waiting...</span>}
                  {result.status === 'processing' && <span className="text-sm text-purple-600 font-medium">Processing...</span>}
                  {result.status === 'done' && (
                    <div className="text-sm flex flex-wrap items-center gap-x-1">
                      <span className="font-bold text-purple-700">#{result.fields.receipt_number || '?'}</span>
                      <span className="text-gray-300">|</span>
                      <span className="text-gray-600" dir="rtl">{result.fields.donor_name || '?'}</span>
                      <span className="text-gray-300">|</span>
                      <span className="text-green-700 font-medium">Rs.{result.fields.amount}</span>
                      <span className="text-gray-300">|</span>
                      <span className="text-gray-500">{result.fields.date}</span>
                      {/* Show edited badge */}
                      {(result.fields.receipt_number !== result.originalFields.receipt_number ||
                        result.fields.date !== result.originalFields.date ||
                        result.fields.donor_name !== result.originalFields.donor_name ||
                        result.fields.amount !== result.originalFields.amount) && (
                        <span className="text-xs text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded ml-1">edited</span>
                      )}
                    </div>
                  )}
                  {result.status === 'duplicate' && (
                    <div className="text-sm">
                      <span className="text-yellow-700 font-medium">Duplicate #{result.fields.receipt_number}</span>
                      <span className="text-yellow-600 text-xs ml-2">- will be skipped</span>
                    </div>
                  )}
                  {result.status === 'error' && <span className="text-sm text-red-600">{result.error}</span>}
                </div>

                {/* Edit indicator */}
                {ocrDone && (result.status === 'done' || result.status === 'duplicate') && (
                  <Edit3 size={14} className={`flex-shrink-0 ${editingIdx === idx ? 'text-purple-600' : 'text-gray-300'}`} />
                )}
              </div>

              {/* Expanded edit form */}
              {editingIdx === idx && (result.status === 'done' || result.status === 'duplicate') && (
                <div className="px-4 pb-4 pt-1 bg-gray-50 border-t border-gray-100">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-0.5 block">Receipt #</label>
                      <input
                        type="text"
                        value={result.fields.receipt_number}
                        onChange={(e) => updateField(idx, 'receipt_number', e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm font-bold focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-0.5 block">Date</label>
                      <input
                        type="text"
                        value={result.fields.date}
                        onChange={(e) => updateField(idx, 'date', e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-0.5 block">Donor Name</label>
                      <input
                        type="text"
                        value={result.fields.donor_name}
                        onChange={(e) => updateField(idx, 'donor_name', e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm text-right focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                        dir="rtl"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-0.5 block">Amount (Rs.)</label>
                      <input
                        type="number"
                        value={result.fields.amount}
                        onChange={(e) => updateField(idx, 'amount', e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm font-bold focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Confirm button */}
        {ocrDone && (
          <div className="p-4 border-t border-gray-100 bg-white">
            <button
              onClick={handleConfirmAll}
              className="w-full bg-green-600 text-white px-4 py-2.5 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2 font-medium"
            >
              <Save size={18} />
              Confirm & Save {doneCount} Record{doneCount !== 1 ? 's' : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
