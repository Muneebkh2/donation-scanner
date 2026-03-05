import React, { useState, useEffect } from 'react';
import { CameraCapture } from './components/CameraCapture';
import { OCRProcessor } from './components/OCRProcessor';
import { BatchOCRProcessor } from './components/BatchOCRProcessor';
import { DataTable } from './components/DataTable';
import { LoginModal } from './components/LoginModal';
import { DonationRecord, ParsedData } from './types';
import { StorageService } from './utils/storage';
import { ApiService } from './services/api';
import { Camera, FileText, RotateCcw, Database, Trash2, Eye, EyeOff, AlertCircle, LogIn, LogOut } from 'lucide-react';

function App() {
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [multipleImages, setMultipleImages] = useState<string[]>([]);
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [records, setRecords] = useState<DonationRecord[]>([]);
  const [showAllRecords, setShowAllRecords] = useState(true); // Default to showing records
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Load records from localStorage on mount and check login status
  useEffect(() => {
    const savedRecords = StorageService.loadRecords();
    setRecords(savedRecords);
    setIsLoggedIn(ApiService.isAuthenticated());
    console.log('Loaded records from storage:', savedRecords);
  }, []);

  // Save records to localStorage whenever they change
  useEffect(() => {
    if (records.length > 0) {
      StorageService.saveRecords(records);
      console.log('Saved records to storage:', records);
    }
  }, [records]);

  const handleImageCapture = (imageData: string) => {
    console.log('Single image captured');
    setCurrentImage(imageData);
    setParsedData(null);
    setMultipleImages([]);
    setDuplicateWarning(null);
  };

  const handleMultipleImagesCapture = (imageDatas: string[]) => {
    console.log('Multiple images captured:', imageDatas.length);
    setMultipleImages(imageDatas);
    setCurrentImage(null);
    setParsedData(null);
    setDuplicateWarning(null);
  };

  const handleOCRComplete = (data: ParsedData) => {
    console.log('OCR completed with data:', data);
    
    // Check for duplicate receipt numbers
    const existingNums = new Set(records.filter(r => r.receipt_number).map(r => r.receipt_number));
    const filteredRecords = data.records.filter(r => {
      if (r.receipt_number && existingNums.has(r.receipt_number)) {
        console.log(`Duplicate receipt #${r.receipt_number} - skipped`);
        setDuplicateWarning(`Receipt #${r.receipt_number} already exists - skipped`);
        return false;
      }
      return true;
    });
    
    const filteredData = { ...data, records: filteredRecords };
    setParsedData(filteredData);
    if (filteredRecords.length > 0) {
      const newRecords = [...records, ...filteredRecords];
      setRecords(newRecords);
      StorageService.saveRecords(newRecords);
      console.log('Added new records:', newRecords);
    }
  };

  const handleBatchOCRComplete = (allParsedData: ParsedData[]) => {
    console.log('Batch OCR completed with data:', allParsedData);
    const allNewRecords = allParsedData.flatMap(data => data.records);
    if (allNewRecords.length > 0) {
      const newRecords = [...records, ...allNewRecords];
      setRecords(newRecords);
      StorageService.saveRecords(newRecords);
      console.log('Added batch records:', newRecords);
    }
    setMultipleImages([]);
    setParsedData(null);
    setCurrentImage(null);
    setShowAllRecords(true); // Auto-show table after batch processing
  };

  const handleRecordsUpdate = (updatedRecords: DonationRecord[]) => {
    setRecords(updatedRecords);
    StorageService.saveRecords(updatedRecords);
  };

  const handleClearAllRecords = () => {
    if (window.confirm('Are you sure you want to delete all records? This cannot be undone.')) {
      setRecords([]);
      StorageService.clearAllRecords();
    }
  };

  const resetProcess = () => {
    setCurrentImage(null);
    setMultipleImages([]);
    setParsedData(null);
  };

  const toggleView = () => {
    setShowAllRecords(!showAllRecords);
  };

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    ApiService.clearAuthToken();
    setIsLoggedIn(false);
  };

  // If not logged in, show login screen
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="max-w-md w-full mx-4">
          <div className="bg-white rounded-xl shadow-2xl p-8 text-center border border-gray-100">
            <div className="mb-8">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <Camera className="text-white" size={32} />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 mb-1">Gulshan Masjid</h1>
              <h2 className="text-lg text-gray-700 mb-1">Donation Book Scanner</h2>
              <p className="text-sm text-gray-500">Digital receipt management system</p>
            </div>
            <p className="text-gray-600 mb-8">Please login to access the donation receipt scanner</p>
            <button
              onClick={() => setShowLoginModal(true)}
              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-6 py-3 rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-medium"
            >
              <LogIn size={20} />
              Login to Continue
            </button>
          </div>
        </div>

        <LoginModal
          isOpen={showLoginModal}
          onClose={() => setShowLoginModal(false)}
          onLoginSuccess={handleLoginSuccess}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50/30">
      {/* Modern header with gradient */}
      <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 shadow-xl sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 backdrop-blur-sm rounded-full p-2">
                <Camera className="text-white" size={24} />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-white">Gulshan Masjid Donation Scanner</h1>
                <p className="text-xs text-blue-100 hidden sm:block">Digital receipt management system</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {/* Login/Logout Button */}
              {isLoggedIn ? (
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-white/30 transition-all duration-200 text-sm font-medium border border-white/20"
                >
                  <LogOut size={16} />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              ) : (
                <button
                  onClick={() => setShowLoginModal(true)}
                  className="flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-white/30 transition-all duration-200 text-sm font-medium border border-white/20"
                >
                  <LogIn size={16} />
                  <span className="hidden sm:inline">Login</span>
                </button>
              )}
              
              {/* Start Over Button */}
              {(currentImage || multipleImages.length > 0) && (
                <button
                  onClick={resetProcess}
                  className="flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg hover:bg-white/30 transition-all duration-200 text-sm font-medium border border-white/20"
                >
                  <RotateCcw size={16} />
                  <span className="hidden sm:inline">Start Over</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Records Summary - Always show if we have records */}
        {records.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-full p-2">
                  <Database className="text-white" size={20} />
                </div>
                <div>
                  <span className="text-gray-900 font-semibold text-base">
                    {records.length} records saved
                  </span>
                  <p className="text-xs text-gray-500">
                    {(StorageService.getStorageSize() / 1024).toFixed(1)} KB used
                  </p>
                </div>
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                <button
                  onClick={toggleView}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-blue-50 text-blue-700 px-4 py-2 rounded-lg hover:bg-blue-100 transition-all duration-200 text-sm font-medium"
                >
                  {showAllRecords ? <EyeOff size={16} /> : <Eye size={16} />}
                  <span>{showAllRecords ? 'Hide' : 'Show'}</span>
                </button>
                <button
                  onClick={handleClearAllRecords}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-red-50 text-red-700 px-4 py-2 rounded-lg hover:bg-red-100 transition-all duration-200 text-sm font-medium"
                >
                  <Trash2 size={16} />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Records Table - Show when we have records and showAllRecords is true */}
        {records.length > 0 && showAllRecords && (
          <DataTable records={records} onRecordsUpdate={handleRecordsUpdate} />
        )}

        {/* Image Processing Section */}
        {!currentImage && !multipleImages.length ? (
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-8 text-center">
            <div className="mb-8">
              <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <FileText className="text-white" size={28} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">
                Upload Donation Book Pages
              </h2>
              <p className="text-gray-500 text-sm max-w-sm mx-auto">
                Take photos or upload images of donation receipts to extract data automatically
              </p>
            </div>
            <CameraCapture 
              onImageCapture={handleImageCapture} 
              onMultipleImagesCapture={handleMultipleImagesCapture}
            />
          </div>
        ) : multipleImages.length > 0 ? (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-5">
              <h2 className="text-lg font-bold text-gray-900 mb-4">
                Process {multipleImages.length} Images
              </h2>
              
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 mb-4">
                {multipleImages.map((image, index) => (
                  <div key={index} className="relative group">
                    <img
                      src={image}
                      alt={`${index + 1}`}
                      className="w-full h-20 object-cover rounded-lg border border-gray-200 group-hover:border-blue-400 transition-colors"
                    />
                    <div className="absolute top-1 right-1 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-xs px-2 py-0.5 rounded-full font-medium">
                      {index + 1}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <BatchOCRProcessor 
              imageDatas={multipleImages}
              existingRecords={records}
              onBatchComplete={handleBatchOCRComplete}
            />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-5">
              <h2 className="text-lg font-bold text-gray-900 mb-4">
                Process Single Image
              </h2>
              
              <div className="flex justify-center mb-4">
                {currentImage && (
                  <img
                    src={currentImage}
                    alt="Captured donation book page"
                    className="max-w-full h-48 object-contain rounded-xl border border-gray-200 shadow-sm"
                  />
                )}
              </div>
            </div>

            {!parsedData && currentImage ? (
              <OCRProcessor imageData={currentImage} onOCRComplete={handleOCRComplete} />
            ) : parsedData ? (
              <div className="space-y-3">
                {duplicateWarning && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-center gap-2">
                    <AlertCircle className="text-yellow-600 flex-shrink-0" size={18} />
                    <p className="text-yellow-800 text-sm font-medium">{duplicateWarning}</p>
                  </div>
                )}
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="text-green-600" size={20} />
                    <h3 className="font-semibold text-green-900">Processing Complete</h3>
                  </div>
                  <p className="text-green-800 text-sm">
                    {parsedData.records.length > 0 
                      ? `Extracted ${parsedData.records.length} record(s) with ${parsedData.confidence.toFixed(1)}% confidence. Check the records table above.`
                      : 'No new records added (may be duplicates).'}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Login Modal */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLoginSuccess={handleLoginSuccess}
      />
    </div>
  );
}

export default App;
